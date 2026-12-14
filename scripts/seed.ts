import { createDb } from "../src/db/client";
import { loadEnv, requireEnv } from "../src/db/env";
import { seed } from "../src/db/seed";
import { reembedArticles } from "../src/lib/articles/indexing";
import { createAiProvider, readAiConfig } from "../src/lib/ai/provider";
import { createAuth } from "../src/lib/auth-config";

loadEnv();

async function main() {
  const db = createDb(requireEnv("DATABASE_URL"));
  try {
    const result = await seed(db, createAuth(db), requireEnv("DEMO_PASSWORD"));
    console.log(
      `Seed complete: ${result.usersCreated} users, ${result.ticketsCreated} tickets and ${result.articlesCreated} articles created.`,
    );
    // Index articles that have no chunks yet (or were embedded by another model).
    const provider = createAiProvider(readAiConfig());
    if (provider.notice) console.warn(provider.notice);
    const indexed = await reembedArticles(db, provider);
    console.log(
      `Indexed ${indexed.articles} articles with ${provider.embeddingModelName}: ${indexed.embedded} embedded, ${indexed.failed} full-text only.`,
    );
  } finally {
    await db.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error("Seed failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
