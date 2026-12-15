"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useId, useRef } from "react";
import { useFocusFirstInvalid } from "@/components/use-focus-first-invalid";
import type { AuthFormState } from "./actions";

type Mode = "sign-in" | "sign-up";

export function AuthForm({
  mode,
  action,
}: {
  mode: Mode;
  action: (state: AuthFormState, formData: FormData) => Promise<AuthFormState>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstInvalid(formRef, state);
  const next = useSearchParams().get("next") ?? "";
  const isSignUp = mode === "sign-up";
  const suffix = next ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-100"
        >
          {state.error}
        </p>
      )}
      {isSignUp && (
        <Field
          label="Name"
          name="name"
          autoComplete="name"
          defaultValue={state.values?.name}
          errors={state.fieldErrors?.name}
        />
      )}
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete={isSignUp ? "new-password" : "current-password"}
        errors={state.fieldErrors?.password}
        hint={isSignUp ? "At least 8 characters." : undefined}
      />
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Please wait…" : isSignUp ? "Create account" : "Sign in"}
      </button>
      <p className="text-sm text-muted">
        {isSignUp ? (
          <>
            Already have an account? <Link href={`/sign-in${suffix}`}>Sign in</Link>
          </>
        ) : (
          <>
            No account yet? <Link href={`/sign-up${suffix}`}>Create one</Link>
          </>
        )}
      </p>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  autoComplete,
  defaultValue,
  errors,
  hint,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  defaultValue?: string;
  errors?: string[];
  hint?: string;
}) {
  // Unique per instance: Next.js keeps earlier pages (with fields of the same name) in the DOM.
  const fieldId = `${useId()}${name}`;
  const errorId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={fieldId} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={fieldId}
        name={name}
        type={type}
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        required
        aria-invalid={errors ? true : undefined}
        aria-describedby={
          [errors ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined
        }
        className="input"
      />
      {hint && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {errors && (
        <p id={errorId} className="text-sm text-danger">
          {errors[0]}
        </p>
      )}
    </div>
  );
}
