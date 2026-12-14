import { z } from "zod";
import { MAX_ARTICLE_LENGTH, MAX_SUBJECT_LENGTH } from "@/db/schema";

export const articleSchema = z.object({
  title: z
    .string("Enter a title.")
    .trim()
    .min(1, "Enter a title.")
    .max(MAX_SUBJECT_LENGTH, `Use at most ${MAX_SUBJECT_LENGTH} characters.`),
  body: z
    .string("Write the article.")
    .trim()
    .min(1, "Write the article.")
    .max(
      MAX_ARTICLE_LENGTH,
      `Use at most ${MAX_ARTICLE_LENGTH.toLocaleString("en-US")} characters.`,
    ),
});

export type ArticleInput = z.infer<typeof articleSchema>;
export const articleIdSchema = z.uuid();
