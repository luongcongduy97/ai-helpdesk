import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { articles } from "@/db/schema";
import { type Actor, assertRole } from "../actor";
import { articleIdSchema, articleSchema } from "./validation";

type FieldErrors = Partial<Record<"title" | "body", string[]>>;

export type ArticleSaveResult =
  { ok: true; articleId: string } | { ok: false; notFound?: true; fieldErrors?: FieldErrors };

export type ArticleSummary = { id: string; title: string; updatedAt: Date };
export type Article = ArticleSummary & { body: string };

/** Help articles are internal: only agents read and manage them. */
export async function listArticles(db: Db, actor: Actor): Promise<ArticleSummary[]> {
  assertRole(actor, "agent");
  return db
    .select({ id: articles.id, title: articles.title, updatedAt: articles.updatedAt })
    .from(articles)
    .orderBy(desc(articles.updatedAt), articles.title);
}

export async function getArticle(db: Db, actor: Actor, id: string): Promise<Article | null> {
  assertRole(actor, "agent");
  if (!articleIdSchema.safeParse(id).success) return null;
  const [article] = await db
    .select({
      id: articles.id,
      title: articles.title,
      body: articles.body,
      updatedAt: articles.updatedAt,
    })
    .from(articles)
    .where(eq(articles.id, id));
  return article ?? null;
}

export async function createArticle(
  db: Db,
  actor: Actor,
  input: unknown,
): Promise<ArticleSaveResult> {
  assertRole(actor, "agent");
  const parsed = articleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const [article] = await db
    .insert(articles)
    .values({ ...parsed.data, authorId: actor.id })
    .returning({ id: articles.id });
  return { ok: true, articleId: article.id };
}

export async function updateArticle(
  db: Db,
  actor: Actor,
  id: string,
  input: unknown,
): Promise<ArticleSaveResult> {
  assertRole(actor, "agent");
  if (!articleIdSchema.safeParse(id).success) return { ok: false, notFound: true };
  const parsed = articleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const updated = await db
    .update(articles)
    .set(parsed.data)
    .where(eq(articles.id, id))
    .returning({ id: articles.id });
  if (updated.length === 0) return { ok: false, notFound: true };
  return { ok: true, articleId: id };
}

export async function deleteArticle(db: Db, actor: Actor, id: string): Promise<{ ok: boolean }> {
  assertRole(actor, "agent");
  if (!articleIdSchema.safeParse(id).success) return { ok: false };
  const deleted = await db
    .delete(articles)
    .where(eq(articles.id, id))
    .returning({ id: articles.id });
  return { ok: deleted.length > 0 };
}
