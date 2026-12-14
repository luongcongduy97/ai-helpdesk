import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

/** `pnpm screenshots`: regenerates the README images in public/screenshots/. Not part of CI. */
export default defineConfig({
  ...base,
  testDir: "./scripts/screenshots",
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  projects: [
    {
      name: "screenshots",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1200, height: 900 } },
    },
  ],
});
