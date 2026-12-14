import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, Notice, PageHeader } from "@/components/ui";
import { getDb } from "@/db";
import { listArticles } from "@/lib/articles/service";
import { currentActorWithRole } from "@/lib/current-actor";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Help articles" };

export default async function ArticlesPage({ searchParams }: PageProps<"/agent/articles">) {
  const actor = await currentActorWithRole("agent", "/agent/articles");
  const { deleted } = await searchParams;
  const articles = await listArticles(getDb(), actor);

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title="Help articles"
        description="AI draft replies are based only on these articles."
        actions={
          <Link href="/agent/articles/new" className="btn-primary">
            New article
          </Link>
        }
      />
      {deleted === "1" && <Notice tone="success">The article was deleted.</Notice>}
      {articles.length === 0 ? (
        <EmptyState title="No articles yet">
          Add an article so the AI has something to base its drafts on.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
          {articles.map((article) => (
            <li
              key={article.id}
              className="flex flex-col gap-1 p-4 sm:flex-row sm:justify-between"
              data-testid="article-item"
            >
              <Link href={`/agent/articles/${article.id}`} className="font-medium break-words">
                {article.title}
              </Link>
              <span className="text-sm text-muted">
                Updated {formatDateTime(article.updatedAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
