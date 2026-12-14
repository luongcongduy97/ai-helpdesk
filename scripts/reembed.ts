import { createDb } from "../src/db/client";
import { loadEnv, requireEnv } from "../src/db/env";
import { embeddingModelsInUse, reembedArticles } from "../src/lib/articles/indexing";
import { createAiProvider, readAiConfig } from "../src/lib/ai/provider";

loadEnv();

/**
 * Re-embed help articles with the configured embedding model.
 *   pnpm db:reembed         only articles with missing or outdated vectors
 *   pnpm db:reembed --all   every article
 */
async function main() {
  const all = process.argv.includes("--all");
  const db = createDb(requireEnv("DATABASE_URL"));
  try {
    const provider = createAiProvider(readAiConfig());
    if (provider.notice) console.warn(provider.notice);
    console.log(`Embedding model: ${provider.embeddingModelName}`);
    const result = await reembedArticles(db, provider, { all });
    console.log(
      `Re-embedded ${result.articles} articles: ${result.embedded} embedded, ${result.failed} full-text only.`,
    );
    console.log("Chunks per model:", await embeddingModelsInUse(db));
    if (result.failed > 0) process.exitCode = 1;
  } finally {
    await db.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error("Re-embed failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
