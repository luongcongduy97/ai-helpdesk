import { expect, test } from "@playwright/test";
import { signUpCustomer } from "./helpers";

test.describe("customer tickets", () => {
  test("a customer creates a ticket and sees it in the list", async ({ page }) => {
    await signUpCustomer(page);
    await page.getByRole("link", { name: "New ticket" }).click();
    await expect(page.getByText("Do not enter real personal data.")).toBeVisible();

    await page.getByLabel("Subject").fill("Cannot download my invoice");
    await page.getByLabel("Describe your problem").fill("The download button shows an error.");
    await page.getByRole("button", { name: "Send request" }).click();

    await expect(page.getByText("Your request was sent.")).toBeVisible();
    await expect(page.getByTestId("ticket-subject").first()).toHaveText(
      "Cannot download my invoice",
    );
  });

  test("the form shows server errors for empty and too-long input", async ({ page }) => {
    await signUpCustomer(page);
    await page.goto("/tickets/new");

    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText("Enter a subject.")).toBeVisible();
    await expect(page.getByText("Describe your problem.")).toBeVisible();

    await page.getByLabel("Subject").fill("Too long");
    await page.getByLabel("Describe your problem").fill("a".repeat(2001));
    await expect(page.getByText("2,001 / 2,000 characters")).toBeVisible();
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByText("Use at most 2,000 characters.")).toBeVisible();
    // The text the customer typed is kept.
    await expect(page.getByLabel("Subject")).toHaveValue("Too long");
  });
});
