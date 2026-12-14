"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getDb } from "@/db";
import { currentActorWithRole } from "@/lib/current-actor";
import { getAiProvider } from "@/lib/ai/provider";
import { classifyTicket } from "@/lib/tickets/classify";
import { createTicket } from "@/lib/tickets/service";

export type NewTicketState = {
  fieldErrors?: Partial<Record<"subject" | "body", string[]>>;
  values?: { subject: string; body: string };
};

export async function createTicketAction(
  _prev: NewTicketState,
  formData: FormData,
): Promise<NewTicketState> {
  const actor = await currentActorWithRole("customer", "/tickets/new");
  const input = { subject: formData.get("subject"), body: formData.get("body") };
  const result = await createTicket(getDb(), actor, input);
  if (!result.ok) {
    return {
      fieldErrors: result.fieldErrors,
      values: { subject: String(input.subject ?? ""), body: String(input.body ?? "") },
    };
  }
  // Classify after the response is sent, so the form stays fast.
  const { ticketId } = result;
  after(async () => {
    await classifyTicket(getDb(), getAiProvider(), ticketId, { userId: actor.id });
  });
  revalidatePath("/tickets");
  redirect(`/tickets/${result.ticketId}?created=1`);
}
