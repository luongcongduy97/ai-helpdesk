import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DraftEvent } from "@/lib/drafts/generate";
import { DraftPanel } from "./draft-panel";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

function streamOf(events: DraftEvent[]): Response {
  const body = events.map((e) => `${JSON.stringify(e)}\n`).join("");
  return new Response(body, { headers: { "content-type": "application/x-ndjson" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockClear();
});

describe("DraftPanel", () => {
  it("shows the Sample response label and the reason when the AI quota ran out", async () => {
    const source = { ref: "S1", articleId: "a1", chunkId: "c1", title: "Refunds" };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        streamOf([
          { type: "meta", sources: [source], isSample: false, retrievalMode: "vector" },
          {
            type: "fallback",
            notice:
              "The AI service has reached its free quota. A sample response is shown instead.",
          },
          { type: "text", delta: "Hello, see [S1]." },
          { type: "done", draftId: "d1", incomplete: false },
        ]),
      ),
    );
    render(<DraftPanel ticketId="t1" draft={null} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Generate AI draft" }));
    });

    expect(await screen.findByText("Sample response")).toBeTruthy();
    expect(screen.getByText(/reached its free quota/)).toBeTruthy();
    expect(screen.getByTestId("draft-live").textContent).toBe("Hello, see [S1].");
    expect(screen.getByRole("link", { name: "Refunds" }).getAttribute("href")).toBe(
      "/agent/articles/a1",
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("shows the AI steps and drops text written before a tool call", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        streamOf([
          { type: "meta", sources: [], isSample: false, retrievalMode: "vector" },
          { type: "text", delta: "Let me check." },
          { type: "reset" },
          {
            type: "step",
            step: {
              tool: "searchArticles",
              input: { query: "refund" },
              summary: 'Searched help articles for "refund": 1 result',
            },
            sources: [],
          },
          { type: "text", delta: "Final answer." },
          { type: "error", message: "The connection was lost." },
        ]),
      ),
    );
    render(<DraftPanel ticketId="t1" draft={null} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Generate AI draft" }));
    });
    expect(await screen.findByText('Searched help articles for "refund": 1 result')).toBeTruthy();
    expect(screen.getByTestId("draft-live").textContent).toBe("Final answer.");
  });
});
