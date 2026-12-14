import { type Browser, expect, type Page } from "@playwright/test";

export function uniqueEmail(prefix = "e2e") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

export const E2E_PASSWORD = "e2e-password-123";

/** Create a fresh customer account (so tests never share tickets) and land on /tickets. */
export async function signUpCustomer(page: Page, name = "E2E Customer") {
  const email = uniqueEmail();
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/tickets$/);
  return { email, name };
}

export async function signInAsDemo(page: Page, role: "customer" | "agent") {
  await page.goto("/");
  await page
    .getByRole("button", { name: role === "agent" ? "Try as agent" : "Try as customer" })
    .click();
  await expect(page).toHaveURL(role === "agent" ? /\/agent/ : /\/tickets/);
}

/** A fresh customer (own browser context) sends a ticket; returns its page and path. */
export async function customerSendsTicket(browser: Browser, subject: string, body: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signUpCustomer(page, "Draft Customer");
  await page.goto("/tickets/new");
  await page.getByLabel("Subject").fill(subject);
  await page.getByLabel("Describe your problem").fill(body);
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: subject })).toBeVisible();
  return { context, page, path: new URL(page.url()).pathname };
}

/** The demo agent opens a ticket by its subject from the queue. */
export async function agentOpensTicket(browser: Browser, subject: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signInAsDemo(page, "agent");
  await page.getByRole("link", { name: subject }).click();
  await expect(page.getByRole("heading", { name: subject })).toBeVisible();
  return { context, page };
}
