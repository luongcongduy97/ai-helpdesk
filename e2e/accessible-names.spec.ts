import { expect, test } from "@playwright/test";
import { customerSendsTicket, signInAsDemo, signUpCustomer } from "./helpers";

/**
 * Next.js keeps earlier pages in the DOM (hidden) after client-side
 * navigation. Form fields must still be named only by their own label, so
 * screen readers announce the right field.
 */
test("fields keep their own label after moving between pages", async ({ page, browser }) => {
  await signUpCustomer(page);
  await page.getByRole("link", { name: "New ticket" }).click();
  await page.getByLabel("Subject").fill("Label check");
  await page.getByLabel("Describe your problem").fill("Is my reply box labelled correctly?");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Label check" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Your message", exact: true })).toBeVisible();

  const customer = await customerSendsTicket(browser, "Label check agent", "Hello?");
  await signInAsDemo(page, "agent");
  await page.goto(`/agent${customer.path}`);
  await expect(page.getByRole("textbox", { name: "Your reply", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Articles" }).click();
  await page.getByRole("link", { name: "New article" }).click();
  await expect(page.getByRole("textbox", { name: "Title", exact: true })).toBeVisible();
  await customer.context.close();
});
