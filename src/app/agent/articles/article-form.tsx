"use client";

import Link from "next/link";
import { useActionState, useId, useRef } from "react";
import { useFocusFirstInvalid } from "@/components/use-focus-first-invalid";
import { TextAreaField } from "@/components/text-area-field";
import { Notice } from "@/components/ui";
import { MAX_ARTICLE_LENGTH, MAX_SUBJECT_LENGTH } from "@/db/schema";
import type { ArticleFormState } from "./actions";

export function ArticleForm({
  action,
  initial,
  submitLabel,
}: {
  action: (prev: ArticleFormState, formData: FormData) => Promise<ArticleFormState>;
  initial?: { title: string; body: string };
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState<ArticleFormState, FormData>(action, {});
  const formRef = useRef<HTMLFormElement>(null);
  useFocusFirstInvalid(formRef, state);
  const values = state.values ?? initial;
  const titleErrors = state.fieldErrors?.title;
  const titleId = useId();
  return (
    <form
      ref={formRef}
      action={formAction}
      aria-label="Article"
      className="flex flex-col gap-5"
      noValidate
    >
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <div className="flex flex-col gap-1">
        <label htmlFor={titleId} className="text-sm font-medium">
          Title
        </label>
        <input
          id={titleId}
          name="title"
          maxLength={MAX_SUBJECT_LENGTH * 2}
          defaultValue={values?.title}
          aria-invalid={titleErrors ? true : undefined}
          aria-describedby={titleErrors ? `${titleId}-error` : undefined}
          className="input"
        />
        {titleErrors && (
          <p id={`${titleId}-error`} className="text-sm text-danger">
            {titleErrors[0]}
          </p>
        )}
      </div>
      <TextAreaField
        key={values?.body}
        label="Article text"
        name="body"
        maxLength={MAX_ARTICLE_LENGTH}
        defaultValue={values?.body}
        errors={state.fieldErrors?.body}
        rows={14}
        hint="Use fake information only. Separate sections with a blank line."
      />
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </button>
        <Link href="/agent/articles" className="btn-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
