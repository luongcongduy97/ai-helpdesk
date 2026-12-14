import { expect, test } from "@playwright/test";
import { signInAsDemo } from "./helpers";

test.describe("agent queue", () => {
  test("filters by status and category", async ({ page }) => {
    await signInAsDemo(page, "agent");
    await expect(page.getByTestId("queue-item").first()).toBeVisible();

    await page.getByLabel("Status").selectOption("open");
    await page.getByLabel("Category").selectOption("billing");
    await page.getByRole("button", { name: "Apply filters" }).click();

    await expect(page).toHaveURL(/status=open/);
    await expect(page).toHaveURL(/category=billing/);
    const items = page.getByTestId("queue-item");
    await expect(items.first()).toBeVisible();
    for (const item of await items.all()) {
      await expect(item).toContainText("Open");
      await expect(item).toContainText("Billing");
    }

    await page.getByRole("link", { name: "Clear" }).click();
    await expect(page).toHaveURL(/\/agent$/);
  });

  test("shows an empty state when nothing matches", async ({ page }) => {
    await signInAsDemo(page, "agent");
    // Seed data has no closed bug reports.
    await page.goto("/agent?status=closed&category=bug");
    await expect(page.getByText("No tickets match these filters")).toBeVisible();
  });

  test("ignores invalid filter values", async ({ page }) => {
    await signInAsDemo(page, "agent");
    await page.goto("/agent?status=hacked&category=%27%20or%201%3D1");
    await expect(page.getByRole("heading", { name: "Ticket queue" })).toBeVisible();
    await expect(page.getByTestId("queue-item").first()).toBeVisible();
  });
});

test("agents see that AI output is a sample in mock mode", async ({ page }) => {
  await signInAsDemo(page, "agent");
  await page.getByTestId("queue-item").first().getByRole("link").click();
  await expect(page.getByText("Sample response mode.")).toBeVisible();
});
