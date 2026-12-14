import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  aiDrafts,
  aiUsage,
  articleChunks,
  articles,
  messages,
  sessions,
  tickets,
  users,
} from "@/db/schema";
import { resetDemoData } from "@/db/reset-demo";
import { seed } from "@/db/seed";
import { SEED_ARTICLES } from "@/db/seed-articles";
import { DEMO_CUSTOMER_EMAIL, SEED_TICKETS, SEED_USERS } from "@/db/seed-data";
import { createMockProvider } from "@/lib/ai/provider";
import { reembedArticles } from "@/lib/articles/indexing";
import { updateArticle } from "@/lib/articles/service";
import { createAuth } from "@/lib/auth-config";
import { addCustomerReply, createTicket } from "@/lib/tickets/service";
import { closeTestDb, createUser, resetDb, testDb } from "./helpers";

const auth = createAuth(testDb());
const demoPassword = "demo-password-for-tests";
const mock = createMockProvider();

beforeEach(resetDb);
afterAll(closeTestDb);

async function snapshot() {
  const db = testDb();
  return {
    users: (await db.select({ email: users.email }).from(users)).map((u) => u.email).sort(),
    tickets: (await db.select({ subject: tickets.subject }).from(tickets))
      .map((t) => t.subject)
      .sort(),
    messages: (await db.select().from(messages)).length,
    articles: (await db.select({ title: articles.title, body: articles.body }).from(articles))
      .map((a) => `${a.title}\n${a.body}`)
      .sort(),
  };
}

describe("resetDemoData", () => {
  it("returns a used demo database to exactly the seed data", async () => {
    await seed(testDb(), auth, demoPassword);
    await reembedArticles(testDb(), mock);
    const fresh = await snapshot();
    const chunksBefore = await testDb().select({ id: articleChunks.id }).from(articleChunks);

    // Visitors use the demo: new accounts, tickets, replies, drafts, edited and new articles.
    const [demoCustomer] = await testDb()
      .select()
      .from(users)
      .where(eq(users.email, DEMO_CUSTOMER_EMAIL));
    const [demoAgent] = await testDb().select().from(users).where(eq(users.role, "agent"));
    const visitor = await createUser({ email: "visitor@example.test" });
    const created = await createTicket(testDb(), visitor, { subject: "Visitor", body: "Hi." });
    const own = await createTicket(testDb(), demoCustomer, { subject: "Demo extra", body: "Hi." });
    if (!created.ok || !own.ok) throw new Error();
    await addCustomerReply(testDb(), demoCustomer, own.ticketId, { body: "More." });
    await testDb().insert(aiDrafts).values({
      ticketId: own.ticketId,
      body: "Draft",
      sources: [],
      steps: [],
      isSample: true,
      model: "mock",
      retrievalMode: "none",
    });
    await testDb().insert(aiUsage).values({ userId: demoAgent.id, day: "2026-12-14", count: 3 });
    const [first] = await testDb()
      .select()
      .from(articles)
      .where(eq(articles.title, SEED_ARTICLES[0].title));
    await updateArticle(testDb(), demoAgent, first.id, { title: first.title, body: "Vandalised." });
    await testDb()
      .insert(articles)
      .values({ title: "Spam", body: "Buy now.", authorId: demoAgent.id });
    await auth.api.signInEmail({ body: { email: DEMO_CUSTOMER_EMAIL, password: demoPassword } });
    expect(await testDb().select().from(sessions)).not.toHaveLength(0);

    const result = await resetDemoData(testDb(), auth, demoPassword);

    expect(result).toMatchObject({
      usersDeleted: 1,
      articlesDeleted: 2,
      ticketsCreated: SEED_TICKETS.length,
      articlesCreated: 1,
      usersCreated: 0,
    });
    expect(await snapshot()).toEqual(fresh);
    expect(await testDb().select().from(aiDrafts)).toHaveLength(0);
    expect(await testDb().select().from(aiUsage)).toHaveLength(0);
    expect(await testDb().select().from(sessions)).toHaveLength(0);

    // Unchanged articles keep their chunks; only the restored one needs indexing.
    const remaining = await testDb().select({ id: articleChunks.id }).from(articleChunks);
    expect(remaining.length).toBeLessThan(chunksBefore.length);
    expect(remaining.length).toBeGreaterThan(0);
    const indexed = await reembedArticles(testDb(), mock, { missingOnly: true });
    expect(indexed.articles).toBe(1);

    // Demo accounts still sign in with the same password.
    const signIn = await auth.api.signInEmail({
      body: { email: DEMO_CUSTOMER_EMAIL, password: demoPassword },
    });
    expect(signIn.user.email).toBe(DEMO_CUSTOMER_EMAIL);
    expect(fresh.users).toEqual(SEED_USERS.map((u) => u.email).sort());
  });

  it("works on an empty database and is safe to repeat", async () => {
    await resetDemoData(testDb(), auth, demoPassword);
    const once = await snapshot();
    const again = await resetDemoData(testDb(), auth, demoPassword);
    expect(again).toMatchObject({ usersCreated: 0, usersDeleted: 0, articlesDeleted: 0 });
    expect(await snapshot()).toEqual(once);
  });
});
