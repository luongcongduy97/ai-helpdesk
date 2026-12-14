import { render, screen } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it } from "vitest";
import { useFocusFirstInvalid } from "./use-focus-first-invalid";

function Form({ state }: { state: { invalid: boolean } }) {
  const ref = useRef<HTMLFormElement>(null);
  useFocusFirstInvalid(ref, state);
  return (
    <form ref={ref}>
      <input aria-label="Name" />
      <input aria-label="Email" aria-invalid={state.invalid ? true : undefined} />
      <input aria-label="Other" aria-invalid={state.invalid ? true : undefined} />
    </form>
  );
}

describe("useFocusFirstInvalid", () => {
  it("focuses the first invalid field after errors come back", () => {
    const { rerender } = render(<Form state={{ invalid: false }} />);
    expect(document.activeElement).toBe(document.body);
    rerender(<Form state={{ invalid: true }} />);
    expect(document.activeElement).toBe(screen.getByLabelText("Email"));
  });
});
