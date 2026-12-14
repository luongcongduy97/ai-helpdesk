import { embed } from "ai";
import { and, cosineDistance, desc, eq, isNotNull, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { articleChunks, articles } from "@/db/schema";
import { type AiFailureReason, aiFailureReason } from "../ai/errors";
import type { AiProvider } from "../ai/provider";

export const TOP_K = 3;
export const QUERY_EMBED_TIMEOUT_MS = 10_000;

export type RetrievedChunk = {
  chunkId: string;
  articleId: string;
  title: string;
  content: string;
  /** Cosine similarity (vector search) or ts_rank_cd (full-text search). */
  score: number;
};

export type RetrievalResult = {
  mode: "vector" | "fulltext";
  chunks: RetrievedChunk[];
  /** Why full-text search was used instead of vector search. */
  fallbackReason?: AiFailureReason | "no_vectors" | "skipped";
};

/**
 * Find the help-article chunks most relevant to `query`. Vector search
 * (cosine similarity on chunks embedded by the current model, top 3 above the
 * provider's threshold) is used when possible. If the query cannot be
 * embedded, or no chunk has a vector from the current model, PostgreSQL
 * full-text search is used instead. An empty result means no suitable article.
 */
export async function findRelevantChunks(
  db: Db,
  provider: AiProvider,
  query: string,
  options: { limit?: number; useVectors?: boolean } = {},
): Promise<RetrievalResult> {
  const limit = options.limit ?? TOP_K;
  if (options.useVectors === false) {
    return {
      mode: "fulltext",
      chunks: await fullTextSearch(db, query, limit),
      fallbackReason: "skipped",
    };
  }

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(articleChunks)
    .where(eq(articleChunks.embeddingModel, provider.embeddingModelName));
  if (count === 0) {
    return {
      mode: "fulltext",
      chunks: await fullTextSearch(db, query, limit),
      fallbackReason: "no_vectors",
    };
  }

  let vector: number[];
  try {
    ({ embedding: vector } = await embed({
      model: provider.embeddingModel,
      value: query,
      providerOptions: provider.embeddingProviderOptions("query"),
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(QUERY_EMBED_TIMEOUT_MS),
    }));
  } catch (error) {
    const reason = aiFailureReason(error);
    console.warn(`Query embedding failed (${reason}); using full-text search.`);
    return {
      mode: "fulltext",
      chunks: await fullTextSearch(db, query, limit),
      fallbackReason: reason,
    };
  }

  return { mode: "vector", chunks: await vectorSearch(db, provider, vector, limit) };
}

export async function vectorSearch(
  db: Db,
  provider: AiProvider,
  vector: number[],
  limit: number = TOP_K,
): Promise<RetrievedChunk[]> {
  const distance = cosineDistance(articleChunks.embedding, vector);
  const similarity = sql<number>`1 - (${distance})`;
  const rows = await db
    .select({
      chunkId: articleChunks.id,
      articleId: articleChunks.articleId,
      title: articles.title,
      content: articleChunks.content,
      score: similarity,
    })
    .from(articleChunks)
    .innerJoin(articles, eq(articles.id, articleChunks.articleId))
    .where(
      and(
        isNotNull(articleChunks.embedding),
        eq(articleChunks.embeddingModel, provider.embeddingModelName),
      ),
    )
    .orderBy(distance)
    .limit(limit);
  return rows
    .map((r) => ({ ...r, score: Number(r.score) }))
    .filter((r) => r.score >= provider.minSimilarity);
}

/**
 * Words of the query joined with OR, so a chunk matches if it shares any
 * meaningful word (stop words are removed by the 'english' configuration).
 * Only letters and digits are kept, so the query can never break to_tsquery.
 */
export function toOrTsQuery(query: string): string | null {
  const words = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const unique = [...new Set(words)].slice(0, 30);
  return unique.length > 0 ? unique.join(" | ") : null;
}

export async function fullTextSearch(
  db: Db,
  query: string,
  limit: number = TOP_K,
): Promise<RetrievedChunk[]> {
  const tsQueryText = toOrTsQuery(query);
  if (!tsQueryText) return [];
  const tsQuery = sql`to_tsquery('english', ${tsQueryText})`;
  const rank = sql<number>`ts_rank_cd(${articleChunks.searchVector}, ${tsQuery})`;
  const rows = await db
    .select({
      chunkId: articleChunks.id,
      articleId: articleChunks.articleId,
      title: articles.title,
      content: articleChunks.content,
      score: rank,
    })
    .from(articleChunks)
    .innerJoin(articles, eq(articles.id, articleChunks.articleId))
    .where(sql`${articleChunks.searchVector} @@ ${tsQuery}`)
    .orderBy(desc(rank), articleChunks.id)
    .limit(limit);
  return rows.map((r) => ({ ...r, score: Number(r.score) }));
}
