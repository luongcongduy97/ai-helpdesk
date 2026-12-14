"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { indexArticle } from "@/lib/articles/indexing";
import { createArticle, deleteArticle, updateArticle } from "@/lib/articles/service";
import { getAiProvider } from "@/lib/ai/provider";
import { currentActorWithRole } from "@/lib/current-actor";

export type ArticleFormState = {
  error?: string;
  fieldErrors?: Partial<Record<"title" | "body", string[]>>;
  values?: { title: string; body: string };
};

function readForm(formData: FormData) {
  return { title: formData.get("title"), body: formData.get("body") };
}

function failed(
  input: { title: unknown; body: unknown },
  result: { notFound?: true; fieldErrors?: ArticleFormState["fieldErrors"] },
): ArticleFormState {
  return {
    error: result.notFound ? "This article no longer exists." : undefined,
    fieldErrors: result.fieldErrors,
    values: { title: String(input.title ?? ""), body: String(input.body ?? "") },
  };
}

/** Rebuild the article's search chunks; returns the query string for the result notice. */
async function reindex(articleId: string, userId: string): Promise<string> {
  const result = await indexArticle(getDb(), getAiProvider(), articleId, { userId });
  return result && !result.embedded ? `saved=1&index=${result.reason ?? "failed"}` : "saved=1";
}

export async function createArticleAction(
  _prev: ArticleFormState,
  formData: FormData,
): Promise<ArticleFormState> {
  const actor = await currentActorWithRole("agent", "/agent/articles/new");
  const input = readForm(formData);
  const result = await createArticle(getDb(), actor, input);
  if (!result.ok) return failed(input, result);
  const query = await reindex(result.articleId, actor.id);
  revalidatePath("/agent/articles");
  redirect(`/agent/articles/${result.articleId}?${query}`);
}

export async function updateArticleAction(
  articleId: string,
  _prev: ArticleFormState,
  formData: FormData,
): Promise<ArticleFormState> {
  const actor = await currentActorWithRole("agent");
  const input = readForm(formData);
  const result = await updateArticle(getDb(), actor, articleId, input);
  if (!result.ok) return failed(input, result);
  const query = await reindex(articleId, actor.id);
  revalidatePath("/agent/articles");
  revalidatePath(`/agent/articles/${articleId}`);
  redirect(`/agent/articles/${articleId}?${query}`);
}

export async function deleteArticleAction(articleId: string): Promise<void> {
  const actor = await currentActorWithRole("agent");
  await deleteArticle(getDb(), actor, articleId);
  revalidatePath("/agent/articles");
  redirect("/agent/articles?deleted=1");
}
