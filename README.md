# LendLoop

**A neighbourhood tool-lending board.** List the drill you use twice a year, borrow the ladder you need once. Neighbours ask for dates, owners say yes or "not this time", and LendLoop keeps track of who has what until it comes back.

Built with Next.js 16 (App Router) · Clerk · Convex · n8n · TypeScript.

> **Live demo:** https://lendloop-bice.vercel.app · sign up with any email (Clerk development instance, so a verification code is sent). The board is pre-filled with synthetic neighbours and tools, so you can request a loan straight away. New accounts are ordinary users; admin is granted only through the `ADMIN_EMAILS` allowlist (a demo admin login is in the submission email).
>
> **Stack in production:** Vercel (Next.js) · Convex cloud (`expert-malamute-435`, US East) · Clerk · n8n Cloud (all three workflows published; secrets live in n8n *Variables*, not in the workflow JSON).
>
> **Network note:** Convex cloud is served through Cloudflare with Encrypted Client Hello (ECH), which a few networks block. If the page loads but the tools never appear, try another network.

### Where to look, by review criterion

| Criterion | Start here | Proof |
|---|---|---|
| Code structure | [`convex/lib/functions.ts`](convex/lib/functions.ts) (auth wrappers), [`convex/lib/loanStateMachine.ts`](convex/lib/loanStateMachine.ts) (all transitions), [Key files](#key-files) | `npm run verify` (typecheck, zero-warning lint, tests, build), also in CI |
| Security | [Security](#security), [`convex/lib/hmac.ts`](convex/lib/hmac.ts), [`convex/http.ts`](convex/http.ts), ADRs [0002](docs/adr/0002-role-source.md), [0004](docs/adr/0004-notification-payload-minimisation.md) | [`authzMatrix.test.ts`](tests/convex/authzMatrix.test.ts) calls every public function as anonymous and non-admin; [`http.test.ts`](tests/convex/http.test.ts), [`hmac.test.ts`](tests/convex/hmac.test.ts) |
| UX and practicality | [UX and accessibility](#ux-and-accessibility), screens in [`docs/design`](docs/design) | Live demo; loading, empty and error states on every route |
| n8n integration | [Reliability](#reliability-convex--n8n), [`n8n/README.md`](n8n/README.md) (incl. a failure-path walkthrough), ADRs [0001](docs/adr/0001-transactional-outbox.md), [0005](docs/adr/0005-dates-overdue-and-reminder-ownership.md) | [`outbox.test.ts`](tests/convex/outbox.test.ts) (retries, give-up, recovery), Admin → Automation |
| Documentation | This README, [`PRODUCTION.md`](PRODUCTION.md), [Known limitations](#known-limitations) | |

### Run it locally (short version)

Needs Node 22+, Docker, and a Clerk app (keys in `.env.local`, Clerk setup in [Quick start](#quick-start-fresh-clone)).

```bash
# App + database
npm ci
npx convex dev                                    # terminal 1: Convex, keep running
npm run dev                                       # terminal 2: http://localhost:3000
npx convex run seed:run '{"forEmail":"you@example.com"}'   # after you sign up: demo data

# n8n (Docker)
cp n8n/.env.example n8n/.env                      # fill secrets (openssl rand -hex 32) and
                                                  # LENDLOOP_CONVEX_SITE_URL (cloud .convex.site URL,
                                                  # or http://host.docker.internal:3211 for a local backend)
docker compose -f n8n/docker-compose.yml up -d    # http://localhost:5678
docker compose -f n8n/docker-compose.yml exec n8n n8n import:workflow --separate --input=/workflows
npx convex env set N8N_WEBHOOK_URL http://localhost:5678/webhook/lendloop-events   # local Convex backend only;
                                                  # a cloud deployment can't reach localhost: use a tunnel or n8n Cloud
npx convex env set N8N_OUTBOUND_SECRET <LENDLOOP_OUTBOUND_SECRET from n8n/.env>
npx convex env set N8N_INBOUND_SECRET  <LENDLOOP_INBOUND_SECRET from n8n/.env>

npm run verify                                    # typecheck + lint + tests + build (what CI runs)
```

Then in n8n: set **LendLoop · Error handler** as the error workflow of the other two and publish all three ([details](n8n/README.md)). The app works without n8n; events wait in the outbox (Admin → Automation).

---

## Contents

1. [What it does](#what-it-does)
2. [Quick start (fresh clone)](#quick-start-fresh-clone)
3. [Environment variables](#environment-variables)
4. [Architecture](#architecture)
5. [Data model](#data-model)
6. [Loan state machine](#loan-state-machine)
7. [Security](#security)
8. [Reliability: Convex ↔ n8n](#reliability-convex--n8n)
9. [UX and accessibility](#ux-and-accessibility)
10. [Testing](#testing)
11. [Key files](#key-files)
12. [Decisions and scope](#decisions-and-scope)
13. [AI usage](#ai-usage)

---

## What it does

| Who | Can |
|---|---|
| **Anyone** | See the public catalogue on the landing page: tool name, category, available now or not. Nothing else. |
| **Signed-in neighbour** | Browse and search tools, see a 14-day availability strip and booked dates, request a date range (max 14 days, up to 90 days ahead), cancel their own request, list / edit / remove their own tools. |
| **Owner** | Answer requests (approve, or decline with an optional note), see clashes before approving, mark loans returned, see their lending and borrowing in one place. |
| **Admin** (email allowlist) | See all loans, the automation outbox (with retry), n8n workflow errors and reminders, remove a listing with a reason, mark a neighbour as **Trusted Lender**. |
| **n8n** | Receives a signed event for every loan change and sends the notification (a logged mock by default; an SMTP node is included to wire in); every day at 09:00 UTC it fetches overdue loans and sends reminders; both write results back to Convex, signed and idempotent. |

"Current" and "overdue" are **derived** from dates in UTC, never stored, so they can't go stale. Queries that depend on the date take today as an argument from the browser (clamped to ±1 day of the server clock), because Convex caches query results until data changes and time isn't data; an open page re-runs them at UTC midnight. A loan that's overdue keeps the tool blocked until it's marked returned.

## Quick start (fresh clone)

Requirements: Node 22+, a free Clerk account, a free Convex account (or `CONVEX_AGENT_MODE=anonymous` for a local backend), and n8n (Docker or n8n Cloud) for the automation part.

```bash
git clone <repo> && cd lendloop
npm ci
npx convex dev            # creates the deployment, writes .env.local, keep it running
```

**Clerk** (dashboard → create an application):

1. Copy the publishable and secret keys into `.env.local` (see `.env.example`).
2. *Integrations → Convex* → activate. Copy the **Frontend API URL**.
3. *Sessions → Customize session token*: keep `"aud": "convex"` and add the claims LendLoop reads (the integration only adds `aud`):
   ```json
   {
     "aud": "convex",
     "email": "{{user.primary_email_address}}",
     "email_verified": "{{user.email_verified}}",
     "given_name": "{{user.first_name}}",
     "name": "{{user.full_name}}"
   }
   ```
   Without `email`, sign-in stops at "Your sign-in didn't include an email address".
4. Tell Convex who issues tokens and who is admin:
   ```bash
   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev
   npx convex env set ADMIN_EMAILS you@example.com
   ```

```bash
npm run dev               # http://localhost:3000
```

Sign up, then fill the board with synthetic neighbours, tools and loans in every state (your account gets incoming requests, a clash, a current loan and an overdue one):

```bash
npx convex run seed:run '{"forEmail":"you@example.com"}'
```

**n8n**: see [`n8n/README.md`](n8n/README.md) (import, credentials, `N8N_ENCRYPTION_KEY`, activation, a two-minute end-to-end check). The app works without n8n: events wait in the outbox and are visible in Admin → Automation.

```bash
npm run check             # typecheck + lint + tests
npm run verify            # the same plus a production build (what CI runs)
```

## Environment variables

| Name | Where | Required | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` / Vercel | yes | Convex client URL (written by `convex dev`) |
| `NEXT_PUBLIC_CONVEX_SITE_URL` | `.env.local` | reference | HTTP actions origin (`*.convex.site`). The app doesn't read it; copy it into n8n's `LENDLOOP_CONVEX_SITE_URL` |
| `CONVEX_DEPLOYMENT` | `.env.local` | dev | Written by `convex dev` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` / Vercel | yes | Clerk, public by design |
| `CLERK_SECRET_KEY` | `.env.local` / Vercel | yes | Clerk server key, **secret** |
| `NEXT_PUBLIC_CLERK_FRONTEND_API` | `.env.local` / Vercel | no | Tightens the CSP to your Clerk host |
| `NEXT_PUBLIC_CLERK_KEYLESS_DISABLED` | `.env.local` | recommended | Stops Clerk creating a throwaway keyless app |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | yes | Verifies Clerk JWTs (`auth.config.ts`) |
| `ADMIN_EMAILS` | Convex env | no | Comma-separated admin allowlist |
| `N8N_WEBHOOK_URL` | Convex env | for automation | WF1 webhook URL |
| `N8N_OUTBOUND_SECRET` | Convex env | for automation | Signs Convex → n8n |
| `N8N_INBOUND_SECRET` | Convex env | for automation | Verifies n8n → Convex |
| `N8N_INBOUND_SECRET_PREVIOUS` | Convex env | no | Accepted during rotation |

Convex variables are typed (`convex/convex.config.ts`) and read through `env`, never `process.env` (lint-enforced). n8n's side is listed in [`n8n/README.md`](n8n/README.md). No secret is `NEXT_PUBLIC_*`, in git, or in the workflow exports.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js App Router<br/>Server shell + client leaves]
  end
  Clerk[(Clerk<br/>identity)]
  subgraph Convex
    Q[Queries / mutations<br/>authed wrappers]
    SM[Loan state machine]
    OB[(automationEvents<br/>outbox)]
    D[deliver action<br/>backoff 30s·2ⁿ, max 5]
    H[HTTP actions<br/>/n8n/*  HMAC verify]
    C[cron: recover stranded<br/>every 5 min]
  end
  subgraph n8n
    W1[WF1 loan event<br/>notification]
    W2[WF2 daily 09:00 UTC<br/>overdue reminders]
    W3[WF3 error handler]
  end

  UI -- sign in --> Clerk
  UI -- JWT --> Q
  Q --> SM
  SM -- same transaction --> OB
  OB --> D
  C --> D
  D -- signed POST --> W1
  W1 -- signed notification.result --> H
  W2 -- signed GET overdue --> H
  W2 -- signed reminder.recorded --> H
  W1 & W2 -. on failure .-> W3
  W3 -- signed workflow.error --> H
```

**Why this shape:** the loan change, its timeline entry and its outbox row are written in **one Convex mutation**, so there is never a loan change without a notification event or the other way round. Delivery happens afterwards, from the outbox, with retries ([ADR 0001](docs/adr/0001-transactional-outbox.md)). n8n owns the scheduled reminders; Convex only owns the safety-net cron ([ADR 0005](docs/adr/0005-dates-overdue-and-reminder-ownership.md)).

**Rendering:** pages are a static/partially prerendered shell (`cacheComponents`) with client components only where there is interaction or live data (Convex subscriptions). The public page's only data is the catalogue query; the Clerk and Convex providers wrap every page, but a signed-out visitor gets no user data.

## Data model

| Table | Key fields | Indexes |
|---|---|---|
| `users` | `clerkId`, `email`, `firstName`, `role` (`user`/`admin`), `isTrustedLender` | `by_clerkId`, `by_email` |
| `tools` | `refNo` (LL-0042), `ownerId`, `name`, `category`, `condition`, `description`, `status` (`active`/`removed`), `removedReason` | `by_refNo`, `by_status`, `by_status_category`, `by_owner_status`, search `search_name` |
| `loans` | `toolId`, `ownerId`, `borrowerId`, `startDate`, `endDate` (UTC `YYYY-MM-DD`), `status`, `message`, `declineNote`, `decidedAt`, `returnedAt`, `lastReminderAt` | `by_tool_status`, `by_owner`, `by_owner_status`, `by_borrower`, `by_borrower_status`, `by_status_endDate` |
| `loanEvents` | `loanId`, `type`, `actorId`, `at`, `note` (append-only timeline) | `by_loan` |
| `automationEvents` | `eventId`, `type`, `payload`, `status` (`pending`/`delivered`/`failed`), `attempts`, `nextAttemptAt`, `lastError`, `notifiedAt` | `by_eventId`, `by_status_nextAttemptAt` |
| `inboundEvents` | `eventId`, `payloadHash` (delivery dedupe for n8n → Convex) | `by_eventId` |
| `reminders` | `idempotencyKey` = `reminder:{loanId}:{date}:{channel}`, `payloadHash`, `status` | `by_key` |
| `workflowErrors` | `workflow`, `executionId`, `node`, `message` | `by_at` |

Every query uses an index and a bound (`take(n)`/pagination); there are no `.filter` scans. Removing a tool is a **soft delete**: loan history stays intact.

## Loan state machine

One file, [`convex/lib/loanStateMachine.ts`](convex/lib/loanStateMachine.ts). Mutations take **intents** (`decide({loanId, decision: "approve"})`), never a target status. Anything not on this diagram throws `INVALID_TRANSITION` (or `ALREADY_DECIDED`).

```mermaid
stateDiagram-v2
  [*] --> requested: borrower requests dates
  requested --> approved: owner approves<br/>(no overlap, checked in the same mutation)
  requested --> declined: owner declines (optional note)
  requested --> cancelled: borrower cancels / tool removed
  approved --> cancelled: borrower cancels before start
  approved --> returned: owner marks returned (after start)
  approved --> approved: derived: upcoming → current → overdue
  declined --> [*]
  cancelled --> [*]
  returned --> [*]
```

**No double booking:** the overlap check and the status change run inside the same Convex mutation. Convex mutations are serializable transactions, so two approvals for overlapping dates can't both commit: one retries, sees the other, and fails with `DATE_CONFLICT`. A test fires both approvals at once and checks exactly one wins (convex-test runs them one after another, so it proves the check, while Convex's OCC guarantees the isolation in production).

## Security

**Authorization lives on the server.** Every public Convex function goes through `authedQuery` / `authedMutation` / `adminQuery` / `adminMutation` ([`convex/lib/functions.ts`](convex/lib/functions.ts)), built with convex-helpers custom functions. The only exceptions are `tools.publicList` (anonymous, field-whitelisted) and `users.ensure`/`users.me` (create or read *your own* row). The identity is the verified Clerk subject, mapped to exactly one `users` row; a missing row throws.

**Roles:** `users.role` is assigned server-side from `ADMIN_EMAILS` on every `ensure`, and only for a **verified** email. Every admin call also re-checks the live identity against the allowlist, so removing an email revokes admin on the very next call, even from a client that never refreshes its row ([ADR 0002](docs/adr/0002-role-source.md)). The client never sends `ownerId`, `role`, `status` or `isTrustedLender`.

### Field visibility (data minimisation)

| Data | Anonymous | Signed-in neighbour | Owner / borrower of that loan | Admin | n8n |
|---|---|---|---|---|---|
| Tool name, category, available now | ✓ | ✓ | ✓ | ✓ | name only |
| Description, condition, booked dates | | ✓ | ✓ | ✓ | |
| Owner first name, Trusted badge | | ✓ | ✓ | ✓ | |
| Loan dates, message, decline note | | | ✓ | ✓ | dates only |
| Other party's first name | | | ✓ | ✓ | recipient only |
| Email address | | | | ✓ (users tab) | recipient only |
| Clerk ID, internal IDs of others | | | | | |

`tools.publicList` has a `returns:` validator for exactly `{id, name, category, isAvailableNow}`, and a test asserts the keys. Notification payloads carry only the recipient's email and first name, the tool name and the loan dates ([ADR 0004](docs/adr/0004-notification-payload-minimisation.md)).

### Threats (STRIDE-lite)

| Threat | Example | Mitigation |
|---|---|---|
| **Spoofing** | Forged n8n call writes a fake reminder | HMAC-SHA256 over `v1.{eventId}.{eventType}.{timestamp}.{rawBody}`, separate secrets per direction, constant-time compare |
| **Tampering** | Client sends `status: "approved"` or another `ownerId` | Intent-only mutation args; ownership and state checked server-side; validators on every arg |
| **Repudiation** | "I never approved that" | Append-only `loanEvents` timeline with actor and time |
| **Information disclosure** | Scraping emails from the catalogue | Field whitelist + `returns` validator; first names only between neighbours; minimal n8n payload |
| **Denial of service** | Spamming requests or listings | `@convex-dev/rate-limiter` on `loans.request`, `tools.create`, `loans.decide`; inbound bodies capped at 10 KB |
| **Elevation of privilege** | Member calls an admin function | `adminQuery`/`adminMutation`; role derived from the server allowlist; covered by the authz matrix test |
| **Replay** | Re-sending a captured signed request | ±300 s timestamp window + `eventId` dedupe (`inboundEvents`) for every write. The one signed GET (overdue list) is read-only and not deduped, so a captured request could be replayed within its 300 s window |

**Headers:** CSP (Convex + Clerk origins only, `frame-ancestors 'none'`), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS, no `X-Powered-By` ([`next.config.ts`](next.config.ts)). The CSP allows `'unsafe-inline'` scripts instead of nonces so pages can stay statically prerendered: the trade-off is in [ADR 0003](docs/adr/0003-csp-and-rendering.md). User text is always rendered as text, never HTML.

## Reliability: Convex ↔ n8n

| Concern | How |
|---|---|
| Lost events | Outbox row written in the same mutation as the loan change |
| n8n slow or down | `deliver` action: 10 s timeout, retries at 30 s, 60 s, 120 s, 240 s (5 attempts), then `failed` with `lastError` |
| Bad request | Only 400, 413, 415 and 422 are permanent (the payload can never be accepted). 401/403/404 are retried: n8n answers 404 while a workflow is unpublished and 401 mid secret rotation |
| Crash / deploy mid-delivery | Cron every 5 min re-enqueues `pending` events stuck for 10+ min |
| Duplicate delivery | n8n dedupes on `eventId`; Convex dedupes inbound on `eventId` + payload hash |
| Duplicate reminders | Business key `reminder:{loanId}:{YYYY-MM-DD}:email`; same key + same payload → 200, different payload → **409** and flagged |
| Write-back succeeds? | Convex answers 2xx only after the mutation commits |
| Failures visible | Admin → Automation (pending / delivered / failed, retry button, workflow errors, reminders) and in each loan's timeline |

### What if n8n is down?

Nothing breaks for users. Loans are approved, declined and returned as normal; each change leaves a `pending` outbox row. Delivery retries with backoff for about 7.5 minutes and then marks the event `failed` with the reason. The admin sees it, fixes n8n, and presses **Retry** (or the cron picks up anything stranded). Reminders simply run at the next 09:00 UTC. They're keyed by loan and date, so Convex records at most one per loan per day; a same-day re-run skips loans already recorded. (If the send succeeds but the write-back fails, a same-day re-run would send again: the send is a mock today, and a two-phase "reserve, then send" is in [PRODUCTION.md](PRODUCTION.md).)

Two guarantees, stated precisely: the **hand-off** Convex → n8n is at-least-once (retried until n8n answers 2xx; WF1 dedupes by `eventId`). The **send** inside n8n is best-effort: WF1 acknowledges first so Convex isn't kept waiting on email, then sends and calls back. If the send fails, WF3 logs it and the event stays "delivered, n8n hasn't confirmed sending" in Admin → Automation, so it's visible rather than silently lost.

## UX and accessibility

- **Every state designed:** skeletons while loading (never "no records" while loading), empty states with a next step, inline errors, clash warnings before approving, toasts only after the server confirms.
- **Errors in human words:** every `ConvexError` code maps to a message and a recovery action ([`src/lib/errors.ts`](src/lib/errors.ts)). A date clash appears under the calendar naming the dates ("Already lent 12–14 Dec").
- **Pending states:** submit buttons disable on the first click with a label ("Sending request…"). Approvals are **not** optimistic.
- **Destructive actions** (decline, cancel, remove listing) ask for confirmation and never erase history.
- **WCAG 2.2 AA:** the React Aria range calendar works fully by keyboard; booked dates are also listed as text; visible 2 px focus ring; 24 px minimum targets (44 px for Request / Approve / Decline); status is always text plus shape, never colour alone; labels, hints and `aria-describedby` errors, with focus moved to the first error; toasts in a polite (success) and an assertive (error) live region, errors staying until dismissed; failed confirmations show their error inside the dialog; the landing animation plays twice and stops; reduced motion respected; reflows at 320 px.
- **Identity:** "Workshop Warm": warm paper, ink, hi-vis yellow used sparingly, label-tape headings, catalogue refs (`LL-0042 · POWER TOOLS`), a station-style availability strip, and 14 custom SVG tool drawings in one line style. Design references are in [`docs/design`](docs/design).

## Testing

```bash
npm test          # Vitest + convex-test (edge runtime)
```

| Suite | Proves |
|---|---|
| `tests/convex/authzMatrix.test.ts` | Every client-callable function in `tools`, `loans` and `admin`, called anonymously (→ `UNAUTHENTICATED`) and, for admin functions, by a signed-in non-admin (→ `FORBIDDEN`); a guard test fails if a new public function isn't added to the table; strangers get `NOT_FOUND` on someone else's loan |
| `tests/convex/authz.test.ts` | Role-specific rules: only the owner edits or decides, only the borrower cancels, no borrowing your own tool, roles only from the allowlist, intent-only arguments; `publicList` exposes exactly 4 keys |
| `tests/convex/loans.test.ts` | Validation, every legal and illegal transition, date guards, overlap and the **concurrent approval** race, removal cancels pending requests but keeps history |
| `tests/convex/hmac.test.ts` | Canonical string, signature, rotation, constant-time compare, stale and malformed input |
| `tests/convex/http.test.ts` | Bad signature / stale timestamp / tampered body → 401; duplicate event → one row + 200; reminder key reuse with a different payload → 409 |
| `tests/convex/regressions.test.ts` | Overdue loans block new bookings until returned; `today` passed as a query argument (and clamped); admin needs a verified email and loses access as soon as it leaves the allowlist; a request left on a removed tool can't be approved; malformed tool links read as not found; expired requests leave "needs answer" for both sides and can be asked again; neighbours never see raw automation errors |
| `tests/convex/outbox.test.ts` | Fetch 500, 500, 200 → delivered after 3 attempts; 404, 401, 200 → retried and delivered; permanent 400 → failed; retry exhaustion → failed and visible; stranded recovery |

The n8n Code-node JavaScript was also run against a live local Convex backend (signed GET, signed POST, replay → duplicate, tampered → 401), and WF1's verifier was checked against signatures produced by `convex/lib/hmac.ts`.

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs typecheck, lint (zero warnings), tests and a production build on every push (`npm run verify` locally). `npm audit` reports no known vulnerabilities; two `overrides` in `package.json` lift transitive dependencies (`ws` under `convex`, `minimatch` under the Convex ESLint plugin) to patched versions.

## Key files

```
convex/
  schema.ts                 tables + indexes
  lib/functions.ts          authedQuery / authedMutation / adminQuery / adminMutation
  lib/loanStateMachine.ts   allowed transitions (single source of truth)
  lib/outbox.ts             recordTransition: loan event + outbox row + schedule, one transaction
  lib/hmac.ts               sign / verify (shared format with n8n)
  loans.ts tools.ts admin.ts users.ts
  outbox.ts                 delivery with backoff, permanent-failure rules, recovery
  http.ts inbound.ts        signed n8n endpoints, idempotent write-backs
  crons.ts seed.ts
src/
  app/                      routes (public landing, sign-in/up, (app) area)
  components/ui/            design system primitives
  components/app/           shell, tool card, date range field, timeline, forms
  lib/errors.ts             ConvexError code → human message
n8n/                        workflows, docker-compose, setup guide
docs/adr/                   architecture decisions
PRODUCTION.md               what changes before real users
```

## Decisions and scope

**ADRs:** [0001 Transactional outbox](docs/adr/0001-transactional-outbox.md) · [0002 Role source](docs/adr/0002-role-source.md) · [0003 CSP and rendering](docs/adr/0003-csp-and-rendering.md) · [0004 Notification payload](docs/adr/0004-notification-payload-minimisation.md) · [0005 Dates, overdue and reminder ownership](docs/adr/0005-dates-overdue-and-reminder-ownership.md)

**Who is a neighbour?**
One LendLoop deployment is one neighbourhood: anyone who signs in is a member. The community itself forms outside the app (a street WhatsApp group, a building notice board, a residents' email), and LendLoop is the shared shelf it points to. The brief asks for name, category, condition and description on a listing and "no owner details" on the public page, so the app holds no addresses, coordinates or postcodes. Pickup is arranged by the two neighbours, using the request message ("When can you pick it up?"). If this grew, in order of preference:
1. **Invite code per neighbourhood**, checked on first sign-in. The smallest change, and still no location data.
2. **A `communities` table**, with `communityId` on users, tools and loans, and every query scoped by it. Many neighbourhoods on one deployment.
3. **A coarse area label** (district or postcode prefix) shown on listings, never a full address.

**Deliberately not built**
- Chat between neighbours, photos, ratings: out of scope, and photos/free chat raise moderation and privacy work.
- Maps or "near you": would need location data we don't want to hold.
- Payments or deposits.
- A Clerk webhook: users are provisioned on first authenticated call, which is enough here and avoids a second sync path.
- Workpool: a scheduled action with explicit backoff is one mechanism, easy to read and test.

## Known limitations

Each has its production fix in [PRODUCTION.md](PRODUCTION.md).

- **Notifications are a logged mock** by default (`channel: "log"`), so the flow runs with zero setup. The SMTP node is in WF1, disabled and unconnected, with a note on where it goes.
- **WF1 acknowledges before it sends**, so Convex isn't kept waiting on email. A send that fails after the 200 shows up as a workflow error (WF3), not as a retry from Convex.
- **WF1's delivery dedupe** keeps the last 500 event ids in workflow static data; Convex's own dedupe is in the database.
- **An owner can't cancel a loan they already approved**; the borrower can. Adding an owner-side cancel is one more edge in the state machine.
- **Lists are capped, not paginated:** browse shows the newest 48 tools, the other lists their newest 100–200 rows.
- **"Today" is UTC** for everyone, so a loan due "today" turns overdue at midnight UTC, not local midnight ([ADR 0005](docs/adr/0005-dates-overdue-and-reminder-ownership.md)).

## AI usage

Built with the help of Claude (Claude Code)
