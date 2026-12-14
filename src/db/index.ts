import { createDb, type Db } from "./client";

const globalForDb = globalThis as unknown as { __helpdeskDb?: Db };

/** Application database client, created once per server process. */
export function getDb(): Db {
  if (!globalForDb.__helpdeskDb) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is not set. See .env.example.");
    }
    globalForDb.__helpdeskDb = createDb(url);
  }
  return globalForDb.__helpdeskDb;
}
