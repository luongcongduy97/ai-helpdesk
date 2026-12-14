import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { messages } from "@/db/schema";
import { AuthorizationError } from "@/lib/errors";
import { createTicket, getCustomerTicket } from "@/lib/tickets/service";
import { closeTestDb, createUser, resetDb, testDb } from "./helpers";

beforeEach(resetDb);
afterAll(closeTestDb);

async function ticketFor(customer: { id: string; role: "customer" | "agent" }, subject = "Help") {
  const result = await createTicket(testDb(), customer, { subject, body: "Details" });
  if (!result.ok) throw new Error("setup failed");
  return result.ticketId;
}

describe("getCustomerTicket", () => {
  it("returns the customer's own ticket with its conversation", async () => {
    const customer = await createUser();
    const agent = await createUser({ role: "agent", name: "Agent Smith" });
    const id = await ticketFor(customer);
    await testDb().insert(messages).values({ ticketId: id, authorId: agent.id, body: "Hello!" });

    const ticket = await getCustomerTicket(testDb(), customer, id);
    expect(ticket?.subject).toBe("Help");
    expect(ticket?.messages).toEqual([
      expect.objectContaining({ body: "Hello!", authorRole: "agent", authorName: "Agent Smith" }),
    ]);
  });

  it("customer A cannot view customer B's ticket", async () => {
    const a = await createUser();
    const b = await createUser();
    const bTicket = await ticketFor(b, "B's private ticket");
    expect(await getCustomerTicket(testDb(), a, bTicket)).toBeNull();
  });

  it("returns null for unknown and malformed ids", async () => {
    const customer = await createUser();
    expect(
      await getCustomerTicket(testDb(), customer, "00000000-0000-4000-8000-000000000000"),
    ).toBeNull();
    expect(await getCustomerTicket(testDb(), customer, "not-a-uuid")).toBeNull();
    expect(await getCustomerTicket(testDb(), customer, "1' or '1'='1")).toBeNull();
  });

  it("is only for customers", async () => {
    const customer = await createUser();
    const agent = await createUser({ role: "agent" });
    const id = await ticketFor(customer);
    await expect(getCustomerTicket(testDb(), agent, id)).rejects.toThrow(AuthorizationError);
  });
});
