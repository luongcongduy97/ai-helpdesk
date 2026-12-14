import { createGoogle } from "@ai-sdk/google";
import type { EmbeddingModelV4, LanguageModelV4 } from "@ai-sdk/provider";
import { z } from "zod";
import { createMockEmbeddingModel, createMockLanguageModel } from "./mock-models";

import { EMBEDDING_DIMENSIONS } from "@/db/schema";

/**
 * Vectors are stored as vector(768). Gemini's default (3,072) is over pgvector's
 * 2,000-dimension limit for HNSW indexes, so the size is always set explicitly.
 */
export { EMBEDDING_DIMENSIONS };

export type AiProviderName = "mock" | "gemini";

/** Bag-of-words mock vectors: texts that share a few key words score about 0.15 to 0.4. */
export const MOCK_MIN_SIMILARITY = 0.15;
/** Starting value for Gemini embeddings; not yet tuned on real data (see pnpm eval). */
export const GEMINI_MIN_SIMILARITY = 0.55;
export type EmbeddingPurpose = "document" | "query";

export type AiProvider = {
  name: AiProviderName;
  /** True when answers are canned samples; the UI labels them "Sample response". */
  isSample: boolean;
  languageModel: LanguageModelV4;
  embeddingModel: EmbeddingModelV4;
  /** Stored with each AI draft. */
  modelName: string;
  /** Stored with each vector: vectors from different models cannot be compared. */
  embeddingModelName: string;
  embeddingProviderOptions(
    purpose: EmbeddingPurpose,
  ): Record<string, Record<string, string | number>>;
  /**
   * Cosine similarity a chunk needs to count as relevant. It depends on the
   * embedding model; RETRIEVAL_MIN_SIMILARITY overrides it.
   */
  minSimilarity: number;
  /** Shown to agents when the configured provider could not be used. */
  notice?: string;
};

const configSchema = z.object({
  AI_PROVIDER: z.enum(["mock", "gemini"]).catch("mock").default("mock"),
  GEMINI_MODEL: z.string().trim().optional(),
  GEMINI_EMBEDDING_MODEL: z.string().trim().optional(),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().trim().optional(),
  RETRIEVAL_MIN_SIMILARITY: z
    .preprocess((v) => (v === "" ? undefined : v), z.coerce.number().min(0).max(1).optional())
    .catch(undefined),
});

export type AiConfig = {
  provider: AiProviderName;
  geminiModel?: string;
  geminiEmbeddingModel?: string;
  apiKey?: string;
  minSimilarity?: number;
  /** Tests only: replace the network call to Google (e.g. to simulate a 429). */
  fetch?: typeof globalThis.fetch;
};

export function readAiConfig(env: Record<string, string | undefined> = process.env): AiConfig {
  const parsed = configSchema.parse(env);
  return {
    provider: parsed.AI_PROVIDER,
    geminiModel: parsed.GEMINI_MODEL || undefined,
    geminiEmbeddingModel: parsed.GEMINI_EMBEDDING_MODEL || undefined,
    apiKey: parsed.GOOGLE_GENERATIVE_AI_API_KEY || undefined,
    minSimilarity: parsed.RETRIEVAL_MIN_SIMILARITY,
  };
}

export function createMockProvider(notice?: string): AiProvider {
  const languageModel = createMockLanguageModel();
  const embeddingModel = createMockEmbeddingModel(EMBEDDING_DIMENSIONS);
  return {
    name: "mock",
    isSample: true,
    languageModel,
    embeddingModel,
    modelName: `mock/${languageModel.modelId}`,
    embeddingModelName: `mock/${embeddingModel.modelId}@${EMBEDDING_DIMENSIONS}`,
    embeddingProviderOptions: () => ({}),
    minSimilarity: MOCK_MIN_SIMILARITY,
    notice,
  };
}

/**
 * Pick the provider from configuration. `gemini` without a key or model names
 * falls back to `mock`, so the demo always works.
 */
export function createAiProvider(config: AiConfig): AiProvider {
  if (config.provider === "mock") return createMockProvider();

  const missing = [
    !config.apiKey && "GOOGLE_GENERATIVE_AI_API_KEY",
    !config.geminiModel && "GEMINI_MODEL",
    !config.geminiEmbeddingModel && "GEMINI_EMBEDDING_MODEL",
  ].filter(Boolean);
  if (missing.length > 0) {
    return createMockProvider(
      `AI_PROVIDER is "gemini" but ${missing.join(", ")} is not set, so sample responses are used.`,
    );
  }

  // Provider instances (never model id strings), so calls go straight to Google, not through a gateway.
  const google = createGoogle({ apiKey: config.apiKey, fetch: config.fetch });
  const languageModel = google.languageModel(config.geminiModel!);
  const embeddingModel = google.embedding(config.geminiEmbeddingModel!);
  return {
    name: "gemini",
    isSample: false,
    languageModel,
    embeddingModel,
    modelName: `gemini/${config.geminiModel}`,
    embeddingModelName: `gemini/${config.geminiEmbeddingModel}@${EMBEDDING_DIMENSIONS}`,
    minSimilarity: config.minSimilarity ?? GEMINI_MIN_SIMILARITY,
    embeddingProviderOptions: (purpose) => ({
      google: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
        taskType: purpose === "document" ? "RETRIEVAL_DOCUMENT" : "RETRIEVAL_QUERY",
      },
    }),
  };
}

let cached: AiProvider | undefined;

/** The provider for this server process, from environment variables. */
export function getAiProvider(): AiProvider {
  cached ??= createAiProvider(readAiConfig());
  return cached;
}
