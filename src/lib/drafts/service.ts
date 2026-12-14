import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { aiDrafts, type DraftSource, type DraftStep, messages, tickets } from "@/db/schema";
import { type Actor, assertRole } from "../actor";
import { replySchema, ticketIdSchema } from "../tickets/validation";

export type PendingDraft = {
  id: string;
  body: string;
  sources: DraftSource[];
  steps: DraftStep[];
  isSample: boolean;
  model: string;
  retrievalMode: string;
  createdAt: Date;
};

/** The newest draft waiting for a decision. Agents only: customers never see drafts. */
export async function getPendingDraft(
  db: Db,
  actor: Actor,
  ticketId: string,
): Promise<PendingDraft | null> {
  assertRole(actor, "agent");
  if (!ticketIdSchema.safeParse(ticketId).success) return null;
  const [draft] = await db
    .select({
      id: aiDrafts.id,
      body: aiDrafts.body,
      sources: aiDrafts.sources,
      steps: aiDrafts.steps,
      isSample: aiDrafts.isSample,
      model: aiDrafts.model,
      retrievalMode: aiDrafts.retrievalMode,
      createdAt: aiDrafts.createdAt,
    })
    .from(aiDrafts)
    .where(and(eq(aiDrafts.ticketId, ticketId), eq(aiDrafts.status, "pending")))
    .orderBy(desc(aiDrafts.createdAt))
    .limit(1);
  return draft ?? null;
}

export type DecisionResult =
  | { ok: true; messageId?: string }
  | {
      ok: false;
      notFound?: true;
      alreadyDecided?: true;
      fieldErrors?: Partial<Record<"body", string[]>>;
    };

const draftIdSchema = z.uuid();

/**
 * Approve a pending draft and send it to the customer, optionally with the
 * agent's edits. In one transaction: the draft row is locked, the message is
 * created (the only thing the customer ever sees), the ticket becomes
 * "answered" and the draft is marked approved. A draft can be decided once.
 */
export async function approveDraft(
  db: Db,
  actor: Actor,
  ticketId: string,
  draftId: string,
  input: { body?: unknown } = {},
): Promise<DecisionResult> {
  assertRole(actor, "agent");
  if (!ticketIdSchema.safeParse(ticketId).success || !draftIdSchema.safeParse(draftId).success) {
    return { ok: false, notFound: true };
  }

  return db.transaction(async (tx) => {
    const [draft] = await tx
      .select({ body: aiDrafts.body, status: aiDrafts.status })
      .from(aiDrafts)
      .where(and(eq(aiDrafts.id, draftId), eq(aiDrafts.ticketId, ticketId)))
      .for("update");
    if (!draft) return { ok: false, notFound: true } as const;
    if (draft.status !== "pending") return { ok: false, alreadyDecided: true } as const;

    const parsed = replySchema.safeParse({ body: input.body ?? draft.body });
    if (!parsed.success) {
      return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors } as const;
    }
    const body = parsed.data.body;

    const [message] = await tx
      .insert(messages)
      .values({ ticketId, authorId: actor.id, body })
      .returning({ id: messages.id });
    await tx.update(tickets).set({ status: "answered" }).where(eq(tickets.id, ticketId));
    await tx
      .update(aiDrafts)
      .set({
        status: "approved",
        edited: body !== draft.body.trim(),
        decidedById: actor.id,
        decidedAt: new Date(),
        sentMessageId: message.id,
      })
      .where(eq(aiDrafts.id, draftId));
    return { ok: true, messageId: message.id } as const;
  });
}

/** Reject a pending draft. Nothing is sent to the customer. */
export async function rejectDraft(
  db: Db,
  actor: Actor,
  ticketId: string,
  draftId: string,
): Promise<DecisionResult> {
  assertRole(actor, "agent");
  if (!ticketIdSchema.safeParse(ticketId).success || !draftIdSchema.safeParse(draftId).success) {
    return { ok: false, notFound: true };
  }
  const updated = await db
    .update(aiDrafts)
    .set({ status: "rejected", decidedById: actor.id, decidedAt: new Date() })
    .where(
      and(
        eq(aiDrafts.id, draftId),
        eq(aiDrafts.ticketId, ticketId),
        eq(aiDrafts.status, "pending"),
      ),
    )
    .returning({ id: aiDrafts.id });
  if (updated.length > 0) return { ok: true };
  const [exists] = await db
    .select({ id: aiDrafts.id })
    .from(aiDrafts)
    .where(and(eq(aiDrafts.id, draftId), eq(aiDrafts.ticketId, ticketId)));
  return exists ? { ok: false, alreadyDecided: true } : { ok: false, notFound: true };
}
