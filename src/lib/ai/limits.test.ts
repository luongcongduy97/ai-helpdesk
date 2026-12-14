import { describe, expect, it } from "vitest";
import { readAiLimits, utcDay } from "./limits";

describe("readAiLimits", () => {
  it("uses the defaults 20 per user and 200 in total", () => {
    expect(readAiLimits({})).toEqual({ perUser: 20, global: 200 });
  });

  it("reads numbers from the environment and ignores invalid values", () => {
    expect(readAiLimits({ AI_DAILY_LIMIT_PER_USER: "5", AI_DAILY_LIMIT_GLOBAL: "50" })).toEqual({
      perUser: 5,
      global: 50,
    });
    expect(readAiLimits({ AI_DAILY_LIMIT_PER_USER: "lots", AI_DAILY_LIMIT_GLOBAL: "-1" })).toEqual({
      perUser: 20,
      global: 200,
    });
  });
});

describe("utcDay", () => {
  it("uses the UTC date", () => {
    expect(utcDay(new Date("2026-12-14T23:30:00-05:00"))).toBe("2026-12-15");
  });
});
