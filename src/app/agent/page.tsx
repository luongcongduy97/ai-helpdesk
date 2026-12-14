import type { Metadata } from "next";
import Link from "next/link";
import { CategoryBadge, PriorityBadge, StatusBadge } from "@/components/badges";
import { EmptyState, PageHeader } from "@/components/ui";
import { getDb } from "@/db";
import { currentActorWithRole } from "@/lib/current-actor";
import { formatDateTime } from "@/lib/format";
import { listQueue } from "@/lib/tickets/service";
import { parseQueueFilters } from "@/lib/tickets/validation";
import { QueueFiltersForm } from "./queue-filters";

export const metadata: Metadata = { title: "Ticket queue" };

export default async function AgentQueuePage({ searchParams }: PageProps<"/agent">) {
  const actor = await currentActorWithRole("agent", "/agent");
  const filters = parseQueueFilters(await searchParams);
  const tickets = await listQueue(getDb(), actor, filters);
  const filtered = Boolean(filters.status || filters.category);

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="Ticket queue" description="Every customer ticket, newest first." />
      <QueueFiltersForm filters={filters} />
      <p className="text-sm text-muted" aria-live="polite" data-testid="queue-count">
        {tickets.length} {tickets.length === 1 ? "ticket" : "tickets"}
        {filtered ? " match the filters" : ""}
      </p>
      {tickets.length === 0 ? (
        <EmptyState title={filtered ? "No tickets match these filters" : "The queue is empty"}>
          {filtered ? "Try another status or category." : "New tickets will appear here."}
        </EmptyState>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {tickets.map((ticket) => (
            <li key={ticket.id} className="flex flex-col gap-2 p-4" data-testid="queue-item">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link
                  href={`/agent/tickets/${ticket.id}`}
                  className="min-w-0 font-medium break-words"
                >
                  {ticket.subject}
                </Link>
                <span className="text-xs text-muted">{formatDateTime(ticket.createdAt)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">{ticket.customerName}</span>
                <StatusBadge status={ticket.status} />
                <CategoryBadge category={ticket.category} />
                <PriorityBadge priority={ticket.priority} />
                {ticket.needsTriage && (
                  <span className="text-xs font-medium text-red-700">Needs triage</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
