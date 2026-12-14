"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DEMO_AGENT_EMAIL, DEMO_CUSTOMER_EMAIL } from "@/db/seed-data";
import { auth } from "@/lib/auth";
import { homePathForRole } from "@/lib/paths";

export type DemoSignInState = { error?: string };

const roleSchema = z.enum(["customer", "agent"]);

/** One-click sign-in to a shared demo account. */
export async function demoSignInAction(
  _prev: DemoSignInState,
  formData: FormData,
): Promise<DemoSignInState> {
  const role = roleSchema.safeParse(formData.get("role"));
  if (!role.success) return { error: "Unknown demo account." };

  const password = process.env.DEMO_PASSWORD;
  if (!password) {
    return { error: "Demo sign-in is not configured on this server." };
  }

  try {
    await auth.api.signInEmail({
      body: {
        email: role.data === "agent" ? DEMO_AGENT_EMAIL : DEMO_CUSTOMER_EMAIL,
        password,
      },
      headers: await headers(),
    });
  } catch (error) {
    if (isAPIError(error)) {
      return { error: "The demo accounts are not set up yet. Run the seed command." };
    }
    throw error;
  }

  redirect(homePathForRole(role.data));
}
