/**
 * Customer text is wrapped in clearly delimited blocks so the model (and the
 * mock model) can tell instructions from data. Any tag-like text inside the
 * customer's content is neutralised so it cannot close the block early.
 */
export function block(
  tag: string,
  content: string,
  attributes: Record<string, string> = {},
): string {
  const attrs = Object.entries(attributes)
    .map(([key, value]) => ` ${key}="${escapeAttribute(value)}"`)
    .join("");
  return `<${tag}${attrs}>\n${neutralise(content)}\n</${tag}>`;
}

/** Replace angle brackets so user text can never open or close a prompt block. */
export function neutralise(text: string): string {
  return text.replace(/</g, "‹").replace(/>/g, "›");
}

function escapeAttribute(value: string): string {
  return neutralise(value).replace(/"/g, "'").replace(/\s+/g, " ").trim();
}

/** Read the content of every <tag ...>…</tag> block, with its attributes. */
export function readBlocks(
  text: string,
  tag: string,
): { content: string; attributes: Record<string, string> }[] {
  const pattern = new RegExp(`<${tag}((?:\\s+[a-z_]+="[^"]*")*)>\\n([\\s\\S]*?)\\n</${tag}>`, "g");
  const results: { content: string; attributes: Record<string, string> }[] = [];
  for (const match of text.matchAll(pattern)) {
    const attributes: Record<string, string> = {};
    for (const attr of match[1].matchAll(/([a-z_]+)="([^"]*)"/g)) {
      attributes[attr[1]] = attr[2];
    }
    results.push({ content: match[2], attributes });
  }
  return results;
}
