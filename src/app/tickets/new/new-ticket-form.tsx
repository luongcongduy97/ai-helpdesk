"use client";

import Link from "next/link";
import { useActionState, useId, useRef } from "react";
import { useFocusFirstInvalid } from "@/components/use-focus-first-invalid";
import { TextAreaField } from "@/components/text-area-field";
import { MAX_INPUT_LENGTH, MAX_SUBJECT_LENGTH } from "@/db/schema";
import { createTicketAction, type NewTicketState } from "../actions";

export function NewTicketForm() {
  const [state, formAction, pending] = useActionState<NewTicketState, FormData>(
    createTicketAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstInvalid(formRef, state);
  const subjectErrors = state.fieldErrors?.subject;
  const subjectId = useId();
  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-1">
        <label htmlFor={subjectId} className="text-sm font-medium">
          Subject
        </label>
        <input
          id={subjectId}
          name="subject"
          maxLength={MAX_SUBJECT_LENGTH * 2}
          defaultValue={state.values?.subject}
          aria-invalid={subjectErrors ? true : undefined}
          aria-describedby={subjectErrors ? `${subjectId}-error` : undefined}
          className="input"
        />
        {subjectErrors && (
          <p id={`${subjectId}-error`} className="text-sm text-danger">
            {subjectErrors[0]}
          </p>
        )}
      </div>
      <TextAreaField
        label="Describe your problem"
        name="body"
        maxLength={MAX_INPUT_LENGTH}
        defaultValue={state.values?.body}
        errors={state.fieldErrors?.body}
        rows={8}
        hint="Include what you expected and what happened instead."
      />
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Sending…" : "Send request"}
        </button>
        <Link href="/tickets" className="btn-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
