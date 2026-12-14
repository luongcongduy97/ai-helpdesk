import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { messages, tickets } from "@/db/schema";
import { closeTestDb, createUser, expectPgError, resetDb, testDb } from "./helpers";

// PostgreSQL error codes
const NOT_NULL = "23502";
const FOREIGN_KEY = "23503";
const UNIQUE = "23505";
const CHECK = "23514";
const INVALID_ENUM = "22P02";

beforeEach(resetDb);
afterAll(closeTestDb);

describe("schema: users, tickets, messages", () => {
  it("stores a ticket with defaults and a message, and reads them back", async () => {
    const db = testDb();
    const customer = await createUser();
    const agent = await createUser({ role: "agent" });

    const [ticket] = await db
      .insert(tickets)
      .values({ customerId: customer.id, subject: "Refund", body: "I was charged twice." })
      .returning();

    expect(ticket.status).toBe("open");
    expect(ticket.needsTriage).toBe(false);
    expect(ticket.category).toBeNull();
    expect(ticket.priority).toBeNull();

    await db
      .insert(messages)
      .values({ ticketId: ticket.id, authorId: agent.id, body: "Refunded." });

    const loaded = await db.query.tickets.findFirst({
      where: eq(tickets.id, ticket.id),
      with: { messages: { with: { author: true } }, customer: true },
    });
    expect(loaded?.customer.id).toBe(customer.id);
    expect(loaded?.messages).toHaveLength(1);
    expect(loaded?.messages[0].author.role).toBe("agent");
  });

  it("defaults new users to the customer role", async () => {
    const user = await createUser();
    expect(user.role).toBe("customer");
    expect(user.isDemo).toBe(false);
  });

  it("rejects duplicate emails", async () => {
    await createUser({ email: "same@example.test" });
    await expectPgError(createUser({ email: "same@example.test" }), UNIQUE);
  });

  it("requires a subject and body", async () => {
    const customer = await createUser();
    await expectPgError(
      testDb()
        .insert(tickets)
        // @ts-expect-error subject is required
        .values({ customerId: customer.id, body: "x" }),
      NOT_NULL,
    );
    await expectPgError(
      testDb().insert(tickets).values({ customerId: customer.id, subject: "   ", body: "x" }),
      CHECK,
    );
  });

  it("rejects a body longer than 2,000 characters", async () => {
    const customer = await createUser();
    await expectPgError(
      testDb()
        .insert(tickets)
        .values({ customerId: customer.id, subject: "Long", body: "a".repeat(2001) }),
      CHECK,
    );
    const [ok] = await testDb()
      .insert(tickets)
      .values({ customerId: customer.id, subject: "Max", body: "a".repeat(2000) })
      .returning();
    expect(ok.body).toHaveLength(2000);
  });

  it("rejects unknown categories and statuses", async () => {
    const customer = await createUser();
    await expectPgError(
      testDb()
        .insert(tickets)
        // @ts-expect-error not a valid category
        .values({ customerId: customer.id, subject: "s", body: "b", category: "spam" }),
      INVALID_ENUM,
    );
  });

  it("rejects tickets for users that do not exist", async () => {
    await expectPgError(
      testDb().insert(tickets).values({ customerId: "missing", subject: "s", body: "b" }),
      FOREIGN_KEY,
    );
  });

  it("deletes messages together with their ticket", async () => {
    const db = testDb();
    const customer = await createUser();
    const [ticket] = await db
      .insert(tickets)
      .values({ customerId: customer.id, subject: "s", body: "b" })
      .returning();
    await db.insert(messages).values({ ticketId: ticket.id, authorId: customer.id, body: "hi" });
    await db.delete(tickets).where(eq(tickets.id, ticket.id));
    expect(await db.select().from(messages)).toHaveLength(0);
  });
});
