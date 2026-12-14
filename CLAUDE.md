# CLAUDE.md

@AGENTS.md

Project: **AI Helpdesk** (see `docs/PLAN.md` for the full plan, `docs/PROGRESS.md` for the log).

## Local-only files: `docs/` never goes to GitHub

- `docs/` (plan, progress log, study notes, portfolio drafts) stays on this machine only. It is listed in `.gitignore`; never `git add -f` anything under it.
- Before every push, check: `git ls-files docs` prints nothing, `git log --all --oneline -- docs` prints nothing, and no key or `.env*` file other than `.env.example` is tracked.
- Images used by the README go in `public/screenshots/`, not `docs/`.

## Git

- Commit on this machine for every task. Push to `origin main` after every task commit and check that CI is green.
- No AI attribution: never add `Co-Authored-By` trailers or "Generated with" lines to commits or pull requests.

## How to work

- Work through `docs/PLAN.md` in order. In a new session, read `docs/PROGRESS.md` and continue with the first unticked task.
- Stop only when: the user must do something (accounts, keys) and work cannot continue; a step could cost money; real data would be deleted or git history rewritten; an error survives 3 different fix attempts.
- Missing account or key: keep going with `AI_PROVIDER=mock` and record it in `docs/PROGRESS.md`.
- Read the official docs for the installed version before using a library (Next.js docs are in `node_modules/next/dist/docs/`). Do not rely on memory.
- Talk to the user in Vietnamese. Everything in the repo is English, except `docs/notes/` (Vietnamese).

## Definition of done (every task)

1. The code runs.
2. New behaviour has tests (unit/integration, E2E for main flows). Docs/config-only tasks: record how they were verified.
3. `pnpm lint && pnpm typecheck && pnpm test` pass.
4. `README.md` matches the current state.
5. Tick the task in `docs/PLAN.md`; add to `docs/PROGRESS.md` what was done and how to check it by hand.
6. One Conventional Commit with the task ID, e.g. `feat(tickets): add create form (T2.1)`.

Never tick a task while a test fails. Never delete or skip a test to make it pass.
End of each phase: write `docs/notes/phase-N.md` in Vietnamese (what, why, key files, verification checklist, 5 Q&A for clients).

## Hard constraints

### Zero running cost

- No service that needs a bank card or billing. If a step asks for payment, stop and report.
- Call Gemini directly through `@ai-sdk/google` provider instances. **Never** pass a model as a string (`"google/..."`), which routes through the Vercel AI Gateway.
- Model names come from `GEMINI_MODEL` and `GEMINI_EMBEDDING_MODEL` (a free-tier Flash-Lite model).
- No email sending. Use the `*.vercel.app` domain. Personal, non-commercial demo (Vercel Hobby).

### Security

- Keys only in `.env.local` (git-ignored) and hosting env vars. `.env.example` has placeholders.
- Never put a key in code, logs, tests, README or git history.
- Fake data only; the UI says "Do not enter real personal data". No code or data from any company or client.
- Customer input is untrusted: check permissions on the server for every action; limit input to 2,000 characters.

### Honesty

- README has "How it was built": built with Claude Code, reviewed by the author.
- Publish accuracy/speed numbers only after measuring them.

## AI layer

- One interface selected by `AI_PROVIDER`: `mock` (tests, CI, no key; UI label "Sample response"), `gemini`, later `ollama`.
- On Gemini failure or quota: tell the user, use a labelled sample response, fall back to PostgreSQL full-text search.
- Embeddings: `outputDimensionality: 768`, `vector(768)` column, store the model name per vector, `pnpm db:reembed`.
- Tests never call a real AI: use the mock models from `ai/test`.
