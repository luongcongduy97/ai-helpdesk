import { type Browser, expect, type Page, test } from "@playwright/test";
import { customerSendsTicket, signInAsDemo, signUpCustomer } from "./helpers";

/**
 * One check per protected route and role. Server actions are covered by
 * src/security/route-guards.test.ts and the service integration tests.
 */
type Fixture = { customerTicket: string; articlePath: string };

async function setup(browser: Browser): Promise<Fixture> {
  const subject = `Perm ${crypto.randomUUID().slice(0, 8)}`;
  const customer = await customerSendsTicket(browser, subject, "Who can see this?");
  const agentContext = await browser.newContext();
  const agent = await agentContext.newPage();
  await signInAsDemo(agent, "agent");
  await agent.goto("/agent/articles");
  await agent.getByRole("list").getByRole("link").first().click();
  await expect(agent).toHaveURL(/\/agent\/articles\/[0-9a-f-]{36}/);
  const articlePath = new URL(agent.url()).pathname;
  await agentContext.close();
  await customer.context.close();
  return { customerTicket: customer.path, articlePath };
}

const agentPaths = (f: Fixture) => [
  "/agent",
  `/agent${f.customerTicket}`,
  "/agent/articles",
  "/agent/articles/new",
  f.articlePath,
];
const customerPaths = (f: Fixture) => ["/tickets", "/tickets/new", f.customerTicket];

async function expectHeading(page: Page, path: string, heading: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { name: heading }), path).toBeVisible();
}

test.describe("permissions per route", () => {
  let fixture: Fixture;
  test.beforeAll(async ({ browser }) => {
    fixture = await setup(browser);
  });

  test("signed out: every protected page sends you to sign in", async ({ page }) => {
    for (const path of [...agentPaths(fixture), ...customerPaths(fixture)]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(
        new RegExp(`/sign-in\\?next=${encodeURIComponent(path)}$`),
      );
    }
  });

  test("customer: agent pages are denied; another customer's ticket is not found", async ({
    page,
  }) => {
    await signUpCustomer(page, "Other Customer");
    for (const path of agentPaths(fixture)) await expectHeading(page, path, "Access denied");
    await expectHeading(page, fixture.customerTicket, "Page not found");
    await expectHeading(page, "/tickets/not-a-uuid", "Page not found");
  });

  test("agent: customer pages are denied; agent pages open", async ({ page }) => {
    await signInAsDemo(page, "agent");
    for (const path of customerPaths(fixture)) await expectHeading(page, path, "Access denied");
    await expectHeading(
      page,
      "/agent/tickets/00000000-0000-4000-8000-000000000000",
      "Page not found",
    );
    await expectHeading(page, "/agent/articles", "Help articles");
  });

  test("draft API: 401 signed out, 403 for customers and other sites, 404 for unknown tickets", async ({
    page,
    request,
  }) => {
    const ticketId = fixture.customerTicket.split("/").pop();
    const url = `/api/agent/tickets/${ticketId}/draft`;
    expect((await request.post(url)).status()).toBe(401);
    await signUpCustomer(page, "Api Customer");
    expect((await page.request.post(url)).status()).toBe(403);
    expect((await page.request.get(url)).status()).toBe(405);
    await signInAsDemo(page, "agent");
    const unknown = "/api/agent/tickets/00000000-0000-4000-8000-000000000000/draft";
    expect((await page.request.post(unknown)).status()).toBe(404);
    const crossSite = await page.request.post(url, { headers: { origin: "https://evil.example" } });
    expect(crossSite.status()).toBe(403);
  });
});
