import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { aiDrafts, tickets } from "@/db/schema";
import { createAiProvider, createMockProvider } from "@/lib/ai/provider";
import { indexArticle } from "@/lib/articles/indexing";
import { createArticle } from "@/lib/articles/service";
import { type DraftEvent, generateDraft } from "@/lib/drafts/generate";
import { approveDraft } from "@/lib/drafts/service";
import { classifyTicket } from "@/lib/tickets/classify";
import { createTicket, getCustomerTicket } from "@/lib/tickets/service";
import { closeTestDb, createUser, resetDb, testDb } from "./helpers";

beforeEach(resetDb);
afterAll(closeTestDb);
vi.spyOn(console, "warn").mockImplementation(() => {});

/** Google's API answering every request with "429 RESOURCE_EXHAUSTED". No network is used. */
const quotaExhausted = vi.fn(
  async () =>
    new Response(
      JSON.stringify({
        error: {
          code: 429,
          message: "Resource has been exhausted (e.g. check quota).",
          status: "RESOURCE_EXHAUSTED",
        },
      }),
      { status: 429, headers: { "content-type": "application/json" } },
    ),
);

/** The real Gemini provider code, with the network replaced. */
const gemini = createAiProvider({
  provider: "gemini",
  apiKey: "test-key-not-real",
  geminiModel: "gemini-test-lite",
  geminiEmbeddingModel: "gemini-test-embedding",
  fetch: quotaExhausted as unknown as typeof fetch,
});

describe("sample mode when the Gemini quota runs out", () => {
  it("the whole flow still completes and the draft is labelled as a sample", async () => {
    const agent = await createUser({ role: "agent" });
    const customer = await createUser();
    const article = await createArticle(testDb(), agent, {
      title: "Refunds for duplicate charges",
      body: "If you were charged twice we refund the duplicate charge within 5 business days.",
    });
    if (!article.ok) throw new Error();
    // Indexing with Gemini fails (429): the article stays searchable by full text.
    expect(await indexArticle(testDb(), gemini, article.articleId)).toMatchObject({
      embedded: false,
      reason: "rate_limited",
    });

    // 1. Customer sends a ticket; classification hits the 429 and marks it for triage.
    const created = await createTicket(testDb(), customer, {
      subject: "Charged twice",
      body: "I was charged twice, please refund the duplicate charge.",
    });
    if (!created.ok) throw new Error();
    const ticketId = created.ticketId;
    expect(
      await classifyTicket(testDb(), gemini, ticketId, {
        userId: customer.id,
        limits: { perUser: 10, global: 10 },
      }),
    ).toEqual({ status: "needs_triage", reason: "rate_limited" });

    // 2. Agent asks for a draft: Gemini answers 429, a labelled sample is written instead,
    //    based on full-text search.
    const events: DraftEvent[] = [];
    for await (const event of generateDraft(testDb(), gemini, agent, ticketId, {
      limits: { perUser: 10, global: 10 },
    })) {
      events.push(event);
    }
    expect(events.find((e) => e.type === "fallback")).toEqual({
      type: "fallback",
      notice: "The AI service has reached its free quota. A sample response is shown instead.",
    });
    expect(events[0]).toMatchObject({ type: "meta", retrievalMode: "fulltext" });
    const done = events.at(-1);
    if (done?.type !== "done") throw new Error(`unexpected ${JSON.stringify(done)}`);
    const [draft] = await testDb().select().from(aiDrafts).where(eq(aiDrafts.id, done.draftId));
    expect(draft).toMatchObject({
      isSample: true,
      model: createMockProvider().modelName,
      status: "pending",
    });
    expect(draft.body).toContain("Refunds for duplicate charges");

    // 3. The agent approves it and the customer gets the answer.
    expect((await approveDraft(testDb(), agent, ticketId, draft.id)).ok).toBe(true);
    const view = await getCustomerTicket(testDb(), customer, ticketId);
    expect(view?.messages.at(-1)?.body).toBe(draft.body);
    const [ticket] = await testDb().select().from(tickets).where(eq(tickets.id, ticketId));
    expect(ticket).toMatchObject({ status: "answered", needsTriage: true });

    // Every Gemini call went to the fake fetch, none to the network.
    expect(quotaExhausted).toHaveBeenCalled();
  });
});
