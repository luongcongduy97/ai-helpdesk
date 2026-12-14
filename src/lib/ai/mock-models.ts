import type {
  EmbeddingModelV4,
  LanguageModelV4,
  LanguageModelV4CallOptions,
  LanguageModelV4StreamPart,
} from "@ai-sdk/provider";
import { mockClassify, mockDraft, mockEmbedding } from "./mock-brain";
import { readBlocks } from "./prompt-blocks";

export const MOCK_LANGUAGE_MODEL_ID = "mock-helpdesk-v1";
export const MOCK_EMBEDDING_MODEL_ID = "mock-embedding-v1";

function promptText(options: LanguageModelV4CallOptions): string {
  const parts: string[] = [];
  for (const message of options.prompt) {
    if (typeof message.content === "string") {
      parts.push(message.content);
      continue;
    }
    for (const part of message.content) {
      if (part.type === "text") parts.push(part.text);
    }
  }
  return parts.join("\n");
}

/** What the mock "model" answers, decided from the prompt blocks and the requested format. */
export function mockRespond(options: LanguageModelV4CallOptions): string {
  const text = promptText(options);
  const ticket = readBlocks(text, "ticket")
    .map((b) => b.content)
    .join("\n");
  if (options.responseFormat?.type === "json") {
    return JSON.stringify(mockClassify(ticket));
  }
  const sources = readBlocks(text, "source").map((b) => ({
    id: b.attributes.id ?? "?",
    title: b.attributes.title ?? "Help article",
    content: b.content,
  }));
  return mockDraft(ticket, sources);
}

const usage = (inputLength: number, outputLength: number) => ({
  inputTokens: {
    total: inputLength,
    noCache: inputLength,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: outputLength, text: outputLength, reasoning: undefined },
});

/** A language model that runs entirely in-process. Used when AI_PROVIDER=mock. */
export function createMockLanguageModel(): LanguageModelV4 {
  return {
    specificationVersion: "v4",
    provider: "mock",
    modelId: MOCK_LANGUAGE_MODEL_ID,
    supportedUrls: {},
    async doGenerate(options) {
      const text = mockRespond(options);
      return {
        content: [{ type: "text", text }],
        finishReason: { unified: "stop", raw: undefined },
        usage: usage(0, text.length),
        warnings: [],
      };
    },
    async doStream(options) {
      const text = mockRespond(options);
      const words = text.split(/(?<=\s)/);
      const chunks: LanguageModelV4StreamPart[] = [
        { type: "stream-start", warnings: [] },
        { type: "text-start", id: "mock-text" },
        ...words.map((delta): LanguageModelV4StreamPart => ({
          type: "text-delta",
          id: "mock-text",
          delta,
        })),
        { type: "text-end", id: "mock-text" },
        {
          type: "finish",
          finishReason: { unified: "stop", raw: undefined },
          usage: usage(0, text.length),
        },
      ];
      return {
        stream: new ReadableStream<LanguageModelV4StreamPart>({
          start(controller) {
            for (const chunk of chunks) controller.enqueue(chunk);
            controller.close();
          },
        }),
      };
    },
  };
}

/** Deterministic fake embeddings of the given size. */
export function createMockEmbeddingModel(dimensions: number): EmbeddingModelV4 {
  return {
    specificationVersion: "v4",
    provider: "mock",
    modelId: MOCK_EMBEDDING_MODEL_ID,
    maxEmbeddingsPerCall: 100,
    supportsParallelCalls: true,
    async doEmbed({ values }) {
      return { embeddings: values.map((value) => mockEmbedding(value, dimensions)), warnings: [] };
    },
  };
}
