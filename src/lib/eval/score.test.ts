import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type EvalItem, evalDatasetSchema, formatScore, scoreClassifications } from "./score";

const item = (
  id: string,
  expected: EvalItem["expected"],
  predicted: EvalItem["predicted"],
  latencyMs?: number,
): EvalItem => ({ id, expected, predicted, latencyMs });

describe("scoreClassifications", () => {
  const items: EvalItem[] = [
    item(
      "1",
      { category: "billing", priority: "high" },
      { category: "billing", priority: "high" },
      100,
    ),
    item(
      "2",
      { category: "billing", priority: "low" },
      { category: "account", priority: "low" },
      300,
    ),
    item("3", { category: "bug", priority: "medium" }, { category: "bug", priority: "high" }, 200),
    item("4", { category: "bug", priority: "low" }, null),
  ];
  const score = scoreClassifications(items);

  it("computes overall category and priority accuracy, counting failures as wrong", () => {
    expect(score.total).toBe(4);
    expect(score.failed).toBe(1);
    expect(score.categoryAccuracy).toBe(0.5);
    expect(score.priorityAccuracy).toBe(0.5);
  });

  it("computes accuracy per true category", () => {
    expect(score.perCategory.billing).toEqual({ total: 2, correct: 1, accuracy: 0.5 });
    expect(score.perCategory.bug).toEqual({ total: 2, correct: 1, accuracy: 0.5 });
    expect(score.perCategory.other).toEqual({ total: 0, correct: 0, accuracy: 0 });
  });

  it("builds a confusion matrix with failed calls", () => {
    expect(score.confusion.billing.account).toBe(1);
    expect(score.confusion.billing.billing).toBe(1);
    expect(score.confusion.bug.failed).toBe(1);
  });

  it("reports the median latency of answered calls", () => {
    expect(score.medianLatencyMs).toBe(200);
    expect(scoreClassifications([]).medianLatencyMs).toBeNull();
  });

  it("formats a readable report", () => {
    const report = formatScore(score);
    expect(report).toContain("Category accuracy: 50.0%");
    expect(report).toContain("billing");
  });
});

describe("eval dataset", () => {
  it("has about 50 valid tickets, 10 per category, with unique ids", () => {
    const data = evalDatasetSchema.parse(JSON.parse(readFileSync("eval/dataset.json", "utf8")));
    expect(data.tickets).toHaveLength(50);
    expect(new Set(data.tickets.map((t) => t.id)).size).toBe(50);
    const counts = Object.groupBy(data.tickets, (t) => t.category);
    for (const group of Object.values(counts)) expect(group).toHaveLength(10);
  });
});
