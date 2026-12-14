"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { currentActorWithRole } from "@/lib/current-actor";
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
  revalidatePath("/tickets");
  redirect(`/tickets/${result.ticketId}?created=1`);
}
