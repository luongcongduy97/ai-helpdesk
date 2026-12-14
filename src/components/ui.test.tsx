import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ErrorView } from "./error-view";
import { EmptyState, LoadingState, Notice, PageHeader } from "./ui";

describe("shared UI states", () => {
  it("renders a page header with actions", () => {
    render(
      <PageHeader title="Tickets" description="All your tickets" actions={<a href="/x">New</a>} />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Tickets" })).toBeDefined();
    expect(screen.getByRole("link", { name: "New" })).toBeDefined();
  });

  it("renders an empty state", () => {
    render(<EmptyState title="No tickets yet">Create your first ticket.</EmptyState>);
    expect(screen.getByText("No tickets yet")).toBeDefined();
  });

  it("announces loading to screen readers", () => {
    render(<LoadingState label="Loading tickets…" />);
    expect(screen.getByRole("status").textContent).toContain("Loading tickets…");
  });

  it("uses an alert role for error notices", () => {
    render(<Notice tone="error">Failed</Notice>);
    expect(screen.getByRole("alert").textContent).toBe("Failed");
  });

  it("shows a generic error without details and retries", () => {
    const retry = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorView
        error={Object.assign(new Error("secret db detail"), { digest: "abc123" })}
        retry={retry}
      />,
    );
    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeDefined();
    expect(screen.queryByText(/secret db detail/)).toBeNull();
    expect(screen.getByText("Reference: abc123")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
