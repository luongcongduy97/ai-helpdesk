"use client";

import { useFormStatus } from "react-dom";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-secondary text-danger" disabled={pending}>
      {pending ? "Deleting…" : "Delete article"}
    </button>
  );
}

/** Asks for confirmation before deleting, because a deleted article cannot be restored. */
export function DeleteArticleButton({ action }: { action: () => Promise<void> }) {
  return (
    <form
      action={action}
      aria-label="Delete article"
      className="border-t border-[var(--border)] pt-6"
      onSubmit={(event) => {
        if (!window.confirm("Delete this article? This cannot be undone.")) event.preventDefault();
      }}
    >
      <Submit />
    </form>
  );
}
