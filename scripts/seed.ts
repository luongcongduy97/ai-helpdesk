import { createDb } from "../src/db/client";
import { loadEnv, requireEnv } from "../src/db/env";
import { seed } from "../src/db/seed";
import { createAuth } from "../src/lib/auth-config";

loadEnv();

async function main() {
  const db = createDb(requireEnv("DATABASE_URL"));
  try {
    const result = await seed(db, createAuth(db), requireEnv("DEMO_PASSWORD"));
    console.log(
      `Seed complete: ${result.usersCreated} users, ${result.ticketsCreated} tickets and ${result.articlesCreated} articles created.`,
    );
  } finally {
    await db.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error("Seed failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
