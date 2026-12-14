import { embedMany } from "ai";
import { asc, eq, isNull, ne, or } from "drizzle-orm";
import type { Db } from "@/db/client";
import { articleChunks, articles, EMBEDDING_DIMENSIONS } from "@/db/schema";
import { type AiFailureReason, aiFailureReason } from "../ai/errors";
import { type AiLimits, withAiLimit } from "../ai/limits";
import type { AiProvider } from "../ai/provider";
import { chunkText, embeddingInput } from "./chunking";

export const EMBED_TIMEOUT_MS = 20_000;

export type IndexResult = {
  chunks: number;
  /** False when the chunks were stored for full-text search only. */
  embedded: boolean;
  reason?: AiFailureReason | "limit_reached";
};

/** Embed texts as documents and check that every vector has the expected size. */
export async function embedDocuments(provider: AiProvider, values: string[]): Promise<number[][]> {
  if (values.length === 0) return [];
  const { embeddings } = await embedMany({
    model: provider.embeddingModel,
    values,
    providerOptions: provider.embeddingProviderOptions("document"),
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(EMBED_TIMEOUT_MS),
  });
  if (
    embeddings.length !== values.length ||
    embeddings.some((e) => e.length !== EMBEDDING_DIMENSIONS)
  ) {
    throw new Error(`Expected ${values.length} embeddings of ${EMBEDDING_DIMENSIONS} dimensions.`);
  }
  return embeddings;
}

/**
 * Rebuild the chunks of one article. Old chunks are replaced in one
 * transaction, so search never sees a half-updated article. If embedding
 * fails, the chunks are still stored (without vectors) for full-text search.
 *
 * `userId` counts the call against that user's daily AI limit; leave it out
 * for operator commands such as `pnpm db:reembed`.
 */
export async function indexArticle(
  db: Db,
  provider: AiProvider,
  articleId: string,
  options: { userId?: string; limits?: AiLimits } = {},
): Promise<IndexResult | null> {
  const [article] = await db
    .select({ title: articles.title, body: articles.body })
    .from(articles)
    .where(eq(articles.id, articleId));
  if (!article) return null;

  const chunks = chunkText(article.body);
  let embeddings: number[][] | null = null;
  let reason: IndexResult["reason"];
  try {
    const embed = () =>
      embedDocuments(
        provider,
        chunks.map((c) => embeddingInput(article.title, c)),
      );
    if (options.userId) {
      const result = await withAiLimit(
        { db, provider, userId: options.userId, limits: options.limits },
        embed,
      );
      if (result.status === "limited") reason = "limit_reached";
      else embeddings = result.value;
    } else {
      embeddings = await embed();
    }
  } catch (error) {
    reason = aiFailureReason(error);
    console.warn(`Article ${articleId}: embedding failed (${reason}); full-text search only.`);
  }

  await db.transaction(async (tx) => {
    await tx.delete(articleChunks).where(eq(articleChunks.articleId, articleId));
    if (chunks.length > 0) {
      await tx.insert(articleChunks).values(
        chunks.map((content, chunkIndex) => ({
          articleId,
          chunkIndex,
          content,
          embedding: embeddings?.[chunkIndex] ?? null,
          embeddingModel: embeddings ? provider.embeddingModelName : null,
        })),
      );
    }
  });

  return { chunks: chunks.length, embedded: embeddings !== null, reason };
}

/**
 * Re-embed articles whose chunks are missing, have no vector, or were made by
 * another embedding model. With `all`, every article is rebuilt.
 */
export async function reembedArticles(
  db: Db,
  provider: AiProvider,
  options: { all?: boolean; missingOnly?: boolean } = {},
): Promise<{ articles: number; embedded: number; failed: number }> {
  const all = await db.select({ id: articles.id }).from(articles).orderBy(asc(articles.createdAt));
  let ids = all.map((a) => a.id);
  if (options.missingOnly) {
    // Only articles with no chunks at all; vectors of another model are left alone.
    const withChunks = await db.selectDistinct({ id: articleChunks.articleId }).from(articleChunks);
    const indexed = new Set(withChunks.map((r) => r.id));
    ids = ids.filter((id) => !indexed.has(id));
  } else if (!options.all) {
    const stale = await db
      .selectDistinct({ id: articleChunks.articleId })
      .from(articleChunks)
      .where(
        or(
          isNull(articleChunks.embedding),
          isNull(articleChunks.embeddingModel),
          ne(articleChunks.embeddingModel, provider.embeddingModelName),
        ),
      );
    const withChunks = await db.selectDistinct({ id: articleChunks.articleId }).from(articleChunks);
    const indexed = new Set(withChunks.map((r) => r.id));
    const staleIds = new Set(stale.map((r) => r.id));
    ids = ids.filter((id) => staleIds.has(id) || !indexed.has(id));
  }

  let embedded = 0;
  let failed = 0;
  for (const id of ids) {
    const result = await indexArticle(db, provider, id);
    if (result?.embedded) embedded++;
    else failed++;
  }
  return { articles: ids.length, embedded, failed };
}

/** Count chunks per embedding model, for the reembed command's report. */
export async function embeddingModelsInUse(db: Db) {
  const rows = await db.select({ model: articleChunks.embeddingModel }).from(articleChunks);
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = row.model ?? "(none: full-text only)";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Object.fromEntries(counts);
}
