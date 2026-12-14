"use server";

import { revalidatePath } from "next/cache";
import type { ReplyState } from "@/components/reply-form";
import { getDb } from "@/db";
import { currentActorWithRole } from "@/lib/current-actor";
import { approveDraft, rejectDraft } from "@/lib/drafts/service";
import { addAgentReply, updateTicketFields } from "@/lib/tickets/service";

export async function agentReplyAction(
  ticketId: string,
  prev: ReplyState,
  formData: FormData,
): Promise<ReplyState> {
  const actor = await currentActorWithRole("agent");
  const body = formData.get("body");
  const result = await addAgentReply(getDb(), actor, ticketId, { body });
  if (!result.ok) {
    return {
      error: result.notFound ? "This ticket no longer exists." : undefined,
      fieldErrors: result.fieldErrors,
      values: { body: String(body ?? "") },
    };
  }
  revalidatePath(`/agent/tickets/${ticketId}`);
  return { sent: (prev.sent ?? 0) + 1 };
}

export type UpdateFieldsState = { error?: string; saved?: number };

export async function updateTicketFieldsAction(
  ticketId: string,
  prev: UpdateFieldsState,
  formData: FormData,
): Promise<UpdateFieldsState> {
  const actor = await currentActorWithRole("agent");
  const result = await updateTicketFields(getDb(), actor, ticketId, {
    status: formData.get("status"),
    category: formData.get("category"),
    priority: formData.get("priority"),
  });
  if (!result.ok) {
    return { error: result.notFound ? "This ticket no longer exists." : "Choose valid values." };
  }
  revalidatePath(`/agent/tickets/${ticketId}`);
  return { saved: (prev.saved ?? 0) + 1 };
}

export type DraftDecisionState = {
  error?: string;
  fieldErrors?: Partial<Record<"body", string[]>>;
  values?: { body: string };
};

const DECISION_ERRORS = {
  notFound: "This draft no longer exists.",
  alreadyDecided: "This draft was already approved or rejected. Reload the page.",
};

export async function approveDraftAction(
  ticketId: string,
  draftId: string,
  _prev: DraftDecisionState,
  formData: FormData,
): Promise<DraftDecisionState> {
  const actor = await currentActorWithRole("agent");
  // "body" is only sent by the "Edit and send" form.
  const body = formData.get("body");
  const result = await approveDraft(getDb(), actor, ticketId, draftId, {
    body: body === null ? undefined : body,
  });
  if (!result.ok) {
    return {
      error: result.notFound
        ? DECISION_ERRORS.notFound
        : result.alreadyDecided
          ? DECISION_ERRORS.alreadyDecided
          : undefined,
      fieldErrors: result.fieldErrors,
      values: body === null ? undefined : { body: String(body) },
    };
  }
  revalidatePath(`/agent/tickets/${ticketId}`);
  return {};
}

export async function rejectDraftAction(
  ticketId: string,
  draftId: string,
): Promise<DraftDecisionState> {
  const actor = await currentActorWithRole("agent");
  const result = await rejectDraft(getDb(), actor, ticketId, draftId);
  if (!result.ok) {
    return { error: result.notFound ? DECISION_ERRORS.notFound : DECISION_ERRORS.alreadyDecided };
  }
  revalidatePath(`/agent/tickets/${ticketId}`);
  return {};
}
