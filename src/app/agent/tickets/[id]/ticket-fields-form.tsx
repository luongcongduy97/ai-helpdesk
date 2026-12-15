"use client";

import { useActionState, useId, useState } from "react";
import {
  CATEGORIES,
  PRIORITIES,
  STATUSES,
  type Category,
  type Priority,
  type Status,
} from "@/db/schema";
import { CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from "@/lib/tickets/labels";
import type { UpdateFieldsState } from "./actions";

export function TicketFieldsForm({
  action,
  status,
  category,
  priority,
}: {
  action: (state: UpdateFieldsState, formData: FormData) => Promise<UpdateFieldsState>;
  status: Status;
  category: Category | null;
  priority: Priority | null;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const saved = { status, category: category ?? "", priority: priority ?? "" };
  const [values, setValues] = useState(saved);
  const [lastSaved, setLastSaved] = useState(saved);
  // When the server sends new values (after a save or a reply), show them.
  if (
    saved.status !== lastSaved.status ||
    saved.category !== lastSaved.category ||
    saved.priority !== lastSaved.priority
  ) {
    setLastSaved(saved);
    setValues(saved);
  }
  const onChange = (event: React.ChangeEvent<HTMLSelectElement>) =>
    setValues((v) => ({ ...v, [event.target.name]: event.target.value }));
  return (
    <form
      action={formAction}
      className="flex flex-wrap items-end gap-3"
      aria-label="Ticket details"
    >
      <Select
        id="ticket-status"
        label="Status"
        name="status"
        value={values.status}
        onChange={onChange}
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABELS[s]}
          </option>
        ))}
      </Select>
      <Select
        id="ticket-category"
        label="Category"
        name="category"
        value={values.category}
        onChange={onChange}
      >
        <option value="">Unclassified</option>
        {CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {CATEGORY_LABELS[c]}
          </option>
        ))}
      </Select>
      <Select
        id="ticket-priority"
        label="Priority"
        name="priority"
        value={values.priority}
        onChange={onChange}
      >
        <option value="">Not set</option>
        {PRIORITIES.map((p) => (
          <option key={p} value={p}>
            {PRIORITY_LABELS[p]}
          </option>
        ))}
      </Select>
      <button type="submit" className="btn-secondary" disabled={pending}>
        {pending ? "Saving…" : "Save changes"}
      </button>
      <p role="status" className="w-full text-sm" aria-live="polite">
        {state.error ? (
          <span className="text-danger">{state.error}</span>
        ) : state.saved ? (
          <span className="text-green-800 dark:text-green-300">Saved.</span>
        ) : null}
      </p>
    </form>
  );
}

function Select({
  id,
  label,
  name,
  value,
  onChange,
  children,
}: {
  id: string;
  label: string;
  name: string;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLSelectElement>) => void;
  children: React.ReactNode;
}) {
  // Unique per instance: Next.js keeps earlier ticket pages in the DOM.
  const fieldId = `${useId()}${id}`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={fieldId} className="text-sm font-medium">
        {label}
      </label>
      <select id={fieldId} name={name} value={value} onChange={onChange} className="input">
        {children}
      </select>
    </div>
  );
}
