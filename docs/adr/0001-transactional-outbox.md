# ADR 0001 · Transactional outbox with scheduled delivery

**Status:** accepted

## Context
Every loan change (requested, approved, declined, cancelled, returned) must reach n8n so the other person is told. Calling n8n directly from the mutation is impossible (mutations can't do network I/O), and calling it from an action *after* the mutation can lose events: the action can fail, time out, or the deployment can restart between the two steps.

## Decision
`recordTransition` (`convex/lib/outbox.ts`) writes, **in the same mutation** as the loan patch:
1. a `loanEvents` timeline row,
2. an `automationEvents` row (`pending`, `attempts: 0`, a fresh `eventId`, the minimal JSON payload as a string),
3. a `scheduler.runAfter(0, internal.outbox.deliver, …)` call (scheduling is transactional in Convex too).

`deliver` makes one signed attempt with a 10 s timeout. Success → `delivered`. 4xx except 408/429 → `failed` (a retry won't fix a bad request). Anything else → `attempts + 1`, reschedule after 30 s·2ⁿ⁻¹, `failed` after 5 attempts. A cron every 5 min re-enqueues `pending` rows stuck for 10+ min. Admins can retry `failed` rows.

## Alternatives
- **Convex Workpool component**: good retries and parallelism limits, but adds a component and hides the policy. A scheduled action with explicit backoff is one mechanism that a reviewer can read in ~60 lines and test with fake timers. Using both would be two sources of truth.
- **n8n polling Convex for changes**: simpler for Convex, but adds latency and moves "has this been handled?" state into n8n.

## Consequences
- At-least-once hand-off to n8n; consumers dedupe by `eventId` (WF1 does). The send inside n8n is best-effort and confirmed by a signed callback (`notifiedAt`); events without that confirmation are labelled in Admin → Automation.
- The payload is frozen at the time of the change, so a retry sends exactly what was signed originally (`signs the exact body it sends` test).
- Failed rows are visible in Admin → Automation and in the loan timeline.
