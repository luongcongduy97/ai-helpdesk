import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AiModeNotice } from "@/components/ai-mode-notice";
import { CategoryBadge, PriorityBadge, StatusBadge } from "@/components/badges";
import { Conversation } from "@/components/conversation";
import { ReplyForm } from "@/components/reply-form";
import { Notice } from "@/components/ui";
import { getDb } from "@/db";
import { getAiProvider } from "@/lib/ai/provider";
import { getPendingDraft } from "@/lib/drafts/service";
import { currentActorWithRole } from "@/lib/current-actor";
import { getAgentTicket } from "@/lib/tickets/service";
import {
  agentReplyAction,
  approveDraftAction,
  rejectDraftAction,
  updateTicketFieldsAction,
} from "./actions";
import { DraftActions } from "./draft-actions";
import { DraftPanel } from "./draft-panel";
import { TicketFieldsForm } from "./ticket-fields-form";

export const metadata: Metadata = { title: "Ticket" };

export default async function AgentTicketPage({ params }: PageProps<"/agent/tickets/[id]">) {
  const { id } = await params;
  const actor = await currentActorWithRole("agent", `/agent/tickets/${id}`);
  const ticket = await getAgentTicket(getDb(), actor, id);
  if (!ticket) notFound();
  const draft = await getPendingDraft(getDb(), actor, ticket.id);

  return (
    <article className="flex max-w-3xl flex-col gap-6">
      <p>
        <Link href="/agent">← Ticket queue</Link>
      </p>
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{ticket.subject}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">From {ticket.customerName}</span>
          <StatusBadge status={ticket.status} />
          <CategoryBadge category={ticket.category} />
          <PriorityBadge priority={ticket.priority} />
        </div>
        {ticket.needsTriage && (
          <Notice tone="warning">
            Automatic classification did not work for this ticket. Please set the category and
            priority by hand.
          </Notice>
        )}
        <AiModeNotice provider={getAiProvider()} />
        {ticket.summary && (
          <p className="text-sm text-muted">
            <span className="font-medium">AI summary:</span> {ticket.summary}
          </p>
        )}
      </header>

      <TicketFieldsForm
        action={updateTicketFieldsAction.bind(null, ticket.id)}
        status={ticket.status}
        category={ticket.category}
        priority={ticket.priority}
      />

      <section aria-labelledby="conversation-title" className="flex flex-col gap-3">
        <h2 id="conversation-title" className="text-lg font-semibold">
          Conversation
        </h2>
        <Conversation
          viewer="agent"
          request={{
            authorName: ticket.customerName,
            body: ticket.body,
            createdAt: ticket.createdAt,
          }}
          messages={ticket.messages}
        />
      </section>

      <DraftPanel
        ticketId={ticket.id}
        draft={
          draft && {
            id: draft.id,
            body: draft.body,
            sources: draft.sources,
            steps: draft.steps,
            isSample: draft.isSample,
            noSource: draft.model === "none",
          }
        }
      >
        {draft && (
          <DraftActions
            key={draft.id}
            body={draft.body}
            approve={approveDraftAction.bind(null, ticket.id, draft.id)}
            reject={rejectDraftAction.bind(null, ticket.id, draft.id)}
          />
        )}
      </DraftPanel>

      <section aria-labelledby="reply-title" className="flex flex-col gap-3">
        <h2 id="reply-title" className="text-lg font-semibold">
          Reply to the customer
        </h2>
        <ReplyForm
          action={agentReplyAction.bind(null, ticket.id)}
          label="Your reply"
          submitLabel="Send reply"
          hint="The customer sees this immediately. Sending marks the ticket as answered."
        />
      </section>
    </article>
  );
}
