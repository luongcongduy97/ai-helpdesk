import "server-only";
import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";
import type { Role } from "@/db/schema";
import { auth } from "./auth";
import { signInPath } from "./paths";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isDemo: boolean;
};

/** The signed-in user, or null. Reads the session cookie on every request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const { user } = session;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === "agent" ? "agent" : "customer",
    isDemo: user.isDemo === true,
  };
});

/** Signed-out visitors are sent to the sign-in page, then back to `currentPath`. */
export async function requireUser(currentPath?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(signInPath(currentPath));
  return user;
}

/** Like requireUser, and users with another role get the 403 page. */
export async function requireRole(role: Role, currentPath?: string): Promise<CurrentUser> {
  const user = await requireUser(currentPath);
  if (user.role !== role) forbidden();
  return user;
}
