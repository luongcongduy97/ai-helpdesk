import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadEnv, requireEnv } from "./env";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

describe("loadEnv", () => {
  it("loads the file named by ENV_FILE", () => {
    const dir = mkdtempSync(join(tmpdir(), "env-test-"));
    const file = join(dir, ".env.hosted");
    writeFileSync(file, "HELPDESK_TEST_VALUE=from-file\n");
    process.env.ENV_FILE = file;
    loadEnv();
    expect(process.env.HELPDESK_TEST_VALUE).toBe("from-file");
  });

  it("fails clearly when ENV_FILE does not exist", () => {
    process.env.ENV_FILE = "/definitely/not/here/.env";
    expect(() => loadEnv()).toThrow(/Could not read ENV_FILE/);
  });
});

describe("requireEnv", () => {
  it("names the missing variable without printing any values", () => {
    delete process.env.HELPDESK_MISSING;
    expect(() => requireEnv("HELPDESK_MISSING")).toThrow(
      "Missing environment variable HELPDESK_MISSING",
    );
  });
});
