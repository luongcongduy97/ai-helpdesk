import { type Page, expect, test } from "@playwright/test";
import { customerSendsTicket, signUpCustomer } from "./helpers";

/** Press Tab until the element is focused (fails after 30 presses). */
async function tabTo(page: Page, locator: ReturnType<Page["locator"]>) {
  for (let i = 0; i < 30; i++) {
    if (await locator.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("element never received focus");
}

test.describe("keyboard only", () => {
  test("a customer sends a ticket without a mouse, and errors receive focus", async ({ page }) => {
    await signUpCustomer(page);
    await tabTo(page, page.getByRole("link", { name: "New ticket" }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/tickets\/new$/);

    // Submitting the empty form moves focus to the first field with an error.
    await tabTo(page, page.getByRole("button", { name: "Send request" }));
    await page.keyboard.press("Enter");
    await expect(page.getByText("Enter a subject.")).toBeVisible();
    await expect(page.getByLabel("Subject")).toBeFocused();

    await page.keyboard.type("Keyboard only");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Describe your problem")).toBeFocused();
    await page.keyboard.type("I cannot use a mouse today. How do I export my tasks?");
    await tabTo(page, page.getByRole("button", { name: "Send request" }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Keyboard only" })).toBeVisible();
  });

  test("an agent generates and approves a draft without a mouse", async ({ browser }) => {
    const subject = `Keys ${crypto.randomUUID().slice(0, 8)}`;
    const customer = await customerSendsTicket(browser, subject, "How do I export my tasks?");
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto("/");
    await tabTo(page, page.getByRole("button", { name: "Try as agent" }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/agent/);
    await page.goto(`/agent${customer.path}`);
    await expect(page.getByRole("heading", { name: subject })).toBeVisible();

    const panel = page.getByRole("region", { name: "AI draft" });
    await tabTo(page, panel.getByRole("button", { name: "Generate AI draft" }));
    await page.keyboard.press("Enter");
    const approve = panel.getByRole("button", { name: "Approve and send" });
    await expect(approve).toBeVisible();
    await tabTo(page, approve);
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("message").filter({ hasText: "Support team" })).toHaveCount(1);
    await context.close();
    await customer.context.close();
  });
});
