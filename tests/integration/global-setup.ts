import { runMigrations } from "@/db/migrate";
import { testDatabaseUrl } from "./db";

export default async function setup(): Promise<void> {
  await runMigrations(testDatabaseUrl());
}
