import { streamText } from "ai";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { aiDrafts, type DraftSource, MAX_INPUT_LENGTH, messages, tickets } from "@/db/schema";
import { type Actor, assertRole } from "../actor";
import { aiFailureReason } from "../ai/errors";
import { type AiLimits, LIMIT_MESSAGES, readAiLimits, reserveAiCall } from "../ai/limits";
import { type AiProvider, createMockProvider } from "../ai/provider";
import { findRelevantChunks } from "../articles/retrieval";
import { ticketIdSchema } from "../tickets/validation";
import { buildDraftPrompt, DRAFT_SYSTEM_PROMPT, NO_SOURCE_REPLY } from "./prompt";

export const DRAFT_TIMEOUT_MS = 30_000;
export const DRAFT_MAX_OUTPUT_TOKENS = 600;

export type DraftEvent =
  | {
      type: "meta";
      sources: DraftSource[];
      isSample: boolean;
      retrievalMode: "vector" | "fulltext";
      notice?: string;
    }
  | { type: "text"; delta: string }
  /** The real AI failed before writing anything; a sample response follows. */
  | { type: "fallback"; notice: string }
  | { type: "done"; draftId: string; incomplete: boolean }
  | { type: "error"; message: string };

const UNAVAILABLE = {
  rate_limited: "The AI service has reached its free quota.",
  timeout: "The AI service did not answer in time.",
  invalid_output: "The AI service returned an unusable answer.",
  provider_error: "The AI service is not available.",
} as const;

async function loadTicket(db: Db, ticketId: string) {
  if (!ticketIdSchema.safeParse(ticketId).success) return null;
  const [ticket] = await db
    .select({
      id: tickets.id,
      subject: tickets.subject,
      body: tickets.body,
      customerId: tickets.customerId,
    })
    .from(tickets)
    .where(eq(tickets.id, ticketId));
  if (!ticket) return null;
  const [latest] = await db
    .select({ body: messages.body })
    .from(messages)
    .where(and(eq(messages.ticketId, ticketId), eq(messages.authorId, ticket.customerId)))
    .orderBy(desc(messages.createdAt))
    .limit(1);
  return { ...ticket, latestCustomerMessage: latest?.body };
}

/**
 * Generate a draft reply for a ticket and stream it as events. The draft is
 * based only on retrieved help-article chunks; with no source the model is
 * not called at all. The finished draft is stored as "pending" for an agent
 * to approve, edit or reject. Agents only.
 */
export async function* generateDraft(
  db: Db,
  provider: AiProvider,
  actor: Actor,
  ticketId: string,
  options: { limits?: AiLimits; now?: Date; timeoutMs?: number } = {},
): AsyncGenerator<DraftEvent> {
  assertRole(actor, "agent");
  const ticket = await loadTicket(db, ticketId);
  if (!ticket) {
    yield { type: "error", message: "This ticket no longer exists." };
    return;
  }

  // Over the daily limit: use the sample model (free) and full-text search.
  let active = provider;
  let notice = provider.notice;
  if (!provider.isSample) {
    const decision = await reserveAiCall(
      db,
      actor.id,
      options.limits ?? readAiLimits(),
      options.now,
    );
    if (!decision.allowed) {
      notice = LIMIT_MESSAGES[decision.reason];
      active = createMockProvider(notice);
    }
  }

  const query = [ticket.subject, ticket.body, ticket.latestCustomerMessage]
    .filter(Boolean)
    .join("\n");
  const retrieval = await findRelevantChunks(db, active, query, {
    // After a fallback to the sample model, use full-text search only.
    useVectors: active === provider,
  });
  const sources: DraftSource[] = retrieval.chunks.map((chunk, i) => ({
    ref: `S${i + 1}`,
    articleId: chunk.articleId,
    chunkId: chunk.chunkId,
    title: chunk.title,
  }));

  if (sources.length === 0) {
    yield { type: "meta", sources, isSample: false, retrievalMode: retrieval.mode, notice };
    yield { type: "text", delta: NO_SOURCE_REPLY };
    const draftId = await saveDraft(db, actor, ticket.id, {
      body: NO_SOURCE_REPLY,
      sources,
      isSample: false,
      model: "none",
      retrievalMode: retrieval.mode,
    });
    yield { type: "done", draftId, incomplete: false };
    return;
  }

  yield { type: "meta", sources, isSample: active.isSample, retrievalMode: retrieval.mode, notice };

  const prompt = buildDraftPrompt(
    ticket,
    retrieval.chunks.map((c, i) => ({ ref: sources[i].ref, title: c.title, content: c.content })),
  );

  let text = "";
  let incomplete = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    let failure: unknown;
    const result = streamText({
      model: active.languageModel,
      system: DRAFT_SYSTEM_PROMPT,
      prompt,
      temperature: 0.2,
      maxOutputTokens: DRAFT_MAX_OUTPUT_TOKENS,
      maxRetries: 1,
      timeout: { totalMs: options.timeoutMs ?? DRAFT_TIMEOUT_MS },
      onError: () => {},
    });
    try {
      for await (const part of result.stream) {
        if (part.type === "text-delta" && part.text) {
          text += part.text;
          yield { type: "text", delta: part.text };
        } else if (part.type === "error") {
          failure = part.error;
          break;
        } else if (part.type === "abort") {
          failure = new Error("aborted");
          break;
        }
      }
    } catch (error) {
      failure = error;
    }
    if (!failure) break;

    const reason = aiFailureReason(failure);
    console.warn(`Ticket ${ticket.id}: draft generation failed (${reason}).`);
    if (text.length === 0 && !active.isSample) {
      // Nothing written yet: switch to a labelled sample response.
      notice = `${UNAVAILABLE[reason]} A sample response is shown instead.`;
      active = createMockProvider(notice);
      yield { type: "fallback", notice };
      continue;
    }
    incomplete = true;
    break;
  }

  if (text.trim().length === 0) {
    yield { type: "error", message: "The AI could not write a draft. Please reply by hand." };
    return;
  }

  const draftId = await saveDraft(db, actor, ticket.id, {
    body: text.trim().slice(0, MAX_INPUT_LENGTH),
    sources,
    isSample: active.isSample,
    model: active.modelName,
    retrievalMode: retrieval.mode,
  });
  yield { type: "done", draftId, incomplete };
}

async function saveDraft(
  db: Db,
  actor: Actor,
  ticketId: string,
  draft: {
    body: string;
    sources: DraftSource[];
    isSample: boolean;
    model: string;
    retrievalMode: string;
  },
): Promise<string> {
  const [row] = await db
    .insert(aiDrafts)
    .values({ ticketId, createdById: actor.id, ...draft })
    .returning({ id: aiDrafts.id });
  return row.id;
}
