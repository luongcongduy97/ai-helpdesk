import { APICallError, NoObjectGeneratedError, RetryError } from "ai";

export type AiFailureReason = "rate_limited" | "timeout" | "invalid_output" | "provider_error";

/** Classify an AI SDK error without exposing its message (which may contain customer text). */
export function aiFailureReason(error: unknown): AiFailureReason {
  const root = RetryError.isInstance(error) ? error.lastError : error;
  if (APICallError.isInstance(root) && root.statusCode === 429) return "rate_limited";
  if (NoObjectGeneratedError.isInstance(root)) return "invalid_output";
  if (isTimeout(root) || isTimeout(error)) return "timeout";
  return "provider_error";
}

function isTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === "TimeoutError" ||
    error.name === "AbortError" ||
    /timed? ?out|aborted/i.test(error.message)
  );
}
