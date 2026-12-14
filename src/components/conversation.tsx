import { formatDateTime } from "@/lib/format";
import type { ConversationMessage } from "@/lib/tickets/service";

/** The original request followed by replies, oldest first. */
export function Conversation({
  request,
  messages,
  viewer,
}: {
  request: { authorName: string; body: string; createdAt: Date };
  messages: ConversationMessage[];
  viewer: "customer" | "agent";
}) {
  const items = [{ id: "request", authorRole: "customer" as const, ...request }, ...messages];
  return (
    <ol className="flex flex-col gap-4" aria-label="Conversation">
      {items.map((item) => {
        const fromSupport = item.authorRole === "agent";
        const label = fromSupport
          ? viewer === "customer"
            ? "Support team"
            : `${item.authorName} (agent)`
          : viewer === "customer"
            ? "You"
            : item.authorName;
        return (
          <li
            key={item.id}
            data-testid="message"
            className={`flex flex-col gap-2 rounded-lg border p-4 ${
              fromSupport ? "border-accent/40 bg-accent/5" : "border-border"
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">{label}</span>
              <span className="text-xs text-muted">{formatDateTime(item.createdAt)}</span>
            </div>
            <p className="break-words whitespace-pre-wrap">{item.body}</p>
          </li>
        );
      })}
    </ol>
  );
}
