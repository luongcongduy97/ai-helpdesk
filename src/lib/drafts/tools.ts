import { tool } from "ai";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { type DraftSource, messages, tickets, users } from "@/db/schema";
import type { AiProvider } from "../ai/provider";
import { findRelevantChunks, type RetrievedChunk } from "../articles/retrieval";

export const MAX_TOOL_STEPS = 4;
export const PAST_TICKETS_LIMIT = 5;

/** Gives every retrieved chunk one stable reference (S1, S2, ...) for the whole draft. */
export class SourceRegistry {
  private byChunk = new Map<string, DraftSource>();

  add(chunk: Pick<RetrievedChunk, "chunkId" | "articleId" | "title">): DraftSource {
    const existing = this.byChunk.get(chunk.chunkId);
    if (existing) return existing;
    const source = {
      ref: `S${this.byChunk.size + 1}`,
      articleId: chunk.articleId,
      chunkId: chunk.chunkId,
      title: chunk.title,
    };
    this.byChunk.set(chunk.chunkId, source);
    return source;
  }

  all(): DraftSource[] {
    return [...this.byChunk.values()];
  }
}

export type PastTicket = {
  subject: string;
  status: string;
  category: string | null;
  createdAt: string;
  lastSupportReply: string | null;
};

/**
 * Read-only tools for the draft writer. Their scope is fixed by the server
 * when the tools are created (the ticket's own customer), never by the
 * model's input: the input schemas have no customer or ticket field, and
 * unknown fields are dropped. No tool can write, send or delete anything.
 */
export function createDraftTools(options: {
  db: Db;
  provider: AiProvider;
  ticketId: string;
  customerId: string;
  sources: SourceRegistry;
}) {
  const { db, provider, ticketId, customerId, sources } = options;
  return {
    searchArticles: tool({
      description:
        "Search the help articles. Returns up to 3 relevant passages with a reference id (like S4) to cite.",
      inputSchema: z.object({
        query: z.string().trim().min(1).max(200).describe("What to look for, in a few words."),
      }),
      execute: async ({ query }) => {
        const result = await findRelevantChunks(db, provider, query);
        return result.chunks.map((chunk) => ({
          ref: sources.add(chunk).ref,
          title: chunk.title,
          content: chunk.content,
        }));
      },
    }),
    getPastTickets: tool({
      description:
        "Get this customer's earlier tickets (subject, status, and the last reply from support). Takes no input.",
      inputSchema: z.object({}),
      execute: async (): Promise<PastTicket[]> => getPastTickets(db, customerId, ticketId),
    }),
  };
}

export type DraftTools = ReturnType<typeof createDraftTools>;

/** Earlier tickets of one customer, with the last message sent by support (never drafts). */
export async function getPastTickets(
  db: Db,
  customerId: string,
  excludeTicketId: string,
): Promise<PastTicket[]> {
  const rows = await db
    .select({
      id: tickets.id,
      subject: tickets.subject,
      status: tickets.status,
      category: tickets.category,
      createdAt: tickets.createdAt,
    })
    .from(tickets)
    .where(and(eq(tickets.customerId, customerId), ne(tickets.id, excludeTicketId)))
    .orderBy(desc(tickets.createdAt))
    .limit(PAST_TICKETS_LIMIT);
  if (rows.length === 0) return [];

  const replies = await db
    .select({ ticketId: messages.ticketId, body: messages.body, createdAt: messages.createdAt })
    .from(messages)
    .innerJoin(users, eq(users.id, messages.authorId))
    .where(
      and(
        inArray(
          messages.ticketId,
          rows.map((r) => r.id),
        ),
        eq(users.role, "agent"),
      ),
    )
    .orderBy(desc(messages.createdAt));
  const lastReply = new Map<string, string>();
  for (const reply of replies)
    if (!lastReply.has(reply.ticketId)) lastReply.set(reply.ticketId, reply.body);

  return rows.map((r) => ({
    subject: r.subject,
    status: r.status,
    category: r.category,
    createdAt: r.createdAt.toISOString(),
    lastSupportReply: lastReply.get(r.id)?.slice(0, 500) ?? null,
  }));
}

/** A short, human-readable line for the agent, e.g. 'Searched help articles for "refund": 2 results'. */
export function summariseToolResult(toolName: string, input: unknown, output: unknown): string {
  const count = Array.isArray(output) ? output.length : 0;
  if (toolName === "searchArticles") {
    const query = (input as { query?: string })?.query ?? "";
    return `Searched help articles for "${query}": ${count} ${count === 1 ? "result" : "results"}`;
  }
  if (toolName === "getPastTickets") {
    return `Looked up the customer's earlier tickets: ${count} found`;
  }
  return `Called ${toolName}`;
}
