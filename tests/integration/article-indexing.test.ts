import { APICallError } from "ai";
import { MockEmbeddingModelV4 } from "ai/test";
import { asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { articleChunks, articles } from "@/db/schema";
import { type AiProvider, createMockProvider, EMBEDDING_DIMENSIONS } from "@/lib/ai/provider";
import { indexArticle, reembedArticles } from "@/lib/articles/indexing";
import { createArticle, updateArticle } from "@/lib/articles/service";
import { closeTestDb, createUser, resetDb, testDb } from "./helpers";

beforeEach(resetDb);
afterAll(closeTestDb);
vi.spyOn(console, "warn").mockImplementation(() => {});

const mock = createMockProvider();
const longBody = Array.from(
  { length: 6 },
  (_, i) => `Section ${i + 1}. ${"Refunds are processed within five business days. ".repeat(3)}`,
).join("\n\n");

async function newArticle(body = longBody) {
  const agent = await createUser({ role: "agent" });
  const result = await createArticle(testDb(), agent, { title: "Refund policy", body });
  if (!result.ok) throw new Error("setup failed");
  return { agent, articleId: result.articleId };
}

const chunksOf = (articleId: string) =>
  testDb()
    .select()
    .from(articleChunks)
    .where(eq(articleChunks.articleId, articleId))
    .orderBy(asc(articleChunks.chunkIndex));

function providerWithEmbedding(model: MockEmbeddingModelV4): AiProvider {
  return {
    ...mock,
    name: "gemini",
    isSample: false,
    embeddingModel: model,
    embeddingModelName: "test/embedding@768",
  };
}

describe("indexArticle", () => {
  it("stores chunks with 768-dimension vectors and the model name", async () => {
    const { articleId } = await newArticle();
    const result = await indexArticle(testDb(), mock, articleId);
    expect(result).toEqual({ chunks: expect.any(Number), embedded: true, reason: undefined });
    expect(result!.chunks).toBeGreaterThan(1);

    const chunks = await chunksOf(articleId);
    expect(chunks).toHaveLength(result!.chunks);
    for (const chunk of chunks) {
      expect(chunk.embedding).toHaveLength(EMBEDDING_DIMENSIONS);
      expect(chunk.embeddingModel).toBe(mock.embeddingModelName);
    }
    // The vector column really is vector(768) in PostgreSQL.
    const [{ dims }] = await testDb().execute<{ dims: number }>(
      sql`select vector_dims(embedding) as dims from article_chunks limit 1`,
    );
    expect(dims).toBe(768);
  });

  it("replaces the old chunks and vectors when the article is edited", async () => {
    const { agent, articleId } = await newArticle();
    await indexArticle(testDb(), mock, articleId);
    const before = await chunksOf(articleId);

    await updateArticle(testDb(), agent, articleId, {
      title: "Password reset",
      body: "Choose Forgot password on the sign-in page.",
    });
    await indexArticle(testDb(), mock, articleId);
    const after = await chunksOf(articleId);

    expect(after).toHaveLength(1);
    expect(after[0].content).toBe("Choose Forgot password on the sign-in page.");
    expect(after[0].embedding).not.toEqual(before[0].embedding);
    const oldIds = new Set(before.map((c) => c.id));
    expect(after.some((c) => oldIds.has(c.id))).toBe(false);
  });

  it("deletes the chunks when the article is deleted", async () => {
    const { articleId } = await newArticle();
    await indexArticle(testDb(), mock, articleId);
    await testDb().delete(articles).where(eq(articles.id, articleId));
    expect(await chunksOf(articleId)).toHaveLength(0);
  });

  it("keeps the chunks for full-text search when embedding fails", async () => {
    const { articleId } = await newArticle();
    const model = new MockEmbeddingModelV4({
      doEmbed: async () => {
        throw new APICallError({
          message: "Resource exhausted",
          url: "https://example.test",
          requestBodyValues: {},
          statusCode: 429,
          isRetryable: false,
        });
      },
    });
    const result = await indexArticle(testDb(), providerWithEmbedding(model), articleId);
    expect(result).toMatchObject({ embedded: false, reason: "rate_limited" });

    const chunks = await chunksOf(articleId);
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks.every((c) => c.embedding === null && c.embeddingModel === null)).toBe(true);
    const [{ found }] = await testDb().execute<{ found: number }>(
      sql`select count(*)::int as found from article_chunks
          where search_vector @@ websearch_to_tsquery('english', 'refund processed')`,
    );
    expect(found).toBeGreaterThan(0);
  });

  it("rejects vectors of the wrong size", async () => {
    const { articleId } = await newArticle("Short text.");
    const model = new MockEmbeddingModelV4({
      doEmbed: async ({ values }) => ({ embeddings: values.map(() => [0.1, 0.2]), warnings: [] }),
    });
    const result = await indexArticle(testDb(), providerWithEmbedding(model), articleId);
    expect(result).toMatchObject({ embedded: false });
  });

  it("does not call the model when the agent's daily limit is reached", async () => {
    const { agent, articleId } = await newArticle("Short text.");
    const doEmbed = vi.fn();
    const model = new MockEmbeddingModelV4({ doEmbed });
    const result = await indexArticle(testDb(), providerWithEmbedding(model), articleId, {
      userId: agent.id,
      limits: { perUser: 0, global: 100 },
    });
    expect(result).toMatchObject({ embedded: false, reason: "limit_reached" });
    expect(doEmbed).not.toHaveBeenCalled();
  });
});

describe("reembedArticles", () => {
  it("re-embeds only missing, failed or other-model chunks unless asked for all", async () => {
    const indexed = await newArticle("Indexed with the current model.");
    const other = await newArticle("Indexed with another model.");
    const missing = await newArticle("Never indexed.");
    await indexArticle(testDb(), mock, indexed.articleId);
    await indexArticle(testDb(), mock, other.articleId);
    await testDb()
      .update(articleChunks)
      .set({ embeddingModel: "old/model@768" })
      .where(eq(articleChunks.articleId, other.articleId));

    expect(await reembedArticles(testDb(), mock)).toEqual({ articles: 2, embedded: 2, failed: 0 });
    expect((await chunksOf(other.articleId))[0].embeddingModel).toBe(mock.embeddingModelName);
    expect(await chunksOf(missing.articleId)).toHaveLength(1);

    expect(await reembedArticles(testDb(), mock)).toEqual({ articles: 0, embedded: 0, failed: 0 });
    expect(await reembedArticles(testDb(), mock, { all: true })).toEqual({
      articles: 3,
      embedded: 3,
      failed: 0,
    });
  });
});
