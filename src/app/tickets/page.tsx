import type { Metadata } from "next";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "My tickets" };

export default async function TicketsPage() {
  const user = await requireRole("customer", "/tickets");
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">My tickets</h1>
      <p className="text-muted">Signed in as {user.name}.</p>
    </section>
  );
}
