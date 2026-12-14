/**
 * Split an article into chunks for retrieval. Paragraphs (separated by a blank
 * line) are kept together where possible; a chunk is at most `maxChars` long.
 * A paragraph that is longer than that is split at sentence boundaries, and a
 * sentence that is still too long is cut hard.
 */
export const DEFAULT_CHUNK_SIZE = 500;

export function chunkText(text: string, maxChars: number = DEFAULT_CHUNK_SIZE): string[] {
  const paragraphs = text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const pieces = paragraphs.flatMap((p) => (p.length <= maxChars ? [p] : splitLong(p, maxChars)));

  const chunks: string[] = [];
  let current = "";
  for (const piece of pieces) {
    const joined = current ? `${current}\n\n${piece}` : piece;
    if (joined.length <= maxChars) {
      current = joined;
    } else {
      if (current) chunks.push(current);
      current = piece;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function splitLong(paragraph: string, maxChars: number): string[] {
  const sentences = paragraph.split(/(?<=[.!?])\s+/);
  const parts: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    for (const piece of hardSplit(sentence, maxChars)) {
      const joined = current ? `${current} ${piece}` : piece;
      if (joined.length <= maxChars) {
        current = joined;
      } else {
        if (current) parts.push(current);
        current = piece;
      }
    }
  }
  if (current) parts.push(current);
  return parts;
}

function hardSplit(text: string, maxChars: number): string[] {
  const parts: string[] = [];
  for (let i = 0; i < text.length; i += maxChars) parts.push(text.slice(i, i + maxChars));
  return parts;
}

/** The text that is embedded for a chunk: the title gives the chunk its context. */
export function embeddingInput(title: string, chunk: string): string {
  return `${title}\n\n${chunk}`;
}
