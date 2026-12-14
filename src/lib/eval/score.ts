import { z } from "zod";
import { CATEGORIES, type Category, PRIORITIES, type Priority } from "@/db/schema";

export const evalDatasetSchema = z.object({
  description: z.string(),
  tickets: z
    .array(
      z.object({
        id: z.string().min(1),
        subject: z.string().min(1).max(200),
        body: z.string().min(1).max(2000),
        category: z.enum(CATEGORIES),
        priority: z.enum(PRIORITIES),
      }),
    )
    .min(1),
});

export type EvalTicket = z.infer<typeof evalDatasetSchema>["tickets"][number];

/** One ticket's result: the prediction, or the reason the call failed. */
export type EvalItem = {
  id: string;
  expected: { category: Category; priority: Priority };
  predicted: { category: Category; priority: Priority } | null;
  error?: string;
  latencyMs?: number;
};

export type CategoryScore = { total: number; correct: number; accuracy: number };

export type EvalScore = {
  total: number;
  /** Calls that returned no usable answer (errors count as wrong). */
  failed: number;
  categoryAccuracy: number;
  priorityAccuracy: number;
  /** Share of tickets whose true category was predicted correctly (recall per category). */
  perCategory: Record<Category, CategoryScore>;
  /** confusion[expected][predicted]; "failed" when there was no prediction. */
  confusion: Record<Category, Record<Category | "failed", number>>;
  medianLatencyMs: number | null;
};

const ratio = (a: number, b: number) => (b === 0 ? 0 : a / b);

export function scoreClassifications(items: EvalItem[]): EvalScore {
  const perCategory = Object.fromEntries(
    CATEGORIES.map((c) => [c, { total: 0, correct: 0, accuracy: 0 }]),
  ) as Record<Category, CategoryScore>;
  const confusion = Object.fromEntries(
    CATEGORIES.map((c) => [c, Object.fromEntries([...CATEGORIES, "failed"].map((p) => [p, 0]))]),
  ) as EvalScore["confusion"];

  let categoryCorrect = 0;
  let priorityCorrect = 0;
  let failed = 0;
  for (const item of items) {
    const score = perCategory[item.expected.category];
    score.total++;
    if (!item.predicted) {
      failed++;
      confusion[item.expected.category].failed++;
      continue;
    }
    confusion[item.expected.category][item.predicted.category]++;
    if (item.predicted.category === item.expected.category) {
      categoryCorrect++;
      score.correct++;
    }
    if (item.predicted.priority === item.expected.priority) priorityCorrect++;
  }
  for (const score of Object.values(perCategory))
    score.accuracy = ratio(score.correct, score.total);

  const latencies = items
    .map((i) => i.latencyMs)
    .filter((l): l is number => typeof l === "number")
    .sort((a, b) => a - b);
  const mid = Math.floor(latencies.length / 2);
  const medianLatencyMs =
    latencies.length === 0
      ? null
      : latencies.length % 2
        ? latencies[mid]
        : Math.round((latencies[mid - 1] + latencies[mid]) / 2);

  return {
    total: items.length,
    failed,
    categoryAccuracy: ratio(categoryCorrect, items.length),
    priorityAccuracy: ratio(priorityCorrect, items.length),
    perCategory,
    confusion,
    medianLatencyMs,
  };
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

/** A plain-text report for the terminal. */
export function formatScore(score: EvalScore): string {
  const lines = [
    `Tickets: ${score.total} (failed calls: ${score.failed})`,
    `Category accuracy: ${pct(score.categoryAccuracy)}`,
    `Priority accuracy: ${pct(score.priorityAccuracy)}`,
    `Median latency: ${score.medianLatencyMs === null ? "n/a" : `${score.medianLatencyMs} ms`}`,
    "",
    "Per category (correct / total):",
    ...CATEGORIES.map((c) => {
      const s = score.perCategory[c];
      return `  ${c.padEnd(16)} ${String(s.correct).padStart(3)} / ${String(s.total).padEnd(3)} ${pct(s.accuracy)}`;
    }),
  ];
  return lines.join("\n");
}
