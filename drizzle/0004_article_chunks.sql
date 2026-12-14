CREATE TABLE "article_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"article_id" uuid NOT NULL,
	"chunk_index" integer NOT NULL,
	"content" text NOT NULL,
	"embedding" vector(768),
	"embedding_model" text,
	"search_vector" "tsvector" GENERATED ALWAYS AS (to_tsvector('english', "article_chunks"."content")) STORED,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "article_chunks_embedding_has_model" CHECK (("article_chunks"."embedding" is null) = ("article_chunks"."embedding_model" is null))
);
--> statement-breakpoint
ALTER TABLE "article_chunks" ADD CONSTRAINT "article_chunks_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "article_chunks_article_index_idx" ON "article_chunks" USING btree ("article_id","chunk_index");--> statement-breakpoint
CREATE INDEX "article_chunks_embedding_idx" ON "article_chunks" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "article_chunks_search_idx" ON "article_chunks" USING gin ("search_vector");