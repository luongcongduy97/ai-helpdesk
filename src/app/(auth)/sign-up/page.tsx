import type { Metadata } from "next";
import { Suspense } from "react";
import { signUpAction } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Create an account" };

export default function SignUpPage() {
  return (
    <section className="mx-auto flex w-full max-w-sm flex-col gap-6">
      <h1 className="text-2xl font-semibold">Create an account</h1>
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
        This is a demo. Do not enter real personal data: use a made-up name and email.
      </p>
      <Suspense>
        <AuthForm mode="sign-up" action={signUpAction} />
      </Suspense>
    </section>
  );
}
