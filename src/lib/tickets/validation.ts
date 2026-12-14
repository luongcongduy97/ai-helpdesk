import { z } from "zod";
import { CATEGORIES, MAX_INPUT_LENGTH, MAX_SUBJECT_LENGTH, STATUSES } from "@/db/schema";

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

/** "unclassified" selects tickets without a category (for example when AI classification failed). */
export const queueFiltersSchema = z.object({
  status: z.enum(STATUSES).optional().catch(undefined),
  category: z
    .enum([...CATEGORIES, "unclassified"])
    .optional()
    .catch(undefined),
});

export type QueueFilters = z.infer<typeof queueFiltersSchema>;

/** Read queue filters from URL search params. Unknown values are ignored instead of failing. */
export function parseQueueFilters(
  params: Record<string, string | string[] | undefined>,
): QueueFilters {
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  return queueFiltersSchema.parse({
    status: first(params.status) || undefined,
    category: first(params.category) || undefined,
  });
}
