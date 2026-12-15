"use client";

import { useId, useState } from "react";

/** Labelled textarea with a live character counter and server error message. */
export function TextAreaField({
  label,
  name,
  maxLength,
  defaultValue = "",
  errors,
  rows = 6,
  hint,
}: {
  label: string;
  name: string;
  maxLength: number;
  defaultValue?: string;
  errors?: string[];
  rows?: number;
  hint?: string;
}) {
  const [length, setLength] = useState(defaultValue.length);
  const over = length > maxLength;
  // Unique per instance: Next.js keeps earlier pages (with fields of the same name) in the DOM.
  const fieldId = `${useId()}${name}`;
  const counterId = `${fieldId}-counter`;
  const errorId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;
  const describedBy = [hint ? hintId : null, counterId, errors ? errorId : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={fieldId} className="text-sm font-medium">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      <textarea
        id={fieldId}
        name={name}
        rows={rows}
        defaultValue={defaultValue}
        onChange={(event) => setLength(event.target.value.length)}
        aria-invalid={errors || over ? true : undefined}
        aria-describedby={describedBy}
        className="input"
      />
      <p id={counterId} className={`text-xs ${over ? "text-danger" : "text-muted"}`}>
        {length.toLocaleString("en-US")} / {maxLength.toLocaleString("en-US")} characters
      </p>
      {errors && (
        <p id={errorId} className="text-sm text-danger">
          {errors[0]}
        </p>
      )}
    </div>
  );
}
