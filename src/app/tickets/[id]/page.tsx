import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryBadge, StatusBadge } from "@/components/badges";
import { Conversation } from "@/components/conversation";
import { Notice } from "@/components/ui";
import { getDb } from "@/db";
import { currentActorWithRole } from "@/lib/current-actor";
import { getCustomerTicket } from "@/lib/tickets/service";

export const metadata: Metadata = { title: "Ticket" };

export default async function CustomerTicketPage({
  params,
  searchParams,
}: PageProps<"/tickets/[id]">) {
  const { id } = await params;
  const actor = await currentActorWithRole("customer", `/tickets/${id}`);
  const ticket = await getCustomerTicket(getDb(), actor, id);
  if (!ticket) notFound();
  const { created } = await searchParams;

  return (
    <article className="flex max-w-3xl flex-col gap-6">
      <p>
        <Link href="/tickets">← My tickets</Link>
      </p>
      {created === "1" && (
        <Notice tone="success">Your request was sent. A support agent will reply here.</Notice>
      )}
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{ticket.subject}</h1>
        <div className="flex flex-wrap gap-2">
          <StatusBadge status={ticket.status} />
          <CategoryBadge category={ticket.category} />
        </div>
      </header>
      <Conversation
        viewer="customer"
        request={{ authorName: "You", body: ticket.body, createdAt: ticket.createdAt }}
        messages={ticket.messages}
      />
      {ticket.messages.length === 0 && ticket.status !== "closed" && (
        <p className="text-sm text-muted">No reply yet. You will see the answer here.</p>
      )}
    </article>
  );
}
