import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { aiDrafts, messages, tickets } from "@/db/schema";
import { approveDraft, getPendingDraft, rejectDraft } from "@/lib/drafts/service";
import { AuthorizationError } from "@/lib/errors";
import { createTicket, getCustomerTicket } from "@/lib/tickets/service";
import { closeTestDb, createUser, resetDb, testDb } from "./helpers";

beforeEach(resetDb);
afterAll(closeTestDb);

const DRAFT = "Hello, we refund the duplicate charge within 5 business days [S1].\n\nSupport team";

async function setup() {
  const agent = await createUser({ role: "agent" });
  const customer = await createUser();
  const t = await createTicket(testDb(), customer, { subject: "Charge", body: "Charged twice." });
  if (!t.ok) throw new Error("setup failed");
  const [draft] = await testDb()
    .insert(aiDrafts)
    .values({
      ticketId: t.ticketId,
      body: DRAFT,
      model: "test/model",
      retrievalMode: "vector",
      createdById: agent.id,
    })
    .returning();
  return { agent, customer, ticketId: t.ticketId, draftId: draft.id };
}

const customerSees = async (customer: { id: string; role: "customer" | "agent" }, id: string) =>
  JSON.stringify(await getCustomerTicket(testDb(), customer, id));

describe("draft approval", () => {
  it("customers never see a pending draft and cannot read or decide drafts", async () => {
    const { customer, ticketId, draftId } = await setup();
    expect(await customerSees(customer, ticketId)).not.toContain("refund the duplicate");

    await expect(getPendingDraft(testDb(), customer, ticketId)).rejects.toThrow(AuthorizationError);
    await expect(approveDraft(testDb(), customer, ticketId, draftId)).rejects.toThrow(
      AuthorizationError,
    );
    await expect(rejectDraft(testDb(), customer, ticketId, draftId)).rejects.toThrow(
      AuthorizationError,
    );
    const [draft] = await testDb().select().from(aiDrafts).where(eq(aiDrafts.id, draftId));
    expect(draft.status).toBe("pending");
  });

  it("Approve sends the draft text to the customer and answers the ticket", async () => {
    const { agent, customer, ticketId, draftId } = await setup();
    const result = await approveDraft(testDb(), agent, ticketId, draftId);
    expect(result).toMatchObject({ ok: true });

    const [draft] = await testDb().select().from(aiDrafts).where(eq(aiDrafts.id, draftId));
    expect(draft).toMatchObject({ status: "approved", edited: false, decidedById: agent.id });
    const [message] = await testDb().select().from(messages).where(eq(messages.ticketId, ticketId));
    expect(message).toMatchObject({ id: draft.sentMessageId, authorId: agent.id, body: DRAFT });
    const [ticket] = await testDb().select().from(tickets).where(eq(tickets.id, ticketId));
    expect(ticket.status).toBe("answered");

    expect(await customerSees(customer, ticketId)).toContain("refund the duplicate");
    expect(await getPendingDraft(testDb(), agent, ticketId)).toBeNull();
  });

  it("Edit and send sends the edited text and records that it was edited", async () => {
    const { agent, customer, ticketId, draftId } = await setup();
    const result = await approveDraft(testDb(), agent, ticketId, draftId, {
      body: "  We have refunded the duplicate charge.  ",
    });
    expect(result.ok).toBe(true);
    const [draft] = await testDb().select().from(aiDrafts).where(eq(aiDrafts.id, draftId));
    expect(draft).toMatchObject({ status: "approved", edited: true, body: DRAFT });
    const seen = await customerSees(customer, ticketId);
    expect(seen).toContain("We have refunded the duplicate charge.");
    expect(seen).not.toContain("within 5 business days");
  });

  it("rejects an empty or too long edit without sending anything", async () => {
    const { agent, ticketId, draftId } = await setup();
    expect(await approveDraft(testDb(), agent, ticketId, draftId, { body: "   " })).toEqual({
      ok: false,
      fieldErrors: { body: ["Write a reply."] },
    });
    const long = await approveDraft(testDb(), agent, ticketId, draftId, { body: "x".repeat(2001) });
    expect(long.ok).toBe(false);
    expect(await testDb().select().from(messages)).toHaveLength(0);
  });

  it("Reject sends nothing and keeps the ticket status", async () => {
    const { agent, customer, ticketId, draftId } = await setup();
    expect(await rejectDraft(testDb(), agent, ticketId, draftId)).toEqual({ ok: true });
    const [draft] = await testDb().select().from(aiDrafts).where(eq(aiDrafts.id, draftId));
    expect(draft.status).toBe("rejected");
    expect(await testDb().select().from(messages)).toHaveLength(0);
    const [ticket] = await testDb().select().from(tickets).where(eq(tickets.id, ticketId));
    expect(ticket.status).toBe("open");
    expect(await customerSees(customer, ticketId)).not.toContain("refund the duplicate");
  });

  it("a draft is decided only once, even with concurrent clicks", async () => {
    const { agent, ticketId, draftId } = await setup();
    const results = await Promise.all([
      approveDraft(testDb(), agent, ticketId, draftId),
      approveDraft(testDb(), agent, ticketId, draftId),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, alreadyDecided: true });
    expect(await testDb().select().from(messages)).toHaveLength(1);
    expect(await rejectDraft(testDb(), agent, ticketId, draftId)).toEqual({
      ok: false,
      alreadyDecided: true,
    });
  });

  it("a draft cannot be sent to another ticket", async () => {
    const { agent, customer, draftId } = await setup();
    const other = await createTicket(testDb(), customer, { subject: "Other", body: "Other." });
    if (!other.ok) throw new Error();
    expect(await approveDraft(testDb(), agent, other.ticketId, draftId)).toEqual({
      ok: false,
      notFound: true,
    });
    expect(await rejectDraft(testDb(), agent, other.ticketId, "not-a-uuid")).toEqual({
      ok: false,
      notFound: true,
    });
    expect(await testDb().select().from(messages)).toHaveLength(0);
  });
});
