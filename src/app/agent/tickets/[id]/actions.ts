"use server";

import { revalidatePath } from "next/cache";
import type { ReplyState } from "@/components/reply-form";
import { getDb } from "@/db";
import { currentActorWithRole } from "@/lib/current-actor";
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
