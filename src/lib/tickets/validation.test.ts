import { describe, expect, it } from "vitest";
import { newTicketSchema } from "./validation";

describe("newTicketSchema", () => {
  it("accepts a valid ticket and trims whitespace", () => {
    const result = newTicketSchema.parse({ subject: "  Refund  ", body: " Charged twice " });
    expect(result).toEqual({ subject: "Refund", body: "Charged twice" });
  });

  it("rejects empty and whitespace-only input", () => {
    const result = newTicketSchema.safeParse({ subject: "   ", body: "" });
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((i) => i.path[0]);
    expect(paths).toContain("subject");
    expect(paths).toContain("body");
  });

  it("rejects missing fields and non-strings", () => {
    expect(newTicketSchema.safeParse({}).success).toBe(false);
    expect(newTicketSchema.safeParse({ subject: 1, body: ["x"] }).success).toBe(false);
  });

  it("accepts exactly 2,000 characters and rejects 2,001", () => {
    expect(newTicketSchema.safeParse({ subject: "s", body: "a".repeat(2000) }).success).toBe(true);
    const tooLong = newTicketSchema.safeParse({ subject: "s", body: "a".repeat(2001) });
    expect(tooLong.success).toBe(false);
    expect(tooLong.error?.issues[0].message).toBe("Use at most 2,000 characters.");
  });

  it("limits the subject to 200 characters", () => {
    expect(newTicketSchema.safeParse({ subject: "s".repeat(201), body: "b" }).success).toBe(false);
  });
});
