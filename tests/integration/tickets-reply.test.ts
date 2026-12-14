import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { messages, tickets } from "@/db/schema";
import { AuthorizationError } from "@/lib/errors";
import {
  addAgentReply,
  addCustomerReply,
  createTicket,
  getAgentTicket,
  getCustomerTicket,
  updateTicketFields,
} from "@/lib/tickets/service";
import { closeTestDb, createUser, resetDb, testDb } from "./helpers";

beforeEach(resetDb);
afterAll(closeTestDb);

async function setup() {
  const customer = await createUser({ name: "Cust" });
  const agent = await createUser({ role: "agent", name: "Agnes" });
  const created = await createTicket(testDb(), customer, { subject: "Help", body: "Please" });
  if (!created.ok) throw new Error("setup failed");
  return { customer, agent, ticketId: created.ticketId };
}

describe("agent replies", () => {
  it("adds the reply, marks the ticket answered, and the customer sees it", async () => {
    const { customer, agent, ticketId } = await setup();
    expect(await addAgentReply(testDb(), agent, ticketId, { body: "Here is the fix." })).toEqual({
      ok: true,
    });

    const seen = await getCustomerTicket(testDb(), customer, ticketId);
    expect(seen?.status).toBe("answered");
    expect(seen?.messages.map((m) => [m.authorRole, m.body])).toEqual([
      ["agent", "Here is the fix."],
    ]);
  });

  it("validates the reply body", async () => {
    const { agent, ticketId } = await setup();
    const empty = await addAgentReply(testDb(), agent, ticketId, { body: "  " });
    const long = await addAgentReply(testDb(), agent, ticketId, { body: "x".repeat(2001) });
    expect(empty.ok).toBe(false);
    expect(long.ok).toBe(false);
    expect(await testDb().select().from(messages)).toHaveLength(0);
  });

  it("reports unknown tickets without writing anything", async () => {
    const { agent } = await setup();
    const result = await addAgentReply(testDb(), agent, "00000000-0000-4000-8000-000000000000", {
      body: "hi",
    });
    expect(result).toEqual({ ok: false, notFound: true });
    expect(await testDb().select().from(messages)).toHaveLength(0);
  });

  it("customers cannot use the agent reply", async () => {
    const { customer, ticketId } = await setup();
    await expect(addAgentReply(testDb(), customer, ticketId, { body: "x" })).rejects.toThrow(
      AuthorizationError,
    );
  });
});

describe("customer follow-ups", () => {
  it("re-opens an answered ticket", async () => {
    const { customer, agent, ticketId } = await setup();
    await addAgentReply(testDb(), agent, ticketId, { body: "Done" });
    await addCustomerReply(testDb(), customer, ticketId, { body: "Still broken" });
    const [row] = await testDb().select().from(tickets).where(eq(tickets.id, ticketId));
    expect(row.status).toBe("open");
  });

  it("cannot post on another customer's ticket", async () => {
    const { ticketId } = await setup();
    const intruder = await createUser();
    expect(await addCustomerReply(testDb(), intruder, ticketId, { body: "hi" })).toEqual({
      ok: false,
      notFound: true,
    });
    expect(await testDb().select().from(messages)).toHaveLength(0);
  });
});

describe("agent updates status, category and priority", () => {
  it("saves the fields and clears needs_triage", async () => {
    const { agent, ticketId } = await setup();
    await testDb().update(tickets).set({ needsTriage: true }).where(eq(tickets.id, ticketId));
    const result = await updateTicketFields(testDb(), agent, ticketId, {
      status: "closed",
      category: "billing",
      priority: "high",
    });
    expect(result).toEqual({ ok: true });
    const ticket = await getAgentTicket(testDb(), agent, ticketId);
    expect(ticket).toMatchObject({
      status: "closed",
      category: "billing",
      priority: "high",
      needsTriage: false,
    });
  });

  it("accepts empty category and priority as 'not set'", async () => {
    const { agent, ticketId } = await setup();
    await updateTicketFields(testDb(), agent, ticketId, {
      status: "open",
      category: "",
      priority: "",
    });
    const ticket = await getAgentTicket(testDb(), agent, ticketId);
    expect(ticket?.category).toBeNull();
    expect(ticket?.priority).toBeNull();
  });

  it("rejects invalid values", async () => {
    const { agent, ticketId } = await setup();
    const result = await updateTicketFields(testDb(), agent, ticketId, {
      status: "deleted",
      category: "billing",
      priority: "urgent",
    });
    expect(result.ok).toBe(false);
  });

  it("customers cannot change ticket fields", async () => {
    const { customer, ticketId } = await setup();
    await expect(
      updateTicketFields(testDb(), customer, ticketId, {
        status: "closed",
        category: "",
        priority: "",
      }),
    ).rejects.toThrow(AuthorizationError);
  });
});
