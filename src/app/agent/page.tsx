import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Ticket queue" };

export default async function AgentQueuePage() {
  const user = await requireRole("agent", "/agent");
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="Ticket queue" description={`Signed in as ${user.name} (agent).`} />
      <EmptyState title="The queue is empty">New tickets will appear here.</EmptyState>
    </section>
  );
}
