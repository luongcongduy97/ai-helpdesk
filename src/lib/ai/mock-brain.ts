import type { Category, Priority } from "@/db/schema";

/**
 * Deterministic stand-ins for the AI used when AI_PROVIDER=mock (tests, CI,
 * and demos without a key). Everything here is plain code: no network calls.
 */

const CATEGORY_KEYWORDS: [Category, string[]][] = [
  [
    "billing",
    [
      "charge",
      "charged",
      "refund",
      "invoice",
      "payment",
      "price",
      "bill",
      "billing",
      "plan",
      "subscription",
      "card",
    ],
  ],
  [
    "account",
    [
      "login",
      "log in",
      "sign in",
      "password",
      "account",
      "email",
      "invite",
      "teammate",
      "workspace",
      "locked",
    ],
  ],
  [
    "bug",
    [
      "error",
      "crash",
      "broken",
      "bug",
      "does nothing",
      "doesn't work",
      "not working",
      "fails",
      "failing",
      "slow",
    ],
  ],
  [
    "feature_request",
    [
      "feature",
      "would love",
      "suggest",
      "could you add",
      "please add",
      "dark mode",
      "wish",
      "request",
    ],
  ],
];

const HIGH_PRIORITY = [
  "urgent",
  "asap",
  "charged twice",
  "can't log in",
  "cannot log in",
  "down",
  "data loss",
  "locked out",
  "immediately",
];
const LOW_PRIORITY = ["would love", "suggest", "question", "how do i", "wondering", "feature"];

export type MockClassification = { category: Category; priority: Priority; summary: string };

export function mockClassify(text: string): MockClassification {
  const lower = text.toLowerCase();
  let best: { category: Category; score: number } = { category: "other", score: 0 };
  for (const [category, words] of CATEGORY_KEYWORDS) {
    const score = words.filter((w) => lower.includes(w)).length;
    if (score > best.score) best = { category, score };
  }
  const priority: Priority = HIGH_PRIORITY.some((w) => lower.includes(w))
    ? "high"
    : LOW_PRIORITY.some((w) => lower.includes(w))
      ? "low"
      : "medium";
  return { category: best.category, priority, summary: summarise(text) };
}

function summarise(text: string): string {
  // The ticket block starts with "Subject: ..." on its own line; summarise the body.
  const body = text.replace(/^\s*Subject:[^\n]*\n/, "");
  const clean = (body.trim() ? body : text).replace(/\s+/g, " ").trim();
  const firstSentence = clean.split(/(?<=[.!?])\s/)[0] ?? clean;
  const summary = firstSentence.length > 160 ? `${firstSentence.slice(0, 157)}…` : firstSentence;
  return `Customer writes: ${summary}`;
}

export type MockSource = { id: string; title: string; content: string };

/** A clearly-sample reply that only uses the given sources. */
export function mockDraft(ticketText: string, sources: MockSource[]): string {
  if (sources.length === 0) {
    return [
      "Hello,",
      "",
      "Thank you for contacting us. I could not find a help article that answers this question, so a member of the support team will look into it and reply here.",
      "",
      "Best regards,",
      "Support team",
    ].join("\n");
  }
  const [main, ...others] = sources;
  // Several chunks of one article are cited once, under the first reference.
  const rest = others.filter(
    (s, i) => s.title !== main.title && others.findIndex((o) => o.title === s.title) === i,
  );
  const firstSentences = main.content
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s/)
    .slice(0, 2)
    .join(" ");
  const lines = [
    "Hello,",
    "",
    `Thank you for contacting us. Our help article "${main.title}" covers this [${main.id}]: ${firstSentences}`,
  ];
  if (rest.length > 0) {
    lines.push(
      "",
      `You may also find these useful: ${rest.map((s) => `"${s.title}" [${s.id}]`).join(", ")}.`,
    );
  }
  lines.push(
    "",
    "If this does not solve the problem, reply here and we will help further.",
    "",
    "Best regards,",
    "Support team",
  );
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Fake embeddings: a hashed bag of words. Texts that share words get similar
// vectors, so retrieval behaves sensibly in demos and tests.
// ---------------------------------------------------------------------------

const STOP_WORDS = new Set(
  "a an and are as at be but by can do for from has have how i if in is it its me my no not of on or our so that the their them then there they this to was we what when where which who why will with you your".split(
    " ",
  ),
);

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word))
    .map(stem);
}

function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function mockEmbedding(text: string, dimensions: number): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  for (const token of tokenize(text)) {
    const hash = fnv1a(token);
    vector[hash % dimensions] += hash & 0x80000000 ? -1 : 1;
  }
  const norm = Math.hypot(...vector);
  if (norm === 0) {
    // Empty text: a fixed unit vector, so the result is still a valid embedding.
    vector[0] = 1;
    return vector;
  }
  return vector.map((v) => v / norm);
}
