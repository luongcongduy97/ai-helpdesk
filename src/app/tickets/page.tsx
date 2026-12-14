import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "My tickets" };

export default async function TicketsPage() {
  const user = await requireRole("customer", "/tickets");
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="My tickets" description={`Signed in as ${user.name}.`} />
      <EmptyState title="No tickets yet">Your support requests will appear here.</EmptyState>
    </section>
  );
}
