import type { Category, Priority, Status } from "@/db/schema";
import { CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from "@/lib/tickets/labels";

const base =
  "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";

const STATUS_STYLES: Record<Status, string> = {
  open: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-100",
  drafted: "bg-purple-100 text-purple-900 dark:bg-purple-950 dark:text-purple-100",
  answered: "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-100",
  closed: "bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100",
};

const PRIORITY_STYLES: Record<Priority, string> = {
  low: "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100",
  medium: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100",
  high: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-100",
};

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`${base} ${STATUS_STYLES[status]}`}>{STATUS_LABELS[status]}</span>;
}

export function PriorityBadge({ priority }: { priority: Priority | null }) {
  if (!priority) return null;
  return (
    <span className={`${base} ${PRIORITY_STYLES[priority]}`}>
      {PRIORITY_LABELS[priority]} priority
    </span>
  );
}

export function CategoryBadge({ category }: { category: Category | null }) {
  return (
    <span className={`${base} border border-border text-muted`}>
      {category ? CATEGORY_LABELS[category] : "Unclassified"}
    </span>
  );
}
