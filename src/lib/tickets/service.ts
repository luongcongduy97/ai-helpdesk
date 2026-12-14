import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { tickets } from "@/db/schema";
import { type Actor, assertRole } from "../actor";
import { newTicketSchema } from "./validation";

export type FieldErrors<K extends string> = Partial<Record<K, string[]>>;

export type CreateTicketResult =
  { ok: true; ticketId: string } | { ok: false; fieldErrors: FieldErrors<"subject" | "body"> };

/** A customer opens a new ticket. Input is untrusted and validated here, on the server. */
export async function createTicket(
  db: Db,
  actor: Actor,
  input: unknown,
): Promise<CreateTicketResult> {
  assertRole(actor, "customer");
  const parsed = newTicketSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const [ticket] = await db
    .insert(tickets)
    .values({ customerId: actor.id, subject: parsed.data.subject, body: parsed.data.body })
    .returning({ id: tickets.id });
  return { ok: true, ticketId: ticket.id };
}

/** Tickets of the acting customer, newest first. */
export async function listCustomerTickets(db: Db, actor: Actor) {
  assertRole(actor, "customer");
  return db
    .select({
      id: tickets.id,
      subject: tickets.subject,
      status: tickets.status,
      category: tickets.category,
      createdAt: tickets.createdAt,
      updatedAt: tickets.updatedAt,
    })
    .from(tickets)
    .where(eq(tickets.customerId, actor.id))
    .orderBy(desc(tickets.createdAt));
}
