import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AiModeNotice } from "./ai-mode-notice";

describe("AiModeNotice", () => {
  it("labels sample output", () => {
    render(<AiModeNotice provider={{ isSample: true }} />);
    expect(screen.getByRole("note").textContent).toContain("Sample response mode.");
  });

  it("explains why gemini is not used", () => {
    render(<AiModeNotice provider={{ isSample: true, notice: "GEMINI_MODEL is not set." }} />);
    expect(screen.getByRole("note").textContent).toContain("GEMINI_MODEL is not set.");
  });

  it("shows nothing for a real model", () => {
    const { container } = render(<AiModeNotice provider={{ isSample: false }} />);
    expect(container.innerHTML).toBe("");
  });
});
