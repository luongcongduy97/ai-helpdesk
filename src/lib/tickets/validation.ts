import { z } from "zod";
import {
  CATEGORIES,
  MAX_INPUT_LENGTH,
  MAX_SUBJECT_LENGTH,
  PRIORITIES,
  STATUSES,
} from "@/db/schema";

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

export const replySchema = z.object({
  body: z
    .string("Write a reply.")
    .trim()
    .min(1, "Write a reply.")
    .max(MAX_INPUT_LENGTH, `Use at most ${MAX_INPUT_LENGTH.toLocaleString("en-US")} characters.`),
});

/** Fields an agent may change by hand. Empty strings mean "no value" for category and priority. */
export const ticketUpdateSchema = z.object({
  status: z.enum(STATUSES),
  category: z.preprocess((v) => (v === "" ? null : v), z.enum(CATEGORIES).nullable()),
  priority: z.preprocess((v) => (v === "" ? null : v), z.enum(PRIORITIES).nullable()),
});

export type TicketUpdate = z.infer<typeof ticketUpdateSchema>;
