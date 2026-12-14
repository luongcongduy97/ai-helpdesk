import type { Metadata } from "next";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Ticket queue" };

export default async function AgentQueuePage() {
  const user = await requireRole("agent", "/agent");
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Ticket queue</h1>
      <p className="text-muted">Signed in as {user.name} (agent).</p>
    </section>
  );
}
