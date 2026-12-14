"use client";

import { useState } from "react";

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
  const counterId = `${name}-counter`;
  const errorId = `${name}-error`;
  const hintId = `${name}-hint`;
  const describedBy = [hint ? hintId : null, counterId, errors ? errorId : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={name} className="text-sm font-medium">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      <textarea
        id={name}
        name={name}
        rows={rows}
        defaultValue={defaultValue}
        onChange={(event) => setLength(event.target.value.length)}
        aria-invalid={errors || over ? true : undefined}
        aria-describedby={describedBy}
        className="input"
      />
      <p id={counterId} className={`text-xs ${over ? "text-red-700" : "text-muted"}`}>
        {length.toLocaleString("en-US")} / {maxLength.toLocaleString("en-US")} characters
      </p>
      {errors && (
        <p id={errorId} className="text-sm text-red-700">
          {errors[0]}
        </p>
      )}
    </div>
  );
}
