import { describe, expect, it } from "vitest";
import { homePathForRole, safeNextPath, signInPath } from "./paths";

describe("safeNextPath", () => {
  it("accepts same-site paths", () => {
    expect(safeNextPath("/agent")).toBe("/agent");
    expect(safeNextPath("/tickets/123?tab=1")).toBe("/tickets/123?tab=1");
  });

  it("rejects other sites and odd values", () => {
    expect(safeNextPath("https://evil.example")).toBeNull();
    expect(safeNextPath("//evil.example")).toBeNull();
    expect(safeNextPath("/\\evil.example")).toBeNull();
    expect(safeNextPath("/api/auth/sign-out")).toBeNull();
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath(null)).toBeNull();
    expect(safeNextPath(42)).toBeNull();
  });
});

describe("signInPath", () => {
  it("keeps a safe next path", () => {
    expect(signInPath("/agent")).toBe("/sign-in?next=%2Fagent");
  });
  it("drops an unsafe next path", () => {
    expect(signInPath("https://evil.example")).toBe("/sign-in");
    expect(signInPath()).toBe("/sign-in");
  });
});

describe("homePathForRole", () => {
  it("sends agents to the queue and customers to their tickets", () => {
    expect(homePathForRole("agent")).toBe("/agent");
    expect(homePathForRole("customer")).toBe("/tickets");
  });
});
