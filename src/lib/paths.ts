import type { Role } from "@/db/schema";

/** Where a user lands after signing in. */
export function homePathForRole(role: Role): string {
  return role === "agent" ? "/agent" : "/tickets";
}

/**
 * Accept only same-site relative paths as a post-sign-in target, so the `next`
 * query parameter cannot send users to another website.
 */
export function safeNextPath(next: unknown): string | null {
  if (typeof next !== "string") return null;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  if (next.startsWith("/api/")) return null;
  return next;
}

export function signInPath(next?: string): string {
  const safe = safeNextPath(next);
  return safe ? `/sign-in?next=${encodeURIComponent(safe)}` : "/sign-in";
}
