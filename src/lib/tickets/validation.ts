import { z } from "zod";
import { MAX_INPUT_LENGTH, MAX_SUBJECT_LENGTH } from "@/db/schema";

export const newTicketSchema = z.object({
  subject: z
    .string("Enter a subject.")
    .trim()
    .min(1, "Enter a subject.")
    .max(MAX_SUBJECT_LENGTH, `Use at most ${MAX_SUBJECT_LENGTH} characters.`),
  body: z
    .string("Describe your problem.")
    .trim()
    .min(1, "Describe your problem.")
    .max(MAX_INPUT_LENGTH, `Use at most ${MAX_INPUT_LENGTH.toLocaleString("en-US")} characters.`),
});

export type NewTicketInput = z.infer<typeof newTicketSchema>;

export const ticketIdSchema = z.uuid();
