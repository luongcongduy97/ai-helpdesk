import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { users } from "@/db/schema";
import { createAuth, DEMO_BLOCKED_MESSAGE } from "@/lib/auth-config";
import { closeTestDb, resetDb, testDb } from "./helpers";

const auth = createAuth(testDb());
const password = "correct-horse-battery";

beforeEach(resetDb);
afterAll(closeTestDb);

async function signUp(email: string, extra: Record<string, unknown> = {}) {
  return auth.api.signUpEmail({ body: { name: "Test User", email, password, ...extra } as never });
}

/** Sign in and return request headers that carry the session cookie. */
async function sessionHeaders(email: string): Promise<Headers> {
  const { headers } = await auth.api.signInEmail({
    body: { email, password },
    returnHeaders: true,
  });
  const cookie = headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  return new Headers({ cookie });
}

describe("auth", () => {
  it("creates new accounts as customers", async () => {
    const { user } = await signUp("new@example.test");
    expect(user.role).toBe("customer");
    expect(user.isDemo).toBe(false);
  });

  it("ignores a role sent in the sign-up request", async () => {
    // Better Auth drops fields marked input: false (it may also reject the request; both are safe).
    const result = await signUp("sneaky@example.test", { role: "agent", isDemo: true }).catch(
      () => null,
    );
    if (result) {
      expect(result.user.role).toBe("customer");
      expect(result.user.isDemo).toBe(false);
    }
    const rows = await testDb().select().from(users).where(eq(users.email, "sneaky@example.test"));
    expect(rows.every((u) => u.role === "customer" && !u.isDemo)).toBe(true);
  });

  it("returns the role in the session", async () => {
    await signUp("agent@example.test");
    await testDb()
      .update(users)
      .set({ role: "agent" })
      .where(eq(users.email, "agent@example.test"));
    const session = await auth.api.getSession({
      headers: await sessionHeaders("agent@example.test"),
    });
    expect(session?.user.role).toBe("agent");
  });

  it("rejects a wrong password", async () => {
    await signUp("user@example.test");
    await expect(
      auth.api.signInEmail({ body: { email: "user@example.test", password: "wrong-password" } }),
    ).rejects.toThrow();
  });

  it("lets a normal account change its password", async () => {
    await signUp("normal@example.test");
    const headers = await sessionHeaders("normal@example.test");
    await expect(
      auth.api.changePassword({
        body: { currentPassword: password, newPassword: "another-password-1" },
        headers,
      }),
    ).resolves.toBeDefined();
  });

  it("stops demo accounts from changing their password or email", async () => {
    await signUp("demo@example.test");
    await testDb().update(users).set({ isDemo: true }).where(eq(users.email, "demo@example.test"));
    const headers = await sessionHeaders("demo@example.test");

    await expect(
      auth.api.changePassword({
        body: { currentPassword: password, newPassword: "another-password-1" },
        headers,
      }),
    ).rejects.toThrow(DEMO_BLOCKED_MESSAGE);

    await expect(auth.api.updateUser({ body: { name: "Renamed" }, headers })).rejects.toThrow(
      DEMO_BLOCKED_MESSAGE,
    );

    // The old password still works.
    await expect(sessionHeaders("demo@example.test")).resolves.toBeInstanceOf(Headers);
  });
});
