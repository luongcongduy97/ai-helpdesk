import { expect, type Page, test } from "@playwright/test";
import { contrastProblems } from "./contrast";
import { customerSendsTicket, signInAsDemo } from "./helpers";

/** WCAG AA text contrast on the main pages, in light and dark mode. */
for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });
    // Contrast does not depend on the viewport; the desktop run is enough.
    test.skip(({ isMobile }) => isMobile, "checked on desktop only");

    async function check(page: Page, name: string) {
      expect(await contrastProblems(page), `${name} (${colorScheme})`).toEqual([]);
    }

    test("public and customer pages", async ({ page, browser }) => {
      await page.goto("/");
      await check(page, "home");
      await page.goto("/sign-in");
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page.getByText(/Enter/).first()).toBeVisible();
      await check(page, "sign-in with errors");

      const customer = await customerSendsTicket(browser, "Contrast check", "I was charged twice.");
      await customer.page.emulateMedia({ colorScheme });
      await check(customer.page, "customer ticket");
      await customer.page.goto("/tickets/new");
      await customer.page.getByRole("button", { name: "Send request" }).click();
      await expect(customer.page.getByText("Enter a subject.")).toBeVisible();
      await check(customer.page, "new ticket with errors");
      await customer.context.close();
    });

    test("agent pages with an AI draft", async ({ page, browser }) => {
      const customer = await customerSendsTicket(
        browser,
        "Contrast draft",
        "How do I export my tasks?",
      );
      await signInAsDemo(page, "agent");
      await expect(page.getByRole("heading", { name: "Ticket queue" })).toBeVisible();
      await check(page, "queue");
      await page.goto(`/agent${customer.path}`);
      const panel = page.getByRole("region", { name: "AI draft" });
      await panel.getByRole("button", { name: "Generate AI draft" }).click();
      await expect(panel.getByTestId("draft-body")).toBeVisible();
      await expect(panel.getByText("Sample response")).toBeVisible();
      await check(page, "agent ticket with draft");
      await panel.getByRole("button", { name: "Approve and send" }).click();
      await expect(panel.getByText("No draft yet.")).toBeVisible();
      await check(page, "agent ticket with an approved reply");
      await customer.page.emulateMedia({ colorScheme });
      await customer.page.reload();
      await expect(customer.page.getByText("Support team").last()).toBeVisible();
      await check(customer.page, "customer ticket with an answer");
      await page.goto("/agent/articles");
      await expect(page.getByRole("heading", { name: "Help articles" })).toBeVisible();
      await check(page, "articles");
      await customer.context.close();
    });
  });
}
