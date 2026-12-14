import { expect, test } from "@playwright/test";

test.describe("one-click demo sign-in", () => {
  test("Try as customer opens the customer area", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Try as customer" }).click();
    await expect(page).toHaveURL(/\/tickets$/);
    await expect(page.getByRole("heading", { name: "My tickets" })).toBeVisible();
    await expect(page.getByTestId("current-user")).toContainText("Casey Demo");
  });

  test("Try as agent opens the ticket queue", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Try as agent" }).click();
    await expect(page).toHaveURL(/\/agent$/);
    await expect(page.getByRole("heading", { name: "Ticket queue" })).toBeVisible();
    await expect(page.getByTestId("current-user")).toContainText("Alex Agent");
  });
});
