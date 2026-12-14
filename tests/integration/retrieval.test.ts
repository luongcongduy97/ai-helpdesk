import { APICallError } from "ai";
import { MockEmbeddingModelV4 } from "ai/test";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { articleChunks, articles, EMBEDDING_DIMENSIONS } from "@/db/schema";
import { type AiProvider, createMockProvider } from "@/lib/ai/provider";
import { findRelevantChunks, toOrTsQuery } from "@/lib/articles/retrieval";
import { closeTestDb, resetDb, testDb } from "./helpers";

beforeEach(resetDb);
afterAll(closeTestDb);
vi.spyOn(console, "warn").mockImplementation(() => {});

const MODEL = "test/fixed@768";

/** A unit vector mixing the given axes, e.g. {0: 0.9, 1: 0.1}. */
function vec(weights: Record<number, number>): number[] {
  const v = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  for (const [axis, w] of Object.entries(weights)) v[Number(axis)] = w;
  const norm = Math.hypot(...v);
  return v.map((x) => x / norm);
}

function provider(queryVector: number[] | (() => never)): AiProvider {
  const model = new MockEmbeddingModelV4({
    doEmbed: async ({ values }) => {
      if (typeof queryVector === "function") queryVector();
      return { embeddings: values.map(() => queryVector as number[]), warnings: [] };
    },
  });
  return {
    ...createMockProvider(),
    name: "gemini",
    isSample: false,
    embeddingModel: model,
    embeddingModelName: MODEL,
    minSimilarity: 0.5,
  };
}

async function addArticle(
  title: string,
  content: string,
  embedding: number[] | null,
  model = MODEL,
) {
  const [article] = await testDb().insert(articles).values({ title, body: content }).returning();
  await testDb()
    .insert(articleChunks)
    .values({
      articleId: article.id,
      chunkIndex: 0,
      content,
      embedding,
      embeddingModel: embedding ? model : null,
    });
  return article;
}

async function seedFixedVectors() {
  await addArticle("Refunds", "We refund duplicate charges within 5 business days.", vec({ 0: 1 }));
  await addArticle("Passwords", "Reset your password from the sign-in page.", vec({ 1: 1 }));
  await addArticle("Exports", "Export a project to CSV from the More menu.", vec({ 2: 1 }));
  await addArticle("Invoices", "Download invoices from the billing page.", vec({ 0: 0.6, 3: 0.8 }));
  await addArticle("Plans", "Change your plan from the billing page.", vec({ 0: 0.7, 4: 0.7 }));
}

describe("findRelevantChunks", () => {
  it("returns the refund article first for a refund question", async () => {
    await seedFixedVectors();
    const result = await findRelevantChunks(
      testDb(),
      provider(vec({ 0: 0.95, 1: 0.05 })),
      "refund?",
    );
    expect(result.mode).toBe("vector");
    expect(result.chunks[0].title).toBe("Refunds");
    expect(result.chunks[0].score).toBeCloseTo(0.9986, 3);
  });

  it("returns at most 3 chunks, all above the threshold, best first", async () => {
    await seedFixedVectors();
    const result = await findRelevantChunks(testDb(), provider(vec({ 0: 1 })), "billing");
    expect(result.chunks.map((c) => c.title)).toEqual(["Refunds", "Plans", "Invoices"]);
    expect(result.chunks.every((c) => c.score >= 0.5)).toBe(true);
  });

  it("returns nothing when no article is similar enough", async () => {
    await seedFixedVectors();
    const result = await findRelevantChunks(testDb(), provider(vec({ 7: 1 })), "capital of France");
    expect(result).toEqual({ mode: "vector", chunks: [] });
  });

  it("ignores vectors made by another embedding model", async () => {
    await addArticle("Old refunds", "Old text", vec({ 0: 1 }), "old/model@768");
    await addArticle("Refunds", "We refund duplicate charges.", vec({ 0: 0.8, 5: 0.6 }));
    const result = await findRelevantChunks(testDb(), provider(vec({ 0: 1 })), "refund");
    expect(result.chunks.map((c) => c.title)).toEqual(["Refunds"]);
  });

  it("falls back to full-text search when the query cannot be embedded", async () => {
    await seedFixedVectors();
    const failing = provider(() => {
      throw new APICallError({
        message: "quota",
        url: "https://example.test",
        requestBodyValues: {},
        statusCode: 429,
        isRetryable: false,
      });
    });
    const result = await findRelevantChunks(testDb(), failing, "How do I reset my password?");
    expect(result.mode).toBe("fulltext");
    expect(result.fallbackReason).toBe("rate_limited");
    expect(result.chunks[0].title).toBe("Passwords");
  });

  it("uses full-text search when no chunk has a vector from the current model", async () => {
    await addArticle("Exports", "Export a project to CSV from the More menu.", null);
    const result = await findRelevantChunks(testDb(), provider(vec({ 0: 1 })), "csv export broken");
    expect(result).toMatchObject({ mode: "fulltext", fallbackReason: "no_vectors" });
    expect(result.chunks.map((c) => c.title)).toEqual(["Exports"]);
  });

  it("full-text search returns nothing for an unrelated question", async () => {
    await addArticle("Exports", "Export a project to CSV from the More menu.", null);
    const result = await findRelevantChunks(testDb(), provider(vec({ 0: 1 })), "jazz music");
    expect(result.chunks).toEqual([]);
  });

  it("is not broken by tsquery syntax in the question", async () => {
    await addArticle("Exports", "Export a project to CSV.", null);
    const result = await findRelevantChunks(
      testDb(),
      provider(vec({ 0: 1 })),
      "export & | ! ( ) :* '' \\ <-> csv",
    );
    expect(result.chunks.map((c) => c.title)).toEqual(["Exports"]);
  });
});

describe("toOrTsQuery", () => {
  it("keeps only words and joins them with OR", () => {
    expect(toOrTsQuery("Refund & charge!! refund")).toBe("refund | charge");
    expect(toOrTsQuery("!!! ")).toBeNull();
  });
});
