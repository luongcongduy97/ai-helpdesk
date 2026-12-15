import { defineConfig, devices } from "@playwright/test";

/**
 * `pnpm video`: records the demo video against the live site (or DEMO_URL)
 * following docs/video-script.md. Not part of CI. Each run creates one ticket
 * on the demo (removed by the daily reset) and makes a few AI calls.
 */
export default defineConfig({
  testDir: "./scripts/video",
  timeout: 240_000,
  retries: 0,
  workers: 1,
  reporter: "list",
  // The live site can take a while on a cold start (Vercel function + Neon wake-up).
  expect: { timeout: 30_000 },
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.DEMO_URL ?? "https://ai-helpdesk-three.vercel.app",
    colorScheme: "light",
  },
});
