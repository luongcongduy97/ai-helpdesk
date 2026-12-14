import "server-only";
import { getDb } from "@/db";
import { createAuth } from "./auth-config";

export const auth = createAuth(getDb());
