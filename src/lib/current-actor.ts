import "server-only";
import type { Role } from "@/db/schema";
import type { Actor } from "./actor";
import { requireRole, requireUser } from "./session";

/** The signed-in user as an Actor for the data layer (redirects when signed out). */
export async function currentActor(path?: string): Promise<Actor> {
  const user = await requireUser(path);
  return { id: user.id, role: user.role };
}

export async function currentActorWithRole(role: Role, path?: string): Promise<Actor> {
  const user = await requireRole(role, path);
  return { id: user.id, role: user.role };
}
