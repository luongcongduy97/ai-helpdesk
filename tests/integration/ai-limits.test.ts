import { generateText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { aiUsage } from "@/db/schema";
import { reserveAiCall, withAiLimit } from "@/lib/ai/limits";
import { type AiProvider, createMockProvider } from "@/lib/ai/provider";
import { closeTestDb, createUser, resetDb, testDb } from "./helpers";

beforeEach(resetDb);
afterAll(closeTestDb);

const now = new Date("2026-12-14T12:00:00Z");

/** A provider that behaves like a real (counted) one, with a spy model. */
function countedProvider() {
  const doGenerate = vi.fn(async () => ({
    content: [{ type: "text" as const, text: "hi" }],
    finishReason: { unified: "stop" as const, raw: undefined },
    usage: {
      inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
      outputTokens: { total: 1, text: 1, reasoning: undefined },
    },
    warnings: [],
  }));
  const provider: AiProvider = {
    ...createMockProvider(),
    name: "gemini",
    isSample: false,
    languageModel: new MockLanguageModelV4({ doGenerate }),
  };
  return { provider, doGenerate };
}

const callModel = (provider: AiProvider) =>
  generateText({ model: provider.languageModel, prompt: "hello" });

describe("daily AI limits", () => {
  it("does not call the model once the per-user limit is reached", async () => {
    const user = await createUser();
    const { provider, doGenerate } = countedProvider();
    const limits = { perUser: 2, global: 100 };

    const results = [];
    for (let i = 0; i < 3; i++) {
      results.push(
        await withAiLimit({ db: testDb(), provider, userId: user.id, limits, now }, callModel),
      );
    }
    expect(results.map((r) => r.status)).toEqual(["ok", "ok", "limited"]);
    expect(results[2]).toEqual({ status: "limited", reason: "user" });
    expect(doGenerate).toHaveBeenCalledTimes(2);
  });

  it("does not call the model once the global limit is reached", async () => {
    const a = await createUser();
    const b = await createUser();
    const { provider, doGenerate } = countedProvider();
    const limits = { perUser: 10, global: 2 };

    await withAiLimit({ db: testDb(), provider, userId: a.id, limits, now }, callModel);
    await withAiLimit({ db: testDb(), provider, userId: a.id, limits, now }, callModel);
    const third = await withAiLimit(
      { db: testDb(), provider, userId: b.id, limits, now },
      callModel,
    );

    expect(third).toEqual({ status: "limited", reason: "global" });
    expect(doGenerate).toHaveBeenCalledTimes(2);
  });

  it("counts in the database per user and day, and resets the next day", async () => {
    const user = await createUser();
    const limits = { perUser: 1, global: 100 };
    expect(await reserveAiCall(testDb(), user.id, limits, now)).toEqual({ allowed: true });
    expect(await reserveAiCall(testDb(), user.id, limits, now)).toEqual({
      allowed: false,
      reason: "user",
    });
    const tomorrow = new Date("2026-12-15T00:00:01Z");
    expect(await reserveAiCall(testDb(), user.id, limits, tomorrow)).toEqual({ allowed: true });

    const rows = await testDb().select().from(aiUsage);
    expect(rows.map((r) => [r.day, r.count]).sort()).toEqual([
      ["2026-12-14", 1],
      ["2026-12-15", 1],
    ]);
  });

  it("never exceeds the global limit under concurrent requests", async () => {
    const users = await Promise.all(Array.from({ length: 8 }, () => createUser()));
    const limits = { perUser: 10, global: 5 };
    const decisions = await Promise.all(
      users.map((u) => reserveAiCall(testDb(), u.id, limits, now)),
    );
    expect(decisions.filter((d) => d.allowed)).toHaveLength(5);
  });

  it("does not count sample (mock) calls", async () => {
    const user = await createUser();
    const result = await withAiLimit(
      {
        db: testDb(),
        provider: createMockProvider(),
        userId: user.id,
        limits: { perUser: 0, global: 0 },
        now,
      },
      async () => "sample",
    );
    expect(result).toEqual({ status: "ok", value: "sample" });
    expect(await testDb().select().from(aiUsage)).toHaveLength(0);
  });
});
