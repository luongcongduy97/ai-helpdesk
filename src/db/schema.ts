import { relations, type SQL, sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  date,
  index,
  jsonb,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

// The pgvector extension is enabled by the hand-written migration drizzle/0000_enable_pgvector.sql.

/** Longest text a customer (or anyone) may submit in one field. */
export const MAX_INPUT_LENGTH = 2000;
export const MAX_SUBJECT_LENGTH = 200;
/** Help articles are written by agents, not customers, so they may be longer. */
export const MAX_ARTICLE_LENGTH = 8000;

export const ROLES = ["customer", "agent"] as const;
export const CATEGORIES = ["billing", "bug", "feature_request", "account", "other"] as const;
export const PRIORITIES = ["low", "medium", "high"] as const;
export const STATUSES = ["open", "drafted", "answered", "closed"] as const;

export type Role = (typeof ROLES)[number];
export type Category = (typeof CATEGORIES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];

export const roleEnum = pgEnum("role", ROLES);
export const categoryEnum = pgEnum("ticket_category", CATEGORIES);
export const priorityEnum = pgEnum("ticket_priority", PRIORITIES);
export const statusEnum = pgEnum("ticket_status", STATUSES);

export const DRAFT_STATUSES = ["pending", "approved", "rejected"] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];
export const draftStatusEnum = pgEnum("draft_status", DRAFT_STATUSES);

const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull();

// ---------------------------------------------------------------------------
// Better Auth tables (plural names, see src/lib/auth.ts: usePlural)
// ---------------------------------------------------------------------------

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  role: roleEnum("role").default("customer").notNull(),
  /** Demo accounts cannot change their email or password. */
  isDemo: boolean("is_demo").default(false).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("accounts_user_id_idx").on(table.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

// ---------------------------------------------------------------------------
// Helpdesk tables
// ---------------------------------------------------------------------------

export const tickets = pgTable(
  "tickets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    customerId: text("customer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    /** Null until the ticket is classified (by AI or by an agent). */
    category: categoryEnum("category"),
    priority: priorityEnum("priority"),
    status: statusEnum("status").default("open").notNull(),
    summary: text("summary"),
    /** Set when AI classification failed and an agent must classify by hand. */
    needsTriage: boolean("needs_triage").default(false).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("tickets_customer_id_idx").on(table.customerId),
    index("tickets_status_idx").on(table.status),
    index("tickets_category_idx").on(table.category),
    check(
      "tickets_subject_length",
      sql`char_length(btrim(${table.subject})) between 1 and ${sql.raw(String(MAX_SUBJECT_LENGTH))}`,
    ),
    check(
      "tickets_body_length",
      sql`char_length(btrim(${table.body})) between 1 and ${sql.raw(String(MAX_INPUT_LENGTH))}`,
    ),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("messages_ticket_id_idx").on(table.ticketId),
    check(
      "messages_body_length",
      sql`char_length(btrim(${table.body})) between 1 and ${sql.raw(String(MAX_INPUT_LENGTH))}`,
    ),
  ],
);

export const articles = pgTable(
  "articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("articles_updated_at_idx").on(table.updatedAt),
    check(
      "articles_title_length",
      sql`char_length(btrim(${table.title})) between 1 and ${sql.raw(String(MAX_SUBJECT_LENGTH))}`,
    ),
    check(
      "articles_body_length",
      sql`char_length(btrim(${table.body})) between 1 and ${sql.raw(String(MAX_ARTICLE_LENGTH))}`,
    ),
  ],
);

/** Must match EMBEDDING_DIMENSIONS in src/lib/ai/provider.ts. */
export const EMBEDDING_DIMENSIONS = 768;

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

/**
 * Article text split for retrieval. `embedding` is null when the AI could not
 * embed it (no key, quota); full-text search (`search_vector`) still works.
 */
export const articleChunks = pgTable(
  "article_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    articleId: uuid("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
    /** The model that made `embedding`: vectors from different models cannot be compared. */
    embeddingModel: text("embedding_model"),
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      (): SQL => sql`to_tsvector('english', ${articleChunks.content})`,
    ),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("article_chunks_article_index_idx").on(table.articleId, table.chunkIndex),
    index("article_chunks_embedding_idx").using("hnsw", table.embedding.op("vector_cosine_ops")),
    index("article_chunks_search_idx").using("gin", table.searchVector),
    check(
      "article_chunks_embedding_has_model",
      sql`(${table.embedding} is null) = (${table.embeddingModel} is null)`,
    ),
  ],
);

/** One tool call the AI made while writing a draft, shown to the agent. */
export type DraftStep = { tool: string; input: Record<string, unknown>; summary: string };

/** A source the draft was based on, shown to the agent as [S1], [S2], ... */
export type DraftSource = { ref: string; articleId: string; chunkId: string; title: string };

/**
 * AI draft replies. Drafts are internal: customers only ever see the message
 * an agent sends after approving (or editing) a draft.
 */
export const aiDrafts = pgTable(
  "ai_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    sources: jsonb("sources").$type<DraftSource[]>().default([]).notNull(),
    steps: jsonb("steps").$type<DraftStep[]>().default([]).notNull(),
    status: draftStatusEnum("status").default("pending").notNull(),
    /** True when the text came from the sample (mock) model, not a real AI. */
    isSample: boolean("is_sample").default(false).notNull(),
    /** e.g. "gemini/gemini-3.5-flash-lite", "mock/mock-helpdesk-v1" or "none" (no source found). */
    model: text("model").notNull(),
    retrievalMode: text("retrieval_mode").notNull(),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    decidedById: text("decided_by_id").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    /** True when the agent changed the text before sending it. */
    edited: boolean("edited").default(false).notNull(),
    /** The customer-visible message created when the draft was approved. */
    sentMessageId: uuid("sent_message_id").references(() => messages.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("ai_drafts_ticket_idx").on(table.ticketId, table.createdAt),
    check(
      "ai_drafts_body_length",
      sql`char_length(${table.body}) between 1 and ${sql.raw(String(MAX_INPUT_LENGTH))}`,
    ),
  ],
);

/** AI calls per user per UTC day, for the daily limits. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    count: integer("count").default(0).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.day] }),
    index("ai_usage_day_idx").on(table.day),
    check("ai_usage_count_non_negative", sql`${table.count} >= 0`),
  ],
);

// ---------------------------------------------------------------------------
// Relations
// ---------------------------------------------------------------------------

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  accounts: many(accounts),
  tickets: many(tickets),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
}));

export const ticketsRelations = relations(tickets, ({ one, many }) => ({
  customer: one(users, { fields: [tickets.customerId], references: [users.id] }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  ticket: one(tickets, { fields: [messages.ticketId], references: [tickets.id] }),
  author: one(users, { fields: [messages.authorId], references: [users.id] }),
}));
