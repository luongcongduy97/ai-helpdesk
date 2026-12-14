import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadEnv } from "../src/db/env";
import { aiFailureReason } from "../src/lib/ai/errors";
import { createAiProvider, createMockProvider, readAiConfig } from "../src/lib/ai/provider";
import {
  type EvalItem,
  evalDatasetSchema,
  formatScore,
  scoreClassifications,
} from "../src/lib/eval/score";
import { runClassification } from "../src/lib/tickets/classify";

loadEnv();

/**
 * Measure ticket classification on eval/dataset.json.
 *   pnpm eval                 real model from AI_PROVIDER=gemini (needs a key)
 *   pnpm eval --mock          the sample model, to check the pipeline (numbers are meaningless)
 *   pnpm eval --limit 10      only the first 10 tickets
 *   pnpm eval --delay 8000    milliseconds between requests (default EVAL_DELAY_MS or 6000)
 * Not run in CI. Results are saved in eval/results/.
 */
function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const useMock = process.argv.includes("--mock");
  const provider = useMock ? createMockProvider() : createAiProvider(readAiConfig());
  if (provider.isSample && !useMock) {
    console.error(
      provider.notice ??
        "pnpm eval needs AI_PROVIDER=gemini, GOOGLE_GENERATIVE_AI_API_KEY and the model names in .env.local.",
    );
    console.error("Run `pnpm eval --mock` to check the pipeline without a key.");
    process.exit(1);
  }

  const data = evalDatasetSchema.parse(JSON.parse(readFileSync("eval/dataset.json", "utf8")));
  const limit = Number(arg("--limit") ?? data.tickets.length);
  const delayMs = useMock ? 0 : Number(arg("--delay") ?? process.env.EVAL_DELAY_MS ?? 6000);
  const tickets = data.tickets.slice(0, limit);
  console.log(`Model: ${provider.modelName}. Tickets: ${tickets.length}. Delay: ${delayMs} ms.`);

  const items: EvalItem[] = [];
  for (const [index, ticket] of tickets.entries()) {
    if (index > 0 && delayMs > 0) await sleep(delayMs);
    const expected = { category: ticket.category, priority: ticket.priority };
    let result: EvalItem = { id: ticket.id, expected, predicted: null };
    for (let attempt = 0; attempt < 2; attempt++) {
      const started = performance.now();
      try {
        const output = await runClassification(provider, ticket);
        result = {
          id: ticket.id,
          expected,
          predicted: { category: output.category, priority: output.priority },
          latencyMs: Math.round(performance.now() - started),
        };
        break;
      } catch (error) {
        const reason = aiFailureReason(error);
        result = { id: ticket.id, expected, predicted: null, error: reason };
        if (reason !== "rate_limited" || attempt > 0) break;
        console.warn(`  ${ticket.id}: rate limited, waiting 60 s and trying once more.`);
        await sleep(60_000);
      }
    }
    items.push(result);
    const mark = result.predicted?.category === ticket.category ? "ok " : "MISS";
    console.log(
      `  ${mark} ${ticket.id} expected ${ticket.category}/${ticket.priority}, got ${
        result.predicted
          ? `${result.predicted.category}/${result.predicted.priority}`
          : result.error
      }`,
    );
  }

  const score = scoreClassifications(items);
  console.log(`\n${formatScore(score)}`);

  const date = new Date().toISOString().slice(0, 10);
  const slug = provider.modelName.replace(/[^a-z0-9.-]+/gi, "-");
  mkdirSync("eval/results", { recursive: true });
  const path = `eval/results/${date}-${slug}.json`;
  writeFileSync(
    path,
    `${JSON.stringify(
      { date, model: provider.modelName, isSample: provider.isSample, delayMs, score, items },
      null,
      2,
    )}\n`,
  );
  console.log(`\nSaved ${path}`);
}

main().catch((error: unknown) => {
  console.error("Eval failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
