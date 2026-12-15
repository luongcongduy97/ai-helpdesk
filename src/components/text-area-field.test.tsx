import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TextAreaField } from "./text-area-field";

/** The texts an element's aria-describedby points to, as a screen reader joins them. */
function description(el: HTMLElement) {
  return (el.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent?.trim())
    .join(" ");
}

describe("TextAreaField", () => {
  it("keeps label, hint and counter apart when two fields share a name", () => {
    // Next.js keeps earlier pages in the DOM, so fields named "body" can coexist.
    render(
      <>
        <TextAreaField label="Describe your problem" name="body" maxLength={2000} hint="First" />
        <TextAreaField
          label="Your message"
          name="body"
          maxLength={2000}
          hint="Second"
          defaultValue="Hi"
          errors={["Too short."]}
        />
      </>,
    );
    const first = screen.getByRole("textbox", { name: "Describe your problem" });
    const second = screen.getByRole("textbox", { name: "Your message" });
    expect(first).not.toBe(second);
    expect(first.id).not.toBe(second.id);
    expect(first.getAttribute("name")).toBe("body");
    expect(second.getAttribute("name")).toBe("body");
    expect(description(first)).toBe("First 0 / 2,000 characters");
    expect(description(second)).toBe("Second 2 / 2,000 characters Too short.");
  });
});
