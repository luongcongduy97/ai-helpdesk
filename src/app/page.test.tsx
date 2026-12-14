import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import Home from "./page";

test("home page shows the product title", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { level: 1, name: "AI Helpdesk" })).toBeDefined();
});

test("home page warns against real personal data", () => {
  render(<Home />);
  expect(screen.getByText(/Do not enter real personal data/)).toBeDefined();
});
