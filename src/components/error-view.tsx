"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Shared fallback UI for error.tsx boundaries. Never shows error details to the user. */
export function ErrorView({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error && typeof error === "object" && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;

  return (
    <section className="flex flex-col gap-4" aria-labelledby="error-title">
      <h1 id="error-title" className="text-2xl font-semibold">
        Something went wrong
      </h1>
      <p className="text-muted">
        The page could not be loaded. Please try again. If the problem continues, come back later.
      </p>
      {digest && <p className="text-xs text-muted">Reference: {digest}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn-primary" onClick={() => retry()}>
          Try again
        </button>
        <Link href="/" className="btn-secondary">
          Home page
        </Link>
      </div>
    </section>
  );
}
