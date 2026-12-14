import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { currentActorWithRole } from "@/lib/current-actor";
import { createArticleAction } from "../actions";
import { ArticleForm } from "../article-form";

export const metadata: Metadata = { title: "New article" };

export default async function NewArticlePage() {
  await currentActorWithRole("agent", "/agent/articles/new");
  return (
    <section className="flex max-w-3xl flex-col gap-6">
      <p>
        <Link href="/agent/articles">← Help articles</Link>
      </p>
      <PageHeader title="New article" />
      <ArticleForm action={createArticleAction} submitLabel="Save article" />
    </section>
  );
}
