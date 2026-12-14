import { eq, inArray } from "drizzle-orm";
import type { Auth } from "@/lib/auth-config";
import type { Db } from "./client";
import { messages, tickets, users } from "./schema";
import { SEED_TICKETS, SEED_USERS } from "./seed-data";

export type SeedResult = { usersCreated: number; ticketsCreated: number };

/**
 * Create the demo accounts and sample tickets. Safe to run more than once:
 * existing accounts are kept (role and demo flag are re-applied), and sample
 * tickets are only added when the demo accounts have no tickets yet.
 */
export async function seed(db: Db, auth: Auth, demoPassword: string): Promise<SeedResult> {
  if (demoPassword.length < 8) {
    throw new Error("DEMO_PASSWORD must be at least 8 characters.");
  }

  let usersCreated = 0;
  const idByKey = new Map<string, string>();

  for (const seedUser of SEED_USERS) {
    let [existing] = await db.select().from(users).where(eq(users.email, seedUser.email));
    if (!existing) {
      // Sign up through Better Auth so the password is hashed the same way as real sign-ups.
      await auth.api.signUpEmail({
        body: { name: seedUser.name, email: seedUser.email, password: demoPassword },
      });
      usersCreated++;
      [existing] = await db.select().from(users).where(eq(users.email, seedUser.email));
    }
    await db
      .update(users)
      .set({ role: seedUser.role, isDemo: seedUser.isDemo, name: seedUser.name })
      .where(eq(users.id, existing.id));
    idByKey.set(seedUser.key, existing.id);
  }

  const seedUserIds = [...idByKey.values()];
  const existingTickets = await db
    .select({ id: tickets.id })
    .from(tickets)
    .where(inArray(tickets.customerId, seedUserIds))
    .limit(1);
  if (existingTickets.length > 0) {
    return { usersCreated, ticketsCreated: 0 };
  }

  let ticketsCreated = 0;
  // Oldest first, so the queue shows a realistic spread of creation times.
  const now = Date.now();
  for (const [index, seedTicket] of SEED_TICKETS.entries()) {
    const createdAt = new Date(now - (SEED_TICKETS.length - index) * 3_600_000);
    const [ticket] = await db
      .insert(tickets)
      .values({
        customerId: idByKey.get(seedTicket.customer)!,
        subject: seedTicket.subject,
        body: seedTicket.body,
        category: seedTicket.category,
        priority: seedTicket.priority,
        status: seedTicket.status,
        summary: seedTicket.summary,
        needsTriage: seedTicket.category === null,
        createdAt,
        updatedAt: createdAt,
      })
      .returning();
    ticketsCreated++;
    for (const [replyIndex, reply] of seedTicket.replies.entries()) {
      await db.insert(messages).values({
        ticketId: ticket.id,
        authorId: idByKey.get(reply.author)!,
        body: reply.body,
        createdAt: new Date(createdAt.getTime() + (replyIndex + 1) * 600_000),
      });
    }
  }

  return { usersCreated, ticketsCreated };
}
