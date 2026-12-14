import { expect, test } from "@playwright/test";
import { signInAsDemo, signUpCustomer } from "./helpers";

test("an agent creates, edits and deletes a help article", async ({ page }) => {
  // Random, so parallel runs (desktop and mobile) never share a title.
  const title = `Test article ${crypto.randomUUID().slice(0, 8)}`;
  await signInAsDemo(page, "agent");
  await page
    .getByRole("navigation", { name: "Account" })
    .getByRole("link", { name: "Articles" })
    .click();
  await expect(page.getByRole("heading", { name: "Help articles" })).toBeVisible();
  await expect(page.getByTestId("article-item").first()).toBeVisible();

  await page.getByRole("link", { name: "New article" }).click();
  const form = page.getByRole("form", { name: "Article" });
  await form.getByRole("button", { name: "Save article" }).click();
  await expect(form.getByText("Enter a title.")).toBeVisible();

  await form.getByLabel("Title").fill(title);
  await form.getByLabel("Article text").fill("Fake policy text for the test.");
  await form.getByRole("button", { name: "Save article" }).click();
  await expect(page.getByText("The article was saved.")).toBeVisible();

  const editForm = page.getByRole("form", { name: "Article" });
  await editForm.getByLabel("Title").fill(`${title} (edited)`);
  await editForm.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("form", { name: "Article" }).getByLabel("Title")).toHaveValue(
    `${title} (edited)`,
  );

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete article" }).click();
  await expect(page.getByText("The article was deleted.")).toBeVisible();
  await expect(page.getByRole("link", { name: `${title} (edited)` })).toHaveCount(0);
});

test("customers cannot open the article pages", async ({ page }) => {
  await signUpCustomer(page);
  await page.goto("/agent/articles");
  await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
  await page.goto("/agent/articles/new");
  await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
});
