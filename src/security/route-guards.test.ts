// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Inventory of every page, route handler and server action, with the check it
 * must perform. A new route or action makes this test fail until it is added
 * here with a guard (or deliberately listed as public). Behaviour is tested in
 * e2e/permissions.spec.ts and the service-level integration tests.
 */
const PUBLIC = "public";

const PAGES: Record<string, string> = {
  "src/app/page.tsx": PUBLIC,
  "src/app/(auth)/sign-in/page.tsx": PUBLIC,
  "src/app/(auth)/sign-up/page.tsx": PUBLIC,
  "src/app/tickets/page.tsx": 'currentActorWithRole("customer"',
  "src/app/tickets/new/page.tsx": 'requireRole("customer"',
  "src/app/tickets/[id]/page.tsx": 'currentActorWithRole("customer"',
  "src/app/agent/page.tsx": 'currentActorWithRole("agent"',
  "src/app/agent/tickets/[id]/page.tsx": 'currentActorWithRole("agent"',
  "src/app/agent/articles/page.tsx": 'currentActorWithRole("agent"',
  "src/app/agent/articles/new/page.tsx": 'currentActorWithRole("agent"',
  "src/app/agent/articles/[id]/page.tsx": 'currentActorWithRole("agent"',
};

const ROUTES: Record<string, string> = {
  // Better Auth's own endpoints; it checks its sessions itself.
  "src/app/api/auth/[...all]/route.ts": PUBLIC,
  "src/app/api/agent/tickets/[id]/draft/route.ts": 'role !== "agent"',
};

/** file → exported action → required check. */
const ACTIONS: Record<string, Record<string, string>> = {
  "src/app/(auth)/actions.ts": {
    signInAction: PUBLIC,
    signUpAction: PUBLIC,
    signOutAction: PUBLIC,
  },
  "src/app/_demo/actions.ts": { demoSignInAction: PUBLIC },
  "src/app/tickets/actions.ts": { createTicketAction: 'currentActorWithRole("customer"' },
  "src/app/tickets/reply-action.ts": { customerReplyAction: 'currentActorWithRole("customer"' },
  "src/app/agent/articles/actions.ts": {
    createArticleAction: 'currentActorWithRole("agent"',
    updateArticleAction: 'currentActorWithRole("agent"',
    deleteArticleAction: 'currentActorWithRole("agent"',
  },
  "src/app/agent/tickets/[id]/actions.ts": {
    agentReplyAction: 'currentActorWithRole("agent"',
    updateTicketFieldsAction: 'currentActorWithRole("agent"',
    approveDraftAction: 'currentActorWithRole("agent"',
    rejectDraftAction: 'currentActorWithRole("agent"',
  },
};

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [relative(process.cwd(), path)];
  });
}

const appFiles = walk("src/app");
const read = (path: string) => readFileSync(path, "utf8");

/** Split a module into its exported async functions: name → body text. */
function exportedFunctions(source: string): Record<string, string> {
  const parts = source.split(/^export async function /m).slice(1);
  return Object.fromEntries(parts.map((part) => [part.slice(0, part.indexOf("(")), part]));
}

describe("every page, route and server action has a permission check", () => {
  it("lists every page", () => {
    expect(appFiles.filter((f) => f.endsWith("page.tsx")).sort()).toEqual(
      Object.keys(PAGES).sort(),
    );
  });

  it("lists every route handler", () => {
    expect(appFiles.filter((f) => f.endsWith("route.ts")).sort()).toEqual(
      Object.keys(ROUTES).sort(),
    );
  });

  it("lists every server action file", () => {
    const files = appFiles.filter((f) => /\.tsx?$/.test(f) && /^"use server";/m.test(read(f)));
    expect(files.sort()).toEqual(Object.keys(ACTIONS).sort());
  });

  it.each(Object.entries({ ...PAGES, ...ROUTES }))("%s checks %s", (file, guard) => {
    if (guard !== PUBLIC) expect(read(file)).toContain(guard);
  });

  it.each(Object.entries(ACTIONS))(
    "%s: every exported action checks the session",
    (file, expected) => {
      const found = exportedFunctions(read(file));
      expect(Object.keys(found).sort()).toEqual(Object.keys(expected).sort());
      for (const [name, guard] of Object.entries(expected)) {
        if (guard !== PUBLIC) expect(found[name], name).toContain(guard);
      }
    },
  );
});
