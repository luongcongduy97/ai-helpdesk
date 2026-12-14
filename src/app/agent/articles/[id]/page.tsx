import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice, PageHeader } from "@/components/ui";
import { getDb } from "@/db";
import { getArticle } from "@/lib/articles/service";
import { currentActorWithRole } from "@/lib/current-actor";
import { deleteArticleAction, updateArticleAction } from "../actions";
import { ArticleForm } from "../article-form";
import { DeleteArticleButton } from "./delete-article-button";

export const metadata: Metadata = { title: "Edit article" };

export default async function EditArticlePage({
  params,
  searchParams,
}: PageProps<"/agent/articles/[id]">) {
  const { id } = await params;
  const actor = await currentActorWithRole("agent", `/agent/articles/${id}`);
  const article = await getArticle(getDb(), actor, id);
  if (!article) notFound();
  const { saved, index } = await searchParams;

  return (
    <section className="flex max-w-3xl flex-col gap-6">
      <p>
        <Link href="/agent/articles">← Help articles</Link>
      </p>
      <PageHeader title="Edit article" />
      {saved === "1" && <Notice tone="success">The article was saved.</Notice>}
      {saved === "1" && index && (
        <Notice tone="warning">
          The AI could not index this article
          {index === "limit_reached" ? " because today's AI limit is reached" : ""}, so it is found
          by text search only. Run <code>pnpm db:reembed</code> later to add it to the AI search.
        </Notice>
      )}
      <ArticleForm
        action={updateArticleAction.bind(null, article.id)}
        initial={{ title: article.title, body: article.body }}
        submitLabel="Save changes"
      />
      <DeleteArticleButton action={deleteArticleAction.bind(null, article.id)} />
    </section>
  );
}
