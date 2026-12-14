import { loadEnv, requireEnv } from "../src/db/env";
import { runMigrations } from "../src/db/migrate";

loadEnv();

runMigrations(requireEnv("DATABASE_URL"))
  .then(() => {
    console.log("Migrations applied.");
  })
  .catch((error: unknown) => {
    console.error("Migration failed:", error instanceof Error ? error.message : error);
    process.exit(1);
  });
