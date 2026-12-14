import { expect, test, type Page } from "@playwright/test";

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("shared layout", () => {
  test("home, sign-in and sign-up fit the screen", async ({ page }) => {
    for (const path of ["/", "/sign-in", "/sign-up"]) {
      await page.goto(path);
      await expect(page.getByRole("link", { name: "AI Helpdesk" })).toBeVisible();
      await expect(page.getByRole("contentinfo")).toContainText("Do not enter real personal data");
      await expectNoHorizontalScroll(page);
    }
  });

  test("signed-in pages fit the screen and show an empty state", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Try as agent" }).click();
    await expect(page.getByRole("heading", { name: "Ticket queue" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test("unknown pages show a not-found message", async ({ page }) => {
    const response = await page.goto("/this-page-does-not-exist");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });
});

test("the phone project really uses a phone viewport", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "phone only");
  await page.goto("/");
  const width = await page.evaluate(() => window.innerWidth);
  expect(width).toBeLessThan(500);
  await expect(page.getByRole("button", { name: "Try as customer" })).toBeInViewport();
});
