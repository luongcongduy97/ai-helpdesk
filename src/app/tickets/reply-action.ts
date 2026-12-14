"use server";

import { revalidatePath } from "next/cache";
import type { ReplyState } from "@/components/reply-form";
import { getDb } from "@/db";
import { currentActorWithRole } from "@/lib/current-actor";
import { addCustomerReply } from "@/lib/tickets/service";

export async function customerReplyAction(
  ticketId: string,
  prev: ReplyState,
  formData: FormData,
): Promise<ReplyState> {
  const actor = await currentActorWithRole("customer");
  const body = formData.get("body");
  const result = await addCustomerReply(getDb(), actor, ticketId, { body });
  if (!result.ok) {
    return {
      error: result.notFound ? "This ticket could not be found." : undefined,
      fieldErrors: result.fieldErrors,
      values: { body: String(body ?? "") },
    };
  }
  revalidatePath(`/tickets/${ticketId}`);
  return { sent: (prev.sent ?? 0) + 1 };
}
