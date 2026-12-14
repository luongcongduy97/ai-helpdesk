import { describe, expect, it } from "vitest";
import { chunkText, embeddingInput } from "./chunking";

describe("chunkText", () => {
  it("keeps a short article in one chunk", () => {
    expect(chunkText("First paragraph.\n\nSecond paragraph.")).toEqual([
      "First paragraph.\n\nSecond paragraph.",
    ]);
  });

  it("groups paragraphs up to the size limit", () => {
    const a = "a".repeat(40);
    const b = "b".repeat(40);
    const c = "c".repeat(40);
    expect(chunkText(`${a}\n\n${b}\n\n${c}`, 90)).toEqual([`${a}\n\n${b}`, c]);
  });

  it("splits a long paragraph at sentence boundaries", () => {
    const sentence = "This sentence has some words in it.";
    const paragraph = Array.from({ length: 6 }, () => sentence).join(" ");
    const chunks = chunkText(paragraph, 80);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(80);
      expect(chunk.endsWith(".")).toBe(true);
    }
  });

  it("never returns a chunk over the limit, even for one very long word", () => {
    const chunks = chunkText("x".repeat(250), 100);
    expect(chunks.map((c) => c.length)).toEqual([100, 100, 50]);
  });

  it("ignores empty paragraphs and Windows line endings", () => {
    expect(chunkText("One.\r\n\r\n\r\n   \r\n\r\nTwo.")).toEqual(["One.\n\nTwo."]);
    expect(chunkText("   ")).toEqual([]);
  });

  it("keeps all the text", () => {
    const text = "Alpha beta. Gamma delta.\n\nEpsilon zeta eta. Theta.";
    const words = (s: string) => s.split(/\s+/).filter(Boolean);
    expect(words(chunkText(text, 20).join(" "))).toEqual(words(text));
  });
});

describe("embeddingInput", () => {
  it("prefixes the article title", () => {
    expect(embeddingInput("Refunds", "Text")).toBe("Refunds\n\nText");
  });
});
