# AI Helpdesk

A support desk where AI classifies customer requests and drafts replies from help articles, and a human agent approves every answer before the customer sees it.

> Demo project with fake data only. Do not enter real personal data.

## Requirements

- Node.js 24 or later (LTS)
- pnpm 10 or later
- Docker Desktop (for the local PostgreSQL database)

## Run locally

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000.

## Scripts

| Command          | What it does                                |
| ---------------- | ------------------------------------------- |
| `pnpm dev`       | Start the development server                |
| `pnpm build`     | Production build                            |
| `pnpm lint`      | ESLint                                      |
| `pnpm typecheck` | Generate route types and run `tsc --noEmit` |
| `pnpm test`      | Unit and integration tests (Vitest)         |
| `pnpm test:e2e`  | End-to-end tests (Playwright)               |
| `pnpm format`    | Format with Prettier                        |
