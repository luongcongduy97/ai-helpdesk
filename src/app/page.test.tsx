import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

vi.mock("./_demo/actions", () => ({ demoSignInAction: vi.fn() }));

const { default: Home } = await import("./page");

test("home page shows the product title", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { level: 1, name: "AI Helpdesk" })).toBeDefined();
});

test("home page offers both demo buttons", () => {
  render(<Home />);
  expect(screen.getByRole("button", { name: "Try as customer" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Try as agent" })).toBeDefined();
});

test("home page warns against real personal data", () => {
  render(<Home />);
  expect(screen.getByText(/Do not enter real personal data/)).toBeDefined();
});
