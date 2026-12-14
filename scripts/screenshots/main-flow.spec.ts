import { expect, test } from "@playwright/test";
import { customerSendsTicket, signInAsDemo } from "../../e2e/helpers";

const OUT = "public/screenshots";
// Hide the Next.js dev tools button from the images.
const HIDE_DEV_TOOLS = "nextjs-portal { display: none !important; }";

test("main flow", async ({ browser }) => {
  const subject = "Charged twice this month";
  const customer = await customerSendsTicket(
    browser,
    subject,
    "Hi, I was charged twice for my Team plan this month. Can you refund the duplicate charge?",
  );
  await customer.page.addStyleTag({ content: HIDE_DEV_TOOLS });
  await customer.page.screenshot({ path: `${OUT}/1-customer-ticket.png` });

  // Open by URL: the local database may hold older tickets with the same subject.
  const page = await (await browser.newContext()).newPage();
  await signInAsDemo(page, "agent");
  await page.goto(`/agent${customer.path}`);
  await page.addStyleTag({ content: HIDE_DEV_TOOLS });
  const panel = page.getByRole("region", { name: "AI draft" });
  await panel.getByRole("button", { name: "Generate AI draft" }).click();
  await expect(panel.getByTestId("draft-body")).toContainText("[S1]");
  await panel.scrollIntoViewIfNeeded();
  await panel.screenshot({ path: `${OUT}/2-agent-draft.png` });

  await panel.getByRole("button", { name: "Approve and send" }).click();
  await expect(panel.getByText("No draft yet.")).toBeVisible();

  await customer.page.reload();
  await expect(customer.page.getByText("Support team").last()).toBeVisible();
  await customer.page.addStyleTag({ content: HIDE_DEV_TOOLS });
  await customer.page.screenshot({ path: `${OUT}/3-customer-answer.png`, fullPage: true });
});
