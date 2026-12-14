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
    await expect(page).toHaveURL(/\/tickets\/[0-9a-f-]{36}\?created=1$/);
    await page.getByRole("link", { name: "← My tickets" }).click();
    await expect(page).toHaveURL(/\/tickets$/);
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

test.describe("ticket details", () => {
  test("a customer opens their ticket; another customer gets not found", async ({ browser }) => {
    const ownerContext = await browser.newContext();
    const owner = await ownerContext.newPage();
    await signUpCustomer(owner, "Owner Customer");
    await owner.goto("/tickets/new");
    await owner.getByLabel("Subject").fill("Private question");
    await owner.getByLabel("Describe your problem").fill("Only I should see this.");
    await owner.getByRole("button", { name: "Send request" }).click();

    await expect(owner).toHaveURL(/\/tickets\/[0-9a-f-]{36}\?created=1$/);
    await expect(owner.getByRole("heading", { name: "Private question" })).toBeVisible();
    await expect(owner.getByText("Only I should see this.")).toBeVisible();
    const ticketUrl = new URL(owner.url());
    ticketUrl.search = "";

    await owner.getByRole("link", { name: "← My tickets" }).click();
    await owner.getByRole("link", { name: "Private question" }).click();
    await expect(owner.getByRole("heading", { name: "Private question" })).toBeVisible();

    const otherContext = await browser.newContext();
    const other = await otherContext.newPage();
    await signUpCustomer(other, "Other Customer");
    await other.goto(ticketUrl.pathname);
    await expect(other.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(other.getByText("Only I should see this.")).toHaveCount(0);

    await ownerContext.close();
    await otherContext.close();
  });
});

test("a new ticket is classified by AI after it is saved", async ({ page }) => {
  await signUpCustomer(page);
  await page.goto("/tickets/new");
  await page.getByLabel("Subject").fill("Charged twice this month");
  await page
    .getByLabel("Describe your problem")
    .fill("I was charged twice for my plan. Please refund the duplicate payment.");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Charged twice this month" })).toBeVisible();

  // Classification runs after the response, so reload until it shows up.
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole("article").getByText("Billing")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
});
