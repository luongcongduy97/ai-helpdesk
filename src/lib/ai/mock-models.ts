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

type MockOutput =
  | { type: "text"; text: string }
  | { type: "tool-call"; toolCallId: string; toolName: string; input: string };

/**
 * With a searchArticles tool and no tool result yet, the mock first searches
 * the help articles for the ticket subject (so the demo shows the AI steps),
 * then writes its answer.
 */
export function mockOutput(options: LanguageModelV4CallOptions): MockOutput {
  const hasSearchTool = options.tools?.some((t) => t.name === "searchArticles");
  const usedTools = options.prompt.some((m) => m.role === "tool");
  if (hasSearchTool && !usedTools) {
    const ticket = readBlocks(promptText(options), "ticket")[0]?.content ?? "";
    const subject = /^Subject: (.*)$/m.exec(ticket)?.[1]?.trim() || "help";
    return {
      type: "tool-call",
      toolCallId: "mock-call-1",
      toolName: "searchArticles",
      input: JSON.stringify({ query: subject.slice(0, 200) }),
    };
  }
  return { type: "text", text: mockRespond(options) };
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
      const output = mockOutput(options);
      return {
        content: [output],
        finishReason: { unified: output.type === "text" ? "stop" : "tool-calls", raw: undefined },
        usage: usage(0, output.type === "text" ? output.text.length : 0),
        warnings: [],
      };
    },
    async doStream(options) {
      const output = mockOutput(options);
      if (output.type === "tool-call") {
        const chunks: LanguageModelV4StreamPart[] = [
          { type: "stream-start", warnings: [] },
          output,
          {
            type: "finish",
            finishReason: { unified: "tool-calls", raw: undefined },
            usage: usage(0, 0),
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
      }
      const text = output.text;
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
