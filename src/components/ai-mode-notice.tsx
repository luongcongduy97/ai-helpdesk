import { Notice } from "@/components/ui";
import type { AiProvider } from "@/lib/ai/provider";

/** Tells agents when AI output is a sample, and why. Never shows configuration values. */
export function AiModeNotice({ provider }: { provider: Pick<AiProvider, "isSample" | "notice"> }) {
  if (!provider.isSample) return null;
  return (
    <Notice tone="info">
      <span className="font-medium">Sample response mode.</span> AI output on this page is a sample
      made without a real AI model.
      {provider.notice ? ` ${provider.notice}` : ""}
    </Notice>
  );
}
