import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import type { LanguageModelV4CallOptions, LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { aiDrafts, messages } from "@/db/schema";
import { type AiProvider, createMockProvider } from "@/lib/ai/provider";
import { indexArticle } from "@/lib/articles/indexing";
import { createArticle } from "@/lib/articles/service";
import { type DraftEvent, generateDraft } from "@/lib/drafts/generate";
import { getPastTickets } from "@/lib/drafts/tools";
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

type Turn = { tool: string; input: Record<string, unknown> } | { text: string };

/** A scripted model: each call plays the next turn (the last one repeats). */
function scriptedModel(turns: Turn[]) {
  let call = 0;
  return new MockLanguageModelV4({
    doStream: async () => {
      const turn = turns[Math.min(call, turns.length - 1)];
      call++;
      const chunks: LanguageModelV4StreamPart[] =
        "tool" in turn
          ? [
              {
                type: "tool-call" as const,
                toolCallId: `call-${call}`,
                toolName: turn.tool,
                input: JSON.stringify(turn.input),
              },
              {
                type: "finish" as const,
                finishReason: { unified: "tool-calls" as const, raw: undefined },
                usage,
              },
            ]
          : [
              { type: "text-start" as const, id: "t" },
              { type: "text-delta" as const, id: "t", delta: turn.text },
              { type: "text-end" as const, id: "t" },
              {
                type: "finish" as const,
                finishReason: { unified: "stop" as const, raw: undefined },
                usage,
              },
            ];
      return { stream: simulateReadableStream({ chunks }) };
    },
  });
}

const provider = (model: MockLanguageModelV4): AiProvider => ({ ...mock, languageModel: model });

async function collect(gen: AsyncGenerator<DraftEvent>) {
  const events: DraftEvent[] = [];
  for await (const event of gen) events.push(event);
  return events;
}

/** The tool results the model received in its later calls. */
function toolResults(model: MockLanguageModelV4): string {
  return model.doStreamCalls
    .flatMap((c: LanguageModelV4CallOptions) => c.prompt.filter((m) => m.role === "tool"))
    .map((m) => JSON.stringify(m.content))
    .join("\n");
}

async function setup() {
  const agent = await createUser({ role: "agent" });
  const customer = await createUser();
  const other = await createUser();
  for (const [title, body] of [
    ["Refunds for duplicate charges", "If you were charged twice we refund the duplicate charge."],
    ["Updating your payment method", "Owners can change the card in Settings, Billing."],
  ]) {
    const a = await createArticle(testDb(), agent, { title, body });
    if (a.ok) await indexArticle(testDb(), mock, a.articleId);
  }
  const earlier = await createTicket(testDb(), customer, {
    subject: "Earlier invoice question",
    body: "Where is my invoice?",
  });
  const secret = await createTicket(testDb(), other, {
    subject: "OTHER CUSTOMER SECRET",
    body: "Private data of another customer.",
  });
  const current = await createTicket(testDb(), customer, {
    subject: "Charged twice",
    body: "I was charged twice, please refund the duplicate charge.",
  });
  if (!earlier.ok || !secret.ok || !current.ok) throw new Error("setup failed");
  await testDb().insert(messages).values({
    ticketId: earlier.ticketId,
    authorId: agent.id,
    body: "Invoices are under Billing.",
  });
  return { agent, customer, other, ticketId: current.ticketId, earlierId: earlier.ticketId };
}

describe("draft tools", () => {
  it("getPastTickets is limited to the ticket's own customer, whatever the model asks", async () => {
    const { agent, other, ticketId } = await setup();
    const model = scriptedModel([
      // A manipulated model tries to widen the scope; unknown fields are dropped.
      { tool: "getPastTickets", input: { customerId: other.id, all: true } },
      { text: "Draft [S1]." },
    ]);
    const events = await collect(generateDraft(testDb(), provider(model), agent, ticketId));

    const results = toolResults(model);
    expect(results).toContain("Earlier invoice question");
    expect(results).toContain("Invoices are under Billing.");
    expect(results).not.toContain("OTHER CUSTOMER SECRET");
    expect(results).not.toContain("Charged twice"); // the current ticket is excluded

    expect(events.find((e) => e.type === "step")).toMatchObject({
      step: {
        tool: "getPastTickets",
        summary: "Looked up the customer's earlier tickets: 1 found",
      },
    });
    const [draft] = await testDb().select().from(aiDrafts);
    // The tool received no customer id: the extra fields were dropped before it ran.
    expect(draft.steps).toEqual([expect.objectContaining({ tool: "getPastTickets", input: {} })]);
  });

  it("searchArticles adds new sources with the next reference", async () => {
    const { agent, ticketId } = await setup();
    const model = scriptedModel([
      { tool: "searchArticles", input: { query: "change card payment method" } },
      { text: "You can change the card [S2]." },
    ]);
    const events = await collect(generateDraft(testDb(), provider(model), agent, ticketId));
    const step = events.find((e) => e.type === "step");
    if (step?.type !== "step") throw new Error("no step");
    expect(step.step.summary).toMatch(
      /^Searched help articles for "change card payment method": \d results?$/,
    );
    expect(step.sources.map((s) => s.title)).toContain("Updating your payment method");
    expect(toolResults(model)).toContain("Owners can change the card");

    const [draft] = await testDb().select().from(aiDrafts);
    expect(draft.sources.map((s) => s.ref)).toEqual(step.sources.map((s) => s.ref));
    expect(new Set(draft.sources.map((s) => s.ref)).size).toBe(draft.sources.length);
  });

  it("stops at the step limit and saves no draft when the model never answers", async () => {
    const { agent, ticketId } = await setup();
    const model = scriptedModel([{ tool: "searchArticles", input: { query: "refund" } }]);
    const events = await collect(
      generateDraft(testDb(), provider(model), agent, ticketId, { maxSteps: 3 }),
    );
    expect(model.doStreamCalls).toHaveLength(3);
    expect(events.filter((e) => e.type === "step")).toHaveLength(3);
    expect(events.at(-1)).toEqual({
      type: "error",
      message: "The AI could not write a draft. Please reply by hand.",
    });
    expect(await testDb().select().from(aiDrafts)).toHaveLength(0);
  });

  it("the tools cannot change anything", async () => {
    const { agent, ticketId } = await setup();
    const before = await testDb().select().from(messages);
    const model = scriptedModel([
      { tool: "getPastTickets", input: {} },
      { tool: "sendMessage", input: { body: "spam" } },
      { tool: "searchArticles", input: { query: "refund" } },
      { text: "Done." },
    ]);
    const events = await collect(generateDraft(testDb(), provider(model), agent, ticketId));
    // An unknown tool is reported as a failed step and has no effect.
    expect(events.some((e) => e.type === "step" && e.step.summary === "sendMessage failed")).toBe(
      true,
    );
    expect(await testDb().select().from(messages)).toEqual(before);
  });

  it("the sample model shows a search step in demo mode", async () => {
    const { agent, ticketId } = await setup();
    const events = await collect(generateDraft(testDb(), mock, agent, ticketId));
    expect(events.find((e) => e.type === "step")).toMatchObject({
      step: { tool: "searchArticles", summary: expect.stringContaining('"Charged twice"') },
    });
    expect(events.at(-1)).toMatchObject({ type: "done" });
  });
});

describe("getPastTickets", () => {
  it("returns at most 5 earlier tickets with the last support reply and never drafts", async () => {
    const { agent, customer, ticketId, earlierId } = await setup();
    await testDb().insert(aiDrafts).values({
      ticketId: earlierId,
      body: "UNSENT DRAFT TEXT",
      model: "test",
      retrievalMode: "vector",
    });
    const past = await getPastTickets(testDb(), customer.id, ticketId);
    expect(past).toEqual([
      expect.objectContaining({
        subject: "Earlier invoice question",
        lastSupportReply: "Invoices are under Billing.",
      }),
    ]);
    expect(JSON.stringify(past)).not.toContain("UNSENT DRAFT TEXT");

    for (let i = 0; i < 6; i++) {
      await createTicket(testDb(), customer, { subject: `Old ${i}`, body: "Old." });
    }
    expect(await getPastTickets(testDb(), customer.id, ticketId)).toHaveLength(5);
    expect(agent.role).toBe("agent");
  });
});
