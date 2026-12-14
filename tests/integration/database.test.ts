import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { testDatabaseUrl } from "./db";

const sql = postgres(testDatabaseUrl(), { max: 1 });

afterAll(async () => {
  await sql.end();
});

describe("database", () => {
  it("connects", async () => {
    const [row] = await sql<{ ok: number }[]>`select 1 as ok`;
    expect(row.ok).toBe(1);
  });

  it("has the pgvector extension installed", async () => {
    const rows = await sql<{ extname: string }[]>`
      select extname from pg_extension where extname = 'vector'
    `;
    expect(rows).toHaveLength(1);
  });

  it("computes cosine distance between vectors", async () => {
    const [row] = await sql<{ distance: number }[]>`
      select ('[1,0,0]'::vector(3) <=> '[0,1,0]'::vector(3))::float8 as distance
    `;
    expect(row.distance).toBeCloseTo(1, 5);
  });
});
