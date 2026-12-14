import { expect, test } from "@playwright/test";

test("home page shows the title", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("AI Helpdesk");
  await expect(page.getByRole("heading", { level: 1, name: "AI Helpdesk" })).toBeVisible();
});
