"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { homePathForRole, safeNextPath } from "@/lib/paths";

export type AuthFormState = {
  error?: string;
  fieldErrors?: Partial<Record<"name" | "email" | "password", string[]>>;
  values?: { name?: string; email?: string };
};

const email = z.email("Enter a valid email address.").trim().toLowerCase().max(254);

const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password.").max(128),
});

const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100, "Use at most 100 characters."),
  email,
  password: z.string().min(8, "Use at least 8 characters.").max(128, "Use at most 128 characters."),
});

export async function signInAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  const values = { email: String(formData.get("email") ?? "") };
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  let role: string | undefined;
  try {
    const result = await auth.api.signInEmail({ body: parsed.data, headers: await headers() });
    role = result.user.role ?? undefined;
  } catch (error) {
    if (isAPIError(error)) return { error: "Invalid email or password.", values };
    throw error;
  }

  redirect(
    safeNextPath(formData.get("next")) ?? homePathForRole(role === "agent" ? "agent" : "customer"),
  );
}

export async function signUpAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = signUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  const values = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
  };
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  try {
    // Role is never taken from the form: Better Auth ignores it (input: false), new users are customers.
    await auth.api.signUpEmail({ body: parsed.data, headers: await headers() });
  } catch (error) {
    if (isAPIError(error)) {
      return { error: "Could not create the account. The email may already be in use.", values };
    }
    throw error;
  }

  redirect(safeNextPath(formData.get("next")) ?? homePathForRole("customer"));
}

export async function signOutAction(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
  redirect("/");
}
