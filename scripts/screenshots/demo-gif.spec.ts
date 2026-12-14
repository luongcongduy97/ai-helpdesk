import { expect, type Page, test } from "@playwright/test";

/**
 * Records the main flow as a video (one window, both demo accounts) for the
 * README GIF. `pnpm screenshots` runs it; scripts/screenshots/make-gif.sh
 * converts the video.
 */
const SIZE = { width: 1000, height: 680 };
const pause = (page: Page, ms = 900) => page.waitForTimeout(ms);

test("demo gif", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: SIZE,
    recordVideo: { dir: "test-results/demo-video", size: SIZE },
  });
  // Hide the Next.js dev tools button.
  await context.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { display: none !important; }";
      document.head.append(style);
    });
  });
  const page = await context.newPage();
  const subject = "Charged twice this month";

  await page.goto("/");
  await pause(page, 1500);
  await page.getByRole("button", { name: "Try as customer" }).click();
  await expect(page).toHaveURL(/\/tickets$/);
  await pause(page);
  await page.getByRole("link", { name: "New ticket" }).click();
  await page.getByLabel("Subject").pressSequentially(subject, { delay: 25 });
  await page
    .getByLabel("Describe your problem")
    .pressSequentially("I was charged twice for my Team plan. Can you refund one charge?", {
      delay: 15,
    });
  await pause(page, 500);
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: subject })).toBeVisible();
  const ticketPath = new URL(page.url()).pathname;
  await pause(page, 1500);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Try as agent" })).toBeVisible();

  await page.getByRole("button", { name: "Try as agent" }).click();
  await expect(page).toHaveURL(/\/agent/);
  await pause(page, 1500);
  await page.goto(`/agent${ticketPath}`);
  const panel = page.getByRole("region", { name: "AI draft" });
  await panel.scrollIntoViewIfNeeded();
  await pause(page);
  await panel.getByRole("button", { name: "Generate AI draft" }).click();
  await expect(panel.getByTestId("draft-body")).toContainText("[S1]");
  await panel.getByRole("button", { name: "Approve and send" }).scrollIntoViewIfNeeded();
  await pause(page, 2500);
  await panel.getByRole("button", { name: "Approve and send" }).click();
  await expect(panel.getByText("No draft yet.")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();

  await page.getByRole("button", { name: "Try as customer" }).click();
  await expect(page).toHaveURL(/\/tickets$/);
  await page.goto(ticketPath);
  await expect(page.getByText("Support team").last()).toBeVisible();
  await page.getByText("Support team").last().scrollIntoViewIfNeeded();
  await pause(page, 3000);
  await context.close();
});
