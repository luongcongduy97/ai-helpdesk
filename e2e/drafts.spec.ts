import { expect, test } from "@playwright/test";
import { agentOpensTicket, customerSendsTicket } from "./helpers";

const id = () => crypto.randomUUID().slice(0, 8);

test("an agent generates a streamed AI draft based on help articles", async ({ browser }) => {
  const subject = `Double charge ${id()}`;
  const customer = await customerSendsTicket(
    browser,
    subject,
    "I was charged twice for my plan this month. Please refund the duplicate charge.",
  );
  const { page, context } = await agentOpensTicket(browser, subject);

  const panel = page.getByRole("region", { name: "AI draft" });
  await expect(panel.getByText("No draft yet.")).toBeVisible();
  await panel.getByRole("button", { name: "Generate AI draft" }).click();

  // After streaming, the stored draft is shown with its label and sources.
  await expect(panel.getByTestId("draft-body")).toContainText("[S1]");
  await expect(panel.getByText("Sample response")).toBeVisible();
  // The agent sees the tool calls the AI made.
  await expect(panel.getByRole("list", { name: "AI steps" })).toContainText(
    `Searched help articles for "${subject}"`,
  );
  // Several chunks of the same article can be sources ([S1], [S2]).
  await expect(
    panel
      .getByRole("list", { name: "Sources" })
      .getByRole("link", { name: "Refunds for duplicate or unexpected charges" })
      .first(),
  ).toBeVisible();
  await expect(panel.getByRole("button", { name: "Generate a new draft" })).toBeEnabled();

  // The customer does not see the draft.
  const draftText = await panel.getByTestId("draft-body").innerText();
  await customer.page.reload();
  await expect(customer.page.getByText(draftText.split("\n")[2] ?? draftText)).toHaveCount(0);

  await context.close();
  await customer.context.close();
});

test("without a matching article the draft says so and cites nothing", async ({ browser }) => {
  const subject = `Unrelated ${id()}`;
  const customer = await customerSendsTicket(
    browser,
    subject,
    "My cat enjoys jazz music on Sundays.",
  );
  const { page, context } = await agentOpensTicket(browser, subject);

  const panel = page.getByRole("region", { name: "AI draft" });
  await panel.getByRole("button", { name: "Generate AI draft" }).click();
  await expect(panel.getByTestId("draft-body")).toContainText("could not find a help article");
  await expect(panel.getByText("No matching help article")).toBeVisible();
  await expect(panel.getByRole("list", { name: "Sources" })).toHaveCount(0);

  await context.close();
  await customer.context.close();
});

test("the draft API refuses customers, visitors and other sites", async ({ browser, request }) => {
  const subject = `API check ${id()}`;
  const customer = await customerSendsTicket(browser, subject, "I was charged twice.");
  const ticketId = customer.path.split("/").at(-1)!;
  const url = `/api/agent/tickets/${ticketId}/draft`;

  expect((await request.post(url)).status()).toBe(401);
  expect((await customer.page.request.post(url)).status()).toBe(403);

  const { page, context } = await agentOpensTicket(browser, subject);
  const crossSite = await page.request.post(url, { headers: { Origin: "https://evil.example" } });
  expect(crossSite.status()).toBe(403);

  await context.close();
  await customer.context.close();
});

test("full flow: Approve, Edit and send, and Reject; the customer sees only approved text", async ({
  browser,
}) => {
  const subject = `Approval flow ${id()}`;
  const customer = await customerSendsTicket(
    browser,
    subject,
    "I forgot my password and cannot sign in. How do I reset my password?",
  );
  const { page, context } = await agentOpensTicket(browser, subject);
  const panel = page.getByRole("region", { name: "AI draft" });
  const conversation = page.getByRole("region", { name: "Conversation" });

  // 1. Reject: nothing reaches the customer.
  await panel.getByRole("button", { name: "Generate AI draft" }).click();
  const rejected = await panel.getByTestId("draft-body").innerText();
  await panel.getByRole("button", { name: "Reject" }).click();
  await expect(panel.getByText("No draft yet.")).toBeVisible();
  // The conversation starts with the customer's own request.
  await customer.page.reload();
  await expect(customer.page.getByTestId("message")).toHaveCount(1);
  await expect(customer.page.getByText(rejected.split("\n")[2])).toHaveCount(0);

  // 2. Edit and send: the customer sees the edited text, not the draft.
  await panel.getByRole("button", { name: "Generate AI draft" }).click();
  await expect(panel.getByTestId("draft-body")).toContainText("Support team");
  await panel.getByRole("button", { name: "Edit" }).click();
  const editor = panel.getByRole("form", { name: "Edit draft" });
  await editor.getByLabel("Edit the reply").fill("Use Forgot password on the sign-in page. — Alex");
  await editor.getByRole("button", { name: "Send edited reply" }).click();
  await expect(conversation.getByTestId("message").last()).toContainText("— Alex");
  await expect(panel.getByText("No draft yet.")).toBeVisible();

  // 3. Approve: the draft is sent unchanged.
  await panel.getByRole("button", { name: "Generate AI draft" }).click();
  const approved = await panel.getByTestId("draft-body").innerText();
  await panel.getByRole("button", { name: "Approve and send" }).click();
  await expect(conversation.getByTestId("message")).toHaveCount(3);

  await customer.page.reload();
  const seen = customer.page.getByTestId("message");
  await expect(seen).toHaveCount(3);
  await expect(seen.nth(1)).toContainText("Use Forgot password on the sign-in page. — Alex");
  await expect(seen.last()).toContainText(approved.split("\n")[0]);
  await expect(seen.last()).toContainText("Support team");
  expect(rejected.length).toBeGreaterThan(0);

  await context.close();
  await customer.context.close();
});
