"use client";

import { useActionState, useState } from "react";
import { TextAreaField } from "@/components/text-area-field";
import { Notice } from "@/components/ui";
import { MAX_INPUT_LENGTH } from "@/db/schema";
import type { DraftDecisionState } from "./actions";

type Action = (prev: DraftDecisionState, formData: FormData) => Promise<DraftDecisionState>;

/** Approve, Edit and send, or Reject a pending draft. */
export function DraftActions({
  body,
  approve,
  reject,
}: {
  body: string;
  approve: Action;
  reject: Action;
}) {
  const [editing, setEditing] = useState(false);
  const [approveState, approveAction, approving] = useActionState(approve, {});
  const [rejectState, rejectAction, rejecting] = useActionState(reject, {});
  const busy = approving || rejecting;
  const error = approveState.error ?? rejectState.error;

  return (
    <div className="flex flex-col gap-3">
      {error && <Notice tone="error">{error}</Notice>}
      {editing || approveState.fieldErrors ? (
        <form action={approveAction} aria-label="Edit draft" className="flex flex-col gap-3">
          <TextAreaField
            label="Edit the reply"
            name="body"
            maxLength={MAX_INPUT_LENGTH}
            defaultValue={approveState.values?.body ?? body}
            errors={approveState.fieldErrors?.body}
            rows={8}
            hint="The customer sees exactly this text."
          />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-primary" disabled={busy}>
              {approving ? "Sending…" : "Send edited reply"}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setEditing(false)}>
              Cancel editing
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <form action={approveAction}>
            <button type="submit" className="btn-primary" disabled={busy}>
              {approving ? "Sending…" : "Approve and send"}
            </button>
          </form>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setEditing(true)}
            disabled={busy}
          >
            Edit
          </button>
          <form action={rejectAction}>
            <button type="submit" className="btn-secondary" disabled={busy}>
              {rejecting ? "Rejecting…" : "Reject"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
