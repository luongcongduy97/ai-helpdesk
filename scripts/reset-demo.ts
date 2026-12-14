import { createDb } from "../src/db/client";
import { loadEnv, requireEnv } from "../src/db/env";
import { resetDemoData } from "../src/db/reset-demo";
import { reembedArticles } from "../src/lib/articles/indexing";
import { createAiProvider, readAiConfig } from "../src/lib/ai/provider";
import { createAuth } from "../src/lib/auth-config";

loadEnv();

/**
 * pnpm db:reset-demo --confirm
 * Deletes everything visitors created in the database at DATABASE_URL and
 * restores the seed data. Used by the daily GitHub Actions job.
 */
async function main() {
  if (!process.argv.includes("--confirm")) {
    console.error(
      "This deletes all tickets, non-demo accounts and changed articles in DATABASE_URL.\nRun `pnpm db:reset-demo --confirm` to continue.",
    );
    process.exit(1);
  }
  const db = createDb(requireEnv("DATABASE_URL"));
  try {
    const result = await resetDemoData(db, createAuth(db), requireEnv("DEMO_PASSWORD"));
    console.log(
      `Deleted ${result.ticketsDeleted} tickets, ${result.usersDeleted} accounts and ${result.articlesDeleted} changed articles. ` +
        `Seed: ${result.ticketsCreated} tickets and ${result.articlesCreated} articles created.`,
    );
    const provider = createAiProvider(readAiConfig());
    if (provider.notice) console.warn(provider.notice);
    const indexed = await reembedArticles(db, provider, { missingOnly: true });
    console.log(
      `Indexed ${indexed.articles} restored articles with ${provider.embeddingModelName}: ${indexed.embedded} embedded, ${indexed.failed} full-text only.`,
    );
  } finally {
    await db.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error("Reset failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
