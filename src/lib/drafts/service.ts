import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { aiDrafts, type DraftSource } from "@/db/schema";
import { type Actor, assertRole } from "../actor";
import { ticketIdSchema } from "../tickets/validation";

export type PendingDraft = {
  id: string;
  body: string;
  sources: DraftSource[];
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
