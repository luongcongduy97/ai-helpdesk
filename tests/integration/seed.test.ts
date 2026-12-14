import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { articles, messages, tickets, users } from "@/db/schema";
import { SEED_ARTICLES } from "@/db/seed-articles";
import { seed } from "@/db/seed";
import { DEMO_AGENT_EMAIL, DEMO_CUSTOMER_EMAIL, SEED_TICKETS, SEED_USERS } from "@/db/seed-data";
import { createAuth } from "@/lib/auth-config";
import { closeTestDb, resetDb, testDb } from "./helpers";

const auth = createAuth(testDb());
const demoPassword = "demo-password-for-tests";

beforeEach(resetDb);
afterAll(closeTestDb);

describe("seed", () => {
  it("creates demo accounts with the right roles and flags", async () => {
    const result = await seed(testDb(), auth, demoPassword);
    expect(result.usersCreated).toBe(SEED_USERS.length);

    const [agent] = await testDb().select().from(users).where(eq(users.email, DEMO_AGENT_EMAIL));
    const [customer] = await testDb()
      .select()
      .from(users)
      .where(eq(users.email, DEMO_CUSTOMER_EMAIL));
    expect(agent.role).toBe("agent");
    expect(agent.isDemo).toBe(true);
    expect(customer.role).toBe("customer");
    expect(customer.isDemo).toBe(true);
  });

  it("creates sample tickets and replies", async () => {
    await seed(testDb(), auth, demoPassword);
    expect(await testDb().select().from(tickets)).toHaveLength(SEED_TICKETS.length);
    const replyCount = SEED_TICKETS.reduce((n, t) => n + t.replies.length, 0);
    expect(await testDb().select().from(messages)).toHaveLength(replyCount);
  });

  it("creates about 15 fake help articles written by the demo agent", async () => {
    const result = await seed(testDb(), auth, demoPassword);
    expect(result.articlesCreated).toBe(SEED_ARTICLES.length);
    expect(SEED_ARTICLES.length).toBeGreaterThanOrEqual(15);
    const [agent] = await testDb().select().from(users).where(eq(users.email, DEMO_AGENT_EMAIL));
    const rows = await testDb().select().from(articles);
    expect(rows.every((a) => a.authorId === agent.id)).toBe(true);
  });

  it("can run twice without duplicating anything", async () => {
    await seed(testDb(), auth, demoPassword);
    const second = await seed(testDb(), auth, demoPassword);
    expect(second).toEqual({ usersCreated: 0, ticketsCreated: 0, articlesCreated: 0 });
    expect(await testDb().select().from(articles)).toHaveLength(SEED_ARTICLES.length);
    expect(await testDb().select().from(users)).toHaveLength(SEED_USERS.length);
    expect(await testDb().select().from(tickets)).toHaveLength(SEED_TICKETS.length);
  });

  it("lets the demo accounts sign in with the demo password", async () => {
    await seed(testDb(), auth, demoPassword);
    const result = await auth.api.signInEmail({
      body: { email: DEMO_AGENT_EMAIL, password: demoPassword },
    });
    expect(result.user.role).toBe("agent");
  });

  it("refuses a short demo password", async () => {
    await expect(seed(testDb(), auth, "short")).rejects.toThrow(/at least 8/);
  });
});
