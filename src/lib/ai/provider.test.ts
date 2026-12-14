import { embed, embedMany, generateText, Output, streamText } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { block } from "./prompt-blocks";
import { createAiProvider, EMBEDDING_DIMENSIONS, readAiConfig } from "./provider";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("provider selection", () => {
  it("defaults to mock", () => {
    expect(createAiProvider(readAiConfig({})).name).toBe("mock");
    expect(createAiProvider(readAiConfig({ AI_PROVIDER: "something-else" })).name).toBe("mock");
  });

  it("selects gemini when the key and model names are set", () => {
    const provider = createAiProvider(
      readAiConfig({
        AI_PROVIDER: "gemini",
        GOOGLE_GENERATIVE_AI_API_KEY: "test-key-not-real",
        GEMINI_MODEL: "gemini-test-lite",
        GEMINI_EMBEDDING_MODEL: "gemini-test-embedding",
      }),
    );
    expect(provider.name).toBe("gemini");
    expect(provider.isSample).toBe(false);
    expect(provider.languageModel.provider).toContain("google");
    expect(provider.languageModel.modelId).toBe("gemini-test-lite");
    expect(provider.embeddingModelName).toBe("gemini/gemini-test-embedding@768");
    expect(provider.embeddingProviderOptions("document")).toEqual({
      google: { outputDimensionality: 768, taskType: "RETRIEVAL_DOCUMENT" },
    });
  });

  it("falls back to mock with a notice when gemini has no key", () => {
    const provider = createAiProvider(
      readAiConfig({ AI_PROVIDER: "gemini", GEMINI_MODEL: "m", GEMINI_EMBEDDING_MODEL: "e" }),
    );
    expect(provider.name).toBe("mock");
    expect(provider.isSample).toBe(true);
    expect(provider.notice).toContain("GOOGLE_GENERATIVE_AI_API_KEY");
    // The notice names the variable but never contains a value.
    expect(provider.notice).not.toContain("=");
  });
});

describe("mock provider", () => {
  const provider = createAiProvider({ provider: "mock" });

  it("is labelled as a sample", () => {
    expect(provider.isSample).toBe(true);
    expect(provider.modelName).toBe("mock/mock-helpdesk-v1");
  });

  it("makes no network calls", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await generateText({ model: provider.languageModel, prompt: "hello" });
    const stream = streamText({ model: provider.languageModel, prompt: "hello" });
    await stream.text;
    await embedMany({ model: provider.embeddingModel, values: ["a", "b"] });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns structured classification output that matches a schema", async () => {
    const { output } = await generateText({
      model: provider.languageModel,
      output: Output.object({
        schema: z.object({ category: z.string(), priority: z.string(), summary: z.string() }),
      }),
      prompt: block("ticket", "I was charged twice for my plan, please refund me urgently."),
    });
    expect(output).toMatchObject({ category: "billing", priority: "high" });
  });

  it("produces normalised 768-dimension embeddings that are deterministic", async () => {
    const a = await embed({ model: provider.embeddingModel, value: "refund for double charge" });
    const b = await embed({ model: provider.embeddingModel, value: "refund for double charge" });
    expect(a.embedding).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(a.embedding).toEqual(b.embedding);
    expect(Math.hypot(...a.embedding)).toBeCloseTo(1, 6);
  });

  it("streams a draft that cites the given sources", async () => {
    const result = streamText({
      model: provider.languageModel,
      prompt: [
        block("ticket", "How do I get a refund?"),
        block("source", "Refunds are issued within 5 business days.", {
          id: "S1",
          title: "Refunds",
        }),
      ].join("\n"),
    });
    const text = await result.text;
    expect(text).toContain('"Refunds" covers this [S1]');
  });
});
