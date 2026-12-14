import { APICallError, simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { aiDrafts } from "@/db/schema";
import { type AiProvider, createMockProvider } from "@/lib/ai/provider";
import { indexArticle } from "@/lib/articles/indexing";
import { createArticle } from "@/lib/articles/service";
import { type DraftEvent, generateDraft } from "@/lib/drafts/generate";
import { DRAFT_SYSTEM_PROMPT, NO_SOURCE_REPLY } from "@/lib/drafts/prompt";
import { AuthorizationError } from "@/lib/errors";
import { createTicket } from "@/lib/tickets/service";
import { closeTestDb, createUser, resetDb, testDb } from "./helpers";

beforeEach(resetDb);
afterAll(closeTestDb);
vi.spyOn(console, "warn").mockImplementation(() => {});

const mock = createMockProvider();
const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

function streamingModel(words: string[]) {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "text-start" as const, id: "t" },
          ...words.map((delta) => ({ type: "text-delta" as const, id: "t", delta })),
          { type: "text-end" as const, id: "t" },
          {
            type: "finish" as const,
            finishReason: { unified: "stop" as const, raw: undefined },
            usage,
          },
        ],
      }),
    }),
  });
}

function failingModel() {
  return new MockLanguageModelV4({
    doStream: async () => {
      throw new APICallError({
        message: "Resource exhausted",
        url: "https://example.test",
        requestBodyValues: {},
        statusCode: 429,
        isRetryable: false,
      });
    },
  });
}

/** A "real" (counted) provider that uses the mock embeddings, so retrieval works. */
function realProvider(languageModel: MockLanguageModelV4): AiProvider {
  return { ...mock, name: "gemini", isSample: false, languageModel, modelName: "test/model" };
}

async function collect(gen: AsyncGenerator<DraftEvent>) {
  const events: DraftEvent[] = [];
  for await (const event of gen) events.push(event);
  return events;
}

async function setup(ticketBody: string) {
  const agent = await createUser({ role: "agent" });
  const customer = await createUser();
  for (const [title, body] of [
    [
      "Refunds for duplicate charges",
      "If you were charged twice we refund the duplicate charge within 5 business days.",
    ],
    ["Resetting your password", "Choose Forgot password on the sign-in page and follow the link."],
  ]) {
    const a = await createArticle(testDb(), agent, { title, body });
    if (a.ok) await indexArticle(testDb(), mock, a.articleId);
  }
  const t = await createTicket(testDb(), customer, { subject: "Help", body: ticketBody });
  if (!t.ok) throw new Error("setup failed");
  return { agent, customer, ticketId: t.ticketId };
}

const text = (events: DraftEvent[]) =>
  events.flatMap((e) => (e.type === "text" ? [e.delta] : [])).join("");

describe("generateDraft", () => {
  it("streams a draft based on the retrieved sources and stores it as pending", async () => {
    const { agent, ticketId } = await setup(
      "I was charged twice, please refund the duplicate charge.",
    );
    const model = streamingModel(["Hello, ", "we refund ", "it [S1]."]);
    const events = await collect(
      generateDraft(testDb(), realProvider(model), agent, ticketId, {
        limits: { perUser: 5, global: 5 },
      }),
    );

    const meta = events[0];
    expect(meta).toMatchObject({ type: "meta", isSample: false, retrievalMode: "vector" });
    if (meta.type !== "meta") throw new Error();
    expect(meta.sources[0]).toMatchObject({ ref: "S1", title: "Refunds for duplicate charges" });
    expect(text(events)).toBe("Hello, we refund it [S1].");

    // The prompt has the system rules, the ticket block and the right source blocks.
    const { prompt } = model.doStreamCalls[0];
    expect(prompt[0]).toEqual({ role: "system", content: DRAFT_SYSTEM_PROMPT });
    const user = JSON.stringify(prompt[1].content);
    expect(user).toContain("<ticket>");
    expect(user).toContain('<source id=\\"S1\\" title=\\"Refunds for duplicate charges\\">');
    expect(user).toContain("refund the duplicate charge within 5 business days");
    expect(user).not.toContain("Forgot password");

    const done = events.at(-1);
    expect(done).toMatchObject({ type: "done", incomplete: false });
    if (done?.type !== "done") throw new Error();
    const [draft] = await testDb().select().from(aiDrafts).where(eq(aiDrafts.id, done.draftId));
    expect(draft).toMatchObject({
      ticketId,
      body: "Hello, we refund it [S1].",
      status: "pending",
      isSample: false,
      model: "test/model",
      createdById: agent.id,
    });
    expect(draft.sources.map((s) => s.ref)).toEqual(meta.sources.map((s) => s.ref));
  });

  it("does not call the model and says so clearly when no article matches", async () => {
    const { agent, ticketId } = await setup("My cat enjoys jazz music on Sundays.");
    const model = streamingModel(["made up"]);
    const events = await collect(generateDraft(testDb(), realProvider(model), agent, ticketId));
    expect(model.doStreamCalls).toHaveLength(0);
    expect(events[0]).toMatchObject({ type: "meta", sources: [] });
    expect(text(events)).toBe(NO_SOURCE_REPLY);
    const [draft] = await testDb().select().from(aiDrafts);
    expect(draft).toMatchObject({ body: NO_SOURCE_REPLY, model: "none", sources: [] });
  });

  it("only agents can generate drafts", async () => {
    const { customer, ticketId } = await setup("Refund please.");
    await expect(collect(generateDraft(testDb(), mock, customer, ticketId))).rejects.toThrow(
      AuthorizationError,
    );
    expect(await testDb().select().from(aiDrafts)).toHaveLength(0);
  });

  it("switches to a labelled sample response when the AI fails (429)", async () => {
    const { agent, ticketId } = await setup("I was charged twice, please refund me.");
    const events = await collect(
      generateDraft(testDb(), realProvider(failingModel()), agent, ticketId, {
        limits: { perUser: 5, global: 5 },
      }),
    );
    expect(events.find((e) => e.type === "fallback")).toMatchObject({
      notice: expect.stringContaining("free quota"),
    });
    expect(text(events)).toContain("[S1]");
    const [draft] = await testDb().select().from(aiDrafts);
    expect(draft).toMatchObject({ isSample: true, model: mock.modelName });
  });

  it("uses the sample model and full-text search when the daily limit is reached", async () => {
    const { agent, ticketId } = await setup("I was charged twice, please refund me.");
    const model = streamingModel(["real"]);
    const events = await collect(
      generateDraft(testDb(), realProvider(model), agent, ticketId, {
        limits: { perUser: 0, global: 5 },
      }),
    );
    expect(model.doStreamCalls).toHaveLength(0);
    expect(events[0]).toMatchObject({
      type: "meta",
      isSample: true,
      retrievalMode: "fulltext",
      notice: expect.stringContaining("today's limit"),
    });
    const [draft] = await testDb().select().from(aiDrafts);
    expect(draft.isSample).toBe(true);
  });

  it("reports an unknown ticket without saving anything", async () => {
    const agent = await createUser({ role: "agent" });
    const events = await collect(generateDraft(testDb(), mock, agent, "not-a-uuid"));
    expect(events).toEqual([
      { type: "error", message: "This ticket no longer exists.", notFound: true },
    ]);
  });
});
