import { expect, test } from "@playwright/test";
import { signInAsDemo, signUpCustomer } from "./helpers";

test("customer sends a ticket, an agent replies, the customer sees the reply", async ({
  browser,
}) => {
  const subject = `Reply flow ${crypto.randomUUID().slice(0, 8)}`;

  // 1. Customer sends a ticket.
  const customerContext = await browser.newContext();
  const customer = await customerContext.newPage();
  await signUpCustomer(customer, "Flow Customer");
  await customer.goto("/tickets/new");
  await customer.getByLabel("Subject").fill(subject);
  await customer.getByLabel("Describe your problem").fill("My export keeps failing.");
  await customer.getByRole("button", { name: "Send request" }).click();
  await expect(customer.getByRole("heading", { name: subject })).toBeVisible();
  const ticketPath = new URL(customer.url()).pathname;

  // 2. Agent finds it in the queue, replies, and changes the status.
  const agentContext = await browser.newContext();
  const agent = await agentContext.newPage();
  await signInAsDemo(agent, "agent");
  await agent.getByRole("link", { name: subject }).click();
  await expect(agent.getByRole("heading", { name: subject })).toBeVisible();
  await expect(agent.getByText("From Flow Customer")).toBeVisible();

  await agent.getByLabel("Your reply").fill("Please try again now, we fixed the export.");
  await agent.getByRole("button", { name: "Send reply" }).click();
  await expect(agent.getByTestId("message").last()).toContainText("we fixed the export");
  // The status select follows the reply without a reload.
  await expect(
    agent.getByRole("form", { name: "Ticket details" }).getByLabel("Status"),
  ).toHaveValue("answered");

  // Next.js keeps the previous page (the queue, with its own filters) hidden in the DOM, so scope to the form.
  const fields = agent.getByRole("form", { name: "Ticket details" });
  await fields.getByLabel("Priority").selectOption("medium");
  await fields.getByLabel("Category").selectOption("bug");
  await fields.getByRole("button", { name: "Save changes" }).click();
  await expect(fields.getByText("Saved.")).toBeVisible();

  // 3. Customer sees the reply.
  await customer.goto(ticketPath);
  await expect(customer.getByText("Please try again now, we fixed the export.")).toBeVisible();
  await expect(customer.getByText("Support team")).toBeVisible();
  await expect(customer.getByText("Answered").first()).toBeVisible();

  // 4. Customer follows up; the ticket is open again.
  await customer.getByLabel("Your message").fill("Works now, thanks!");
  await customer.getByRole("button", { name: "Send message" }).click();
  await expect(customer.getByTestId("message").last()).toContainText("Works now, thanks!");

  await customerContext.close();
  await agentContext.close();
});

test("a customer cannot open the agent ticket page", async ({ page }) => {
  await signUpCustomer(page);
  await page.goto("/agent/tickets/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
});
