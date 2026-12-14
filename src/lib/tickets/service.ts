import { and, asc, desc, eq, isNull, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { messages, tickets, users } from "@/db/schema";
import { type Actor, assertRole } from "../actor";
import { newTicketSchema, type QueueFilters, ticketIdSchema } from "./validation";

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

export type ConversationMessage = {
  id: string;
  body: string;
  createdAt: Date;
  authorName: string;
  authorRole: "customer" | "agent";
};

async function loadMessages(db: Db, ticketId: string): Promise<ConversationMessage[]> {
  return db
    .select({
      id: messages.id,
      body: messages.body,
      createdAt: messages.createdAt,
      authorName: users.name,
      authorRole: users.role,
    })
    .from(messages)
    .innerJoin(users, eq(users.id, messages.authorId))
    .where(eq(messages.ticketId, ticketId))
    .orderBy(asc(messages.createdAt));
}

/**
 * One ticket of the acting customer with its conversation, or null when the
 * id is malformed, does not exist, or belongs to someone else. The caller
 * shows "not found" in all three cases, so other customers' tickets are not
 * even confirmed to exist.
 */
export async function getCustomerTicket(db: Db, actor: Actor, ticketId: string) {
  assertRole(actor, "customer");
  if (!ticketIdSchema.safeParse(ticketId).success) return null;
  const [ticket] = await db
    .select({
      id: tickets.id,
      subject: tickets.subject,
      body: tickets.body,
      status: tickets.status,
      category: tickets.category,
      createdAt: tickets.createdAt,
    })
    .from(tickets)
    .where(and(eq(tickets.id, ticketId), eq(tickets.customerId, actor.id)));
  if (!ticket) return null;
  return { ...ticket, messages: await loadMessages(db, ticket.id) };
}

/** The agent's queue: all tickets, optionally filtered, newest first. */
export async function listQueue(db: Db, actor: Actor, filters: QueueFilters = {}) {
  assertRole(actor, "agent");
  const conditions: SQL[] = [];
  if (filters.status) conditions.push(eq(tickets.status, filters.status));
  if (filters.category === "unclassified") conditions.push(isNull(tickets.category));
  else if (filters.category) conditions.push(eq(tickets.category, filters.category));

  return db
    .select({
      id: tickets.id,
      subject: tickets.subject,
      status: tickets.status,
      category: tickets.category,
      priority: tickets.priority,
      needsTriage: tickets.needsTriage,
      createdAt: tickets.createdAt,
      customerName: users.name,
    })
    .from(tickets)
    .innerJoin(users, eq(users.id, tickets.customerId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(tickets.createdAt));
}
