import { loadEnv } from "@/db/env";

loadEnv();

/** URL of the integration test database. Never the development database. */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error("TEST_DATABASE_URL is not set. See .env.example.");
  }
  return url;
}
