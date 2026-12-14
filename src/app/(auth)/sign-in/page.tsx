import type { Metadata } from "next";
import { Suspense } from "react";
import { signInAction } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <section className="mx-auto flex w-full max-w-sm flex-col gap-6">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <Suspense>
        <AuthForm mode="sign-in" action={signInAction} />
      </Suspense>
    </section>
  );
}
