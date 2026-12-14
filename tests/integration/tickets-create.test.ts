import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { tickets } from "@/db/schema";
import { AuthorizationError } from "@/lib/errors";
import { createTicket, listCustomerTickets } from "@/lib/tickets/service";
import { closeTestDb, createUser, resetDb, testDb } from "./helpers";

beforeEach(resetDb);
afterAll(closeTestDb);

describe("createTicket", () => {
  it("saves a valid ticket for the acting customer", async () => {
    const customer = await createUser();
    const result = await createTicket(testDb(), customer, {
      subject: "Refund please",
      body: "I was charged twice.",
    });
    expect(result.ok).toBe(true);

    const rows = await testDb().select().from(tickets);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      customerId: customer.id,
      subject: "Refund please",
      status: "open",
    });
  });

  it("returns field errors for empty input and saves nothing", async () => {
    const customer = await createUser();
    const result = await createTicket(testDb(), customer, { subject: "", body: "   " });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors.subject).toBeDefined();
      expect(result.fieldErrors.body).toBeDefined();
    }
    expect(await testDb().select().from(tickets)).toHaveLength(0);
  });

  it("rejects input over 2,000 characters", async () => {
    const customer = await createUser();
    const result = await createTicket(testDb(), customer, {
      subject: "Long",
      body: "x".repeat(2001),
    });
    expect(result.ok).toBe(false);
    expect(await testDb().select().from(tickets)).toHaveLength(0);
  });

  it("ignores any extra fields such as status or customerId", async () => {
    const customer = await createUser();
    const other = await createUser();
    await createTicket(testDb(), customer, {
      subject: "s",
      body: "b",
      status: "closed",
      customerId: other.id,
      category: "billing",
    });
    const [row] = await testDb().select().from(tickets);
    expect(row.customerId).toBe(customer.id);
    expect(row.status).toBe("open");
    expect(row.category).toBeNull();
  });

  it("only customers can create tickets", async () => {
    const agent = await createUser({ role: "agent" });
    await expect(createTicket(testDb(), agent, { subject: "s", body: "b" })).rejects.toThrow(
      AuthorizationError,
    );
  });

  it("lists only the customer's own tickets, newest first", async () => {
    const a = await createUser();
    const b = await createUser();
    await createTicket(testDb(), a, { subject: "first", body: "b" });
    await createTicket(testDb(), b, { subject: "other", body: "b" });
    await createTicket(testDb(), a, { subject: "second", body: "b" });
    const list = await listCustomerTickets(testDb(), a);
    expect(list.map((t) => t.subject)).toEqual(["second", "first"]);
  });
});
