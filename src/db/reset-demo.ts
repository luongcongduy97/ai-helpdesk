import { inArray, notInArray } from "drizzle-orm";
import type { Auth } from "@/lib/auth-config";
import type { Db } from "./client";
import { aiUsage, articles, sessions, tickets, users, verifications } from "./schema";
import { type SeedResult, seed } from "./seed";
import { SEED_ARTICLES } from "./seed-articles";
import { SEED_USERS } from "./seed-data";

export type ResetResult = SeedResult & {
  ticketsDeleted: number;
  usersDeleted: number;
  articlesDeleted: number;
};

/**
 * Return the demo database to the seed data:
 * - deletes every ticket (with messages and AI drafts), all sessions, AI usage
 *   counters and every account that is not a seed account;
 * - deletes help articles that are not exactly a seed article (keeping the
 *   unchanged ones, so their search vectors need no new AI calls);
 * - runs the seed again, which recreates the sample tickets and missing articles.
 * The schema and the seed accounts' passwords are untouched.
 */
export async function resetDemoData(
  db: Db,
  auth: Auth,
  demoPassword: string,
): Promise<ResetResult> {
  const seedEmails = SEED_USERS.map((u) => u.email);
  const deleted = await db.transaction(async (tx) => {
    const ticketRows = await tx.delete(tickets).returning({ id: tickets.id });
    const userRows = await tx
      .delete(users)
      .where(notInArray(users.email, seedEmails))
      .returning({ id: users.id });
    await tx.delete(sessions);
    await tx.delete(verifications);
    await tx.delete(aiUsage);

    const current = await tx
      .select({ id: articles.id, title: articles.title, body: articles.body })
      .from(articles);
    const keep = new Set<string>();
    for (const seedArticle of SEED_ARTICLES) {
      const match = current.find(
        (a) => !keep.has(a.id) && a.title === seedArticle.title && a.body === seedArticle.body,
      );
      if (match) keep.add(match.id);
    }
    const remove = current.filter((a) => !keep.has(a.id)).map((a) => a.id);
    if (remove.length > 0) {
      await tx.delete(articles).where(inArray(articles.id, remove));
    }
    return { tickets: ticketRows.length, users: userRows.length, articles: remove.length };
  });

  const seeded = await seed(db, auth, demoPassword);
  return {
    ...seeded,
    ticketsDeleted: deleted.tickets,
    usersDeleted: deleted.users,
    articlesDeleted: deleted.articles,
  };
}
