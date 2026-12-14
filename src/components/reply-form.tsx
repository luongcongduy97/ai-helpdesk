"use client";

import { useActionState, useRef } from "react";
import { useFocusFirstInvalid } from "@/components/use-focus-first-invalid";
import { TextAreaField } from "@/components/text-area-field";
import { MAX_INPUT_LENGTH } from "@/db/schema";

export type ReplyState = {
  fieldErrors?: { body?: string[] };
  error?: string;
  values?: { body: string };
  /** Increments after every successful send, to clear the form. */
  sent?: number;
};

export function ReplyForm({
  action,
  label,
  submitLabel,
  hint,
}: {
  action: (state: ReplyState, formData: FormData) => Promise<ReplyState>;
  label: string;
  submitLabel: string;
  hint?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstInvalid(formRef, state);
  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-3" noValidate>
      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      <TextAreaField
        key={state.sent ?? 0}
        label={label}
        name="body"
        maxLength={MAX_INPUT_LENGTH}
        defaultValue={state.values?.body}
        errors={state.fieldErrors?.body}
        rows={5}
        hint={hint}
      />
      {state.sent ? (
        <p role="status" className="text-sm text-green-800 dark:text-green-300">
          Sent.
        </p>
      ) : null}
      <div>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Sending…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
