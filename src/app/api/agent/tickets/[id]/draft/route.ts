import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { getAiProvider } from "@/lib/ai/provider";
import { auth } from "@/lib/auth";
import { generateDraft } from "@/lib/drafts/generate";

export const maxDuration = 60;

/**
 * Stream a new AI draft for a ticket as newline-delimited JSON events
 * (see DraftEvent). Agents only; the permission is checked here and again in
 * generateDraft.
 */
export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/agent/tickets/[id]/draft">,
) {
  // Same-origin requests only (the session cookie is SameSite=Lax as well).
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (session.user.role !== "agent") return Response.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await ctx.params;
  const actor = { id: session.user.id, role: session.user.role } as const;
  const events = generateDraft(getDb(), getAiProvider(), actor, id);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await events.next();
        if (done) {
          controller.close();
          return;
        }
        controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      } catch {
        controller.enqueue(
          encoder.encode(
            `${JSON.stringify({ type: "error", message: "The draft could not be created." })}\n`,
          ),
        );
        controller.close();
      }
    },
    async cancel() {
      await events.return(undefined);
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
