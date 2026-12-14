import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { createDb, type Db } from "@/db/client";
import { users, type Role } from "@/db/schema";
import { testDatabaseUrl } from "./db";

let db: Db | undefined;

/** Shared Drizzle client for the integration test database. */
export function testDb(): Db {
  db ??= createDb(testDatabaseUrl());
  return db;
}

export async function closeTestDb(): Promise<void> {
  if (db) {
    await db.$client.end();
    db = undefined;
  }
}

/** Empty every application table. Only ever runs against TEST_DATABASE_URL. */
export async function resetDb(): Promise<void> {
  const tables = await testDb().execute<{ tablename: string }>(sql`
    select tablename from pg_tables
    where schemaname = 'public'
  `);
  const names = tables.map((t) => `"${t.tablename}"`).join(", ");
  if (names) {
    await testDb().execute(sql.raw(`truncate table ${names} restart identity cascade`));
  }
}

export async function createUser(
  overrides: Partial<{ role: Role; name: string; email: string; isDemo: boolean }> = {},
) {
  const id = randomUUID();
  const [user] = await testDb()
    .insert(users)
    .values({
      id,
      name: overrides.name ?? `Test ${id.slice(0, 8)}`,
      email: overrides.email ?? `${id}@example.test`,
      role: overrides.role ?? "customer",
      isDemo: overrides.isDemo ?? false,
    })
    .returning();
  return user;
}

/** PostgreSQL error code of a failed query (Drizzle wraps the driver error in `cause`). */
export function pgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  while (current && typeof current === "object") {
    if (
      "code" in current &&
      typeof current.code === "string" &&
      /^[0-9A-Z]{5}$/.test(current.code)
    ) {
      return current.code;
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return undefined;
}

export async function expectPgError(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise;
  } catch (error) {
    const actual = pgErrorCode(error);
    if (actual !== code) {
      throw new Error(`Expected PostgreSQL error ${code}, got ${actual ?? String(error)}`);
    }
    return;
  }
  throw new Error(`Expected PostgreSQL error ${code}, but the query succeeded`);
}
