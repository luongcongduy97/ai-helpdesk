"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { Notice } from "@/components/ui";
import type { DraftSource, DraftStep } from "@/db/schema";
import type { DraftEvent } from "@/lib/drafts/generate";

export type DraftView = {
  id: string;
  body: string;
  sources: DraftSource[];
  steps: DraftStep[];
  isSample: boolean;
  noSource: boolean;
};

type Live = {
  body: string;
  sources: DraftSource[];
  steps: DraftStep[];
  isSample: boolean;
  notice?: string;
  error?: string;
  incomplete?: boolean;
};

const EMPTY: Live = { body: "", sources: [], steps: [], isSample: false };

async function* readEvents(response: Response): AsyncGenerator<DraftEvent> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as DraftEvent;
  }
}

export function SourceList({ sources }: { sources: DraftSource[] }) {
  if (sources.length === 0) return null;
  return (
    <div className="text-sm">
      <p className="font-medium">Sources</p>
      <ul className="mt-1 flex flex-col gap-1" aria-label="Sources">
        {sources.map((s) => (
          <li key={s.ref}>
            <span className="font-mono text-muted">[{s.ref}]</span>{" "}
            <Link href={`/agent/articles/${s.articleId}`}>{s.title}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The tool calls the AI made, so the agent can see how the draft was built. */
export function StepList({ steps }: { steps: DraftStep[] }) {
  if (steps.length === 0) return null;
  return (
    <details className="text-sm" open>
      <summary className="cursor-pointer font-medium">AI steps ({steps.length})</summary>
      <ol className="mt-1 list-decimal pl-5 text-muted" aria-label="AI steps">
        {steps.map((step, i) => (
          <li key={i}>{step.summary}</li>
        ))}
      </ol>
    </details>
  );
}

export function DraftLabels({ isSample, noSource }: { isSample: boolean; noSource: boolean }) {
  return (
    <>
      {isSample && (
        <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          Sample response
        </span>
      )}
      {noSource && (
        <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100">
          No matching help article
        </span>
      )}
    </>
  );
}

/**
 * Generates an AI draft with a streamed response, then reloads the page so the
 * stored draft (with Approve / Edit / Reject in `children`) is shown.
 */
export function DraftPanel({
  ticketId,
  draft,
  children,
}: {
  ticketId: string;
  draft: DraftView | null;
  children?: ReactNode;
}) {
  const router = useRouter();
  const [live, setLive] = useState<Live | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  // The id of the draft just written; the live view stays until the page shows it.
  const [doneId, setDoneId] = useState<string | null>(null);

  async function generate() {
    setStreaming(true);
    setLive(EMPTY);
    setDoneId(null);
    try {
      const response = await fetch(`/api/agent/tickets/${ticketId}/draft`, { method: "POST" });
      if (!response.ok || !response.body) {
        const error =
          response.status === 404
            ? "This ticket no longer exists."
            : "The draft could not be created.";
        setLive({ ...EMPTY, error });
        return;
      }
      for await (const event of readEvents(response)) {
        setLive((current) => {
          const state = current ?? EMPTY;
          switch (event.type) {
            case "meta":
              return {
                ...state,
                sources: event.sources,
                isSample: event.isSample,
                notice: event.notice,
              };
            case "text":
              return { ...state, body: state.body + event.delta };
            case "step":
              return { ...state, steps: [...state.steps, event.step], sources: event.sources };
            case "reset":
              return { ...state, body: "" };
            case "fallback":
              return { ...state, body: "", isSample: true, notice: event.notice };
            case "done":
              return { ...state, incomplete: event.incomplete };
            case "error":
              return { ...state, error: event.message };
          }
        });
        if (event.type === "done") {
          setDoneId(event.draftId);
          startRefresh(() => router.refresh());
        }
      }
    } catch {
      setLive((s) => ({
        ...(s ?? EMPTY),
        error: "The connection was lost.",
      }));
    } finally {
      setStreaming(false);
    }
  }

  // Once the page shows the stored draft, drop the live copy (state adjusted during render).
  if (doneId && draft?.id === doneId) {
    setDoneId(null);
    setLive(null);
  }
  const showLive = live && (streaming || live.error || doneId);
  return (
    <section
      aria-label="AI draft"
      className="flex flex-col gap-3 rounded-lg border border-[var(--border)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">AI draft reply</h2>
        <button
          type="button"
          className="btn-secondary"
          onClick={generate}
          disabled={streaming || refreshing}
        >
          {streaming ? "Writing…" : draft ? "Generate a new draft" : "Generate AI draft"}
        </button>
      </div>
      <p className="text-xs text-muted">
        Drafts use only the help articles listed as sources. The customer sees nothing until you
        approve or edit and send a draft.
      </p>

      {showLive ? (
        <div className="flex flex-col gap-3">
          {live.notice && <Notice tone="warning">{live.notice}</Notice>}
          {live.error && <Notice tone="error">{live.error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <DraftLabels
              isSample={live.isSample}
              noSource={!streaming && live.sources.length === 0 && !live.error}
            />
          </div>
          <div
            className="min-h-16 whitespace-pre-wrap rounded bg-surface p-3 text-sm"
            aria-live="polite"
            aria-busy={streaming}
            data-testid="draft-live"
          >
            {live.body || (streaming ? "Looking for relevant help articles…" : "")}
          </div>
          {live.incomplete && (
            <Notice tone="warning">The AI stopped early. Check the draft carefully.</Notice>
          )}
          <StepList steps={live.steps} />
          <SourceList sources={live.sources} />
        </div>
      ) : draft ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <DraftLabels isSample={draft.isSample} noSource={draft.noSource} />
          </div>
          <div
            className="whitespace-pre-wrap rounded bg-surface p-3 text-sm"
            data-testid="draft-body"
          >
            {draft.body}
          </div>
          <StepList steps={draft.steps} />
          <SourceList sources={draft.sources} />
          {children}
        </div>
      ) : (
        <p className="text-sm text-muted">No draft yet.</p>
      )}
    </section>
  );
}
