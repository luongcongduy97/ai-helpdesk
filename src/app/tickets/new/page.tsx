import type { Metadata } from "next";
import { Notice, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/session";
import { NewTicketForm } from "./new-ticket-form";

export const metadata: Metadata = { title: "New ticket" };

export default async function NewTicketPage() {
  await requireRole("customer", "/tickets/new");
  return (
    <section className="flex max-w-2xl flex-col gap-6">
      <PageHeader title="New support request" />
      <Notice tone="warning">
        Do not enter real personal data. This demo stores everything you type.
      </Notice>
      <NewTicketForm />
    </section>
  );
}
