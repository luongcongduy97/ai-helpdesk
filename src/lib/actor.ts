import type { Role } from "@/db/schema";
import { AuthorizationError } from "./errors";

/** The user on whose behalf a data-layer function runs. Always comes from the server session. */
export type Actor = { id: string; role: Role };

export function assertRole(actor: Actor, role: Role): void {
  if (actor.role !== role) {
    throw new AuthorizationError();
  }
}
