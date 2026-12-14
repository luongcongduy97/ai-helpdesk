import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";

/** Better Auth endpoints that demo accounts may not use. */
export const DEMO_BLOCKED_PATHS = new Set([
  "/change-password",
  "/change-email",
  "/set-password",
  "/update-user",
  "/delete-user",
]);

export const DEMO_BLOCKED_MESSAGE = "Demo accounts cannot change their email or password.";

function resolveBaseURL(): string {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return "http://localhost:3000";
}

/** Build a Better Auth instance on top of the given database (the app's, or a test database). */
export function createAuth(db: Db) {
  return betterAuth({
    appName: "AI Helpdesk",
    baseURL: resolveBaseURL(),
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "pg", schema, usePlural: true }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    user: {
      additionalFields: {
        // input: false — sign-up and update requests can never set these.
        role: {
          type: ["customer", "agent"],
          required: false,
          defaultValue: "customer",
          input: false,
        },
        isDemo: {
          type: "boolean",
          required: false,
          defaultValue: false,
          input: false,
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!DEMO_BLOCKED_PATHS.has(ctx.path)) return;
        const session = await getSessionFromCtx(ctx);
        if (session?.user.isDemo) {
          throw new APIError("FORBIDDEN", { message: DEMO_BLOCKED_MESSAGE });
        }
      }),
    },
    // nextCookies must be the last plugin: it sets cookies from Server Actions.
    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
