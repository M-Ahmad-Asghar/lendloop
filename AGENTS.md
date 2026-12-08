<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## LendLoop: working in this repo

- **Verify:** `npm run verify` (typecheck app + `convex/`, zero-warning lint, Vitest + convex-test, production build). `npm run check` skips the build.
- **No live services needed for tests:** convex-test runs Convex functions in memory; the rate limiter is mocked in `tests/convex/setup.ts`. `convex/_generated` is committed.

Invariants that the code relies on:

- Every client-callable Convex function uses `authedQuery`/`authedMutation`/`adminQuery`/`adminMutation` from `convex/lib/functions.ts`. Exceptions: `tools.publicList` (keeps its `returns` validator) and `users.ensure`/`users.me` (caller's own row). A new public function must be added to `tests/convex/authzMatrix.test.ts`, or its guard test fails.
- Identity, role, owner and status never come from arguments. Mutations take intents (`decide({ decision })`).
- Loan status changes only through `nextStatus` in `convex/lib/loanStateMachine.ts`, and every loan patch calls `recordTransition` (`convex/lib/outbox.ts`) in the same mutation: timeline row + outbox row + scheduled delivery, one transaction.
- n8n → Convex writes are `internalMutation`s reached only through `convex/http.ts` after HMAC verification (`convex/lib/hmac.ts`, canonical string `v1.{eventId}.{eventType}.{timestamp}.{rawBody}`). The same format is duplicated in the n8n Code nodes: change both together.
- Dates are UTC `YYYY-MM-DD`. Date-dependent queries take `today` as an argument (clamped by `resolveToday`); never read the clock inside a query.
- In `convex/`, read config through the typed `env` from `./_generated/server`, never `process.env` (lint enforces it).
- Shared limits live in `LIMITS` (`convex/lib/validators.ts`, re-exported to the UI by `src/lib/catalog.ts`).

Decisions and their reasons: `docs/adr/`. Production gaps: `PRODUCTION.md`.
