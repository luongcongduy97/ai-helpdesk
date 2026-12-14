import type { Metadata } from "next";
import Link from "next/link";
import { CategoryBadge, StatusBadge } from "@/components/badges";
import { EmptyState, Notice, PageHeader } from "@/components/ui";
import { getDb } from "@/db";
import { currentActorWithRole } from "@/lib/current-actor";
import { formatDateTime } from "@/lib/format";
import { listCustomerTickets } from "@/lib/tickets/service";

export const metadata: Metadata = { title: "My tickets" };

export default async function TicketsPage({ searchParams }: PageProps<"/tickets">) {
  const actor = await currentActorWithRole("customer", "/tickets");
  const { created } = await searchParams;
  const tickets = await listCustomerTickets(getDb(), actor);

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title="My tickets"
        actions={
          <Link href="/tickets/new" className="btn-primary">
            New ticket
          </Link>
        }
      />
      {created === "1" && (
        <Notice tone="success">Your request was sent. A support agent will reply here.</Notice>
      )}
      {tickets.length === 0 ? (
        <EmptyState
          title="No tickets yet"
          action={
            <Link href="/tickets/new" className="btn-secondary">
              Create your first ticket
            </Link>
          }
        >
          When you send a support request, it appears here with its status.
        </EmptyState>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {tickets.map((ticket) => (
            <li
              key={ticket.id}
              className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <span className="truncate font-medium" data-testid="ticket-subject">
                  {ticket.subject}
                </span>
                <span className="text-xs text-muted">Sent {formatDateTime(ticket.createdAt)}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <CategoryBadge category={ticket.category} />
                <StatusBadge status={ticket.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
