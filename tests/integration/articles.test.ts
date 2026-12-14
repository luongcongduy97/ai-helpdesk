import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { articles, MAX_ARTICLE_LENGTH } from "@/db/schema";
import {
  createArticle,
  deleteArticle,
  getArticle,
  listArticles,
  updateArticle,
} from "@/lib/articles/service";
import { AuthorizationError } from "@/lib/errors";
import { closeTestDb, createUser, expectPgError, resetDb, testDb } from "./helpers";

beforeEach(resetDb);
afterAll(closeTestDb);

const input = { title: "Refund policy", body: "Refunds take 5 business days." };

describe("help articles", () => {
  it("agents can create, read, update and delete articles", async () => {
    const agent = await createUser({ role: "agent" });
    const created = await createArticle(testDb(), agent, input);
    if (!created.ok) throw new Error("create failed");

    expect(await listArticles(testDb(), agent)).toEqual([
      expect.objectContaining({ id: created.articleId, title: "Refund policy" }),
    ]);

    const updated = await updateArticle(testDb(), agent, created.articleId, {
      title: "  Refunds  ",
      body: "Refunds take 3 business days.",
    });
    expect(updated.ok).toBe(true);
    expect(await getArticle(testDb(), agent, created.articleId)).toMatchObject({
      title: "Refunds",
      body: "Refunds take 3 business days.",
    });

    expect(await deleteArticle(testDb(), agent, created.articleId)).toEqual({ ok: true });
    expect(await getArticle(testDb(), agent, created.articleId)).toBeNull();
  });

  it("customers cannot read or change articles", async () => {
    const agent = await createUser({ role: "agent" });
    const customer = await createUser();
    const created = await createArticle(testDb(), agent, input);
    if (!created.ok) throw new Error("create failed");
    const id = created.articleId;

    await expect(listArticles(testDb(), customer)).rejects.toThrow(AuthorizationError);
    await expect(getArticle(testDb(), customer, id)).rejects.toThrow(AuthorizationError);
    await expect(createArticle(testDb(), customer, input)).rejects.toThrow(AuthorizationError);
    await expect(updateArticle(testDb(), customer, id, input)).rejects.toThrow(AuthorizationError);
    await expect(deleteArticle(testDb(), customer, id)).rejects.toThrow(AuthorizationError);

    const [row] = await testDb().select().from(articles).where(eq(articles.id, id));
    expect(row.title).toBe("Refund policy");
  });

  it("validates input and limits its length", async () => {
    const agent = await createUser({ role: "agent" });
    const empty = await createArticle(testDb(), agent, { title: " ", body: "" });
    expect(empty).toEqual({
      ok: false,
      fieldErrors: { title: ["Enter a title."], body: ["Write the article."] },
    });
    const long = await createArticle(testDb(), agent, {
      title: "Long",
      body: "x".repeat(MAX_ARTICLE_LENGTH + 1),
    });
    expect(long.ok).toBe(false);
    await expectPgError(
      testDb()
        .insert(articles)
        .values({ title: "Long", body: "x".repeat(MAX_ARTICLE_LENGTH + 1) }),
      "23514",
    );
  });

  it("reports unknown and malformed ids as not found", async () => {
    const agent = await createUser({ role: "agent" });
    expect(await getArticle(testDb(), agent, "not-a-uuid")).toBeNull();
    expect(
      await updateArticle(testDb(), agent, "00000000-0000-4000-8000-000000000000", input),
    ).toEqual({ ok: false, notFound: true });
    expect(await deleteArticle(testDb(), agent, "not-a-uuid")).toEqual({ ok: false });
  });
});
