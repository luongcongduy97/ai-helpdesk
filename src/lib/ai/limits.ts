import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { aiUsage } from "@/db/schema";
import type { AiProvider } from "./provider";

export type AiLimits = { perUser: number; global: number };

const limitsSchema = z.object({
  AI_DAILY_LIMIT_PER_USER: z.coerce.number().int().min(0).catch(20).default(20),
  AI_DAILY_LIMIT_GLOBAL: z.coerce.number().int().min(0).catch(200).default(200),
});

export function readAiLimits(env: Record<string, string | undefined> = process.env): AiLimits {
  const parsed = limitsSchema.parse({
    AI_DAILY_LIMIT_PER_USER: env.AI_DAILY_LIMIT_PER_USER || undefined,
    AI_DAILY_LIMIT_GLOBAL: env.AI_DAILY_LIMIT_GLOBAL || undefined,
  });
  return { perUser: parsed.AI_DAILY_LIMIT_PER_USER, global: parsed.AI_DAILY_LIMIT_GLOBAL };
}

/** Limits reset at midnight UTC. */
export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export type LimitDecision = { allowed: true } | { allowed: false; reason: "user" | "global" };

/**
 * Count one AI call for `userId` today, unless a limit is already reached.
 * Reservations for the same day are serialised with a transaction-scoped
 * advisory lock, so concurrent requests cannot overshoot the global limit.
 */
export async function reserveAiCall(
  db: Db,
  userId: string,
  limits: AiLimits,
  now: Date = new Date(),
): Promise<LimitDecision> {
  const day = utcDay(now);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`ai_usage:${day}`}))`);

    const [{ total }] = await tx
      .select({ total: sql<number>`coalesce(sum(${aiUsage.count}), 0)::int` })
      .from(aiUsage)
      .where(eq(aiUsage.day, day));
    if (total >= limits.global) return { allowed: false, reason: "global" } as const;

    const [own] = await tx
      .select({ count: aiUsage.count })
      .from(aiUsage)
      .where(and(eq(aiUsage.userId, userId), eq(aiUsage.day, day)));
    if ((own?.count ?? 0) >= limits.perUser) return { allowed: false, reason: "user" } as const;

    await tx
      .insert(aiUsage)
      .values({ userId, day, count: 1 })
      .onConflictDoUpdate({
        target: [aiUsage.userId, aiUsage.day],
        set: { count: sql`${aiUsage.count} + 1` },
      });
    return { allowed: true } as const;
  });
}

export type GuardedResult<T> =
  { status: "ok"; value: T } | { status: "limited"; reason: "user" | "global" };

/**
 * Run an AI call only if the daily limits allow it. Sample (mock) providers cost
 * nothing and are not counted. When a limit is reached the model is never called.
 */
export async function withAiLimit<T>(
  options: { db: Db; provider: AiProvider; userId: string; limits?: AiLimits; now?: Date },
  call: (provider: AiProvider) => Promise<T>,
): Promise<GuardedResult<T>> {
  const { db, provider, userId } = options;
  if (!provider.isSample) {
    const decision = await reserveAiCall(db, userId, options.limits ?? readAiLimits(), options.now);
    if (!decision.allowed) return { status: "limited", reason: decision.reason };
  }
  return { status: "ok", value: await call(provider) };
}

export const LIMIT_MESSAGES: Record<"user" | "global", string> = {
  user: "You have reached today's limit of AI requests. A sample response is shown instead.",
  global: "The demo has reached today's AI limit. A sample response is shown instead.",
};
