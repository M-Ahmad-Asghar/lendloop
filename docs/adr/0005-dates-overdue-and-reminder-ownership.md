# ADR 0005 · UTC calendar dates, derived "overdue", reminders owned by n8n

**Status:** accepted

## Context
Loans are whole days. "Current" and "overdue" change with the clock, not with any write. Something must send reminders once a day.

## Decision
- Dates are stored as UTC `YYYY-MM-DD` strings. They compare lexicographically, need no time-zone maths in indexes, and match what people pick in a calendar.
- `current` / `overdue` / `upcoming` are **derived** at read time (`deriveLoanState`) from `status`, the dates and today's UTC date, never stored, so they can't go stale.
- Convex caches a query's result until the data it read changes, and the clock isn't data. So date-dependent queries take `today` as an **argument**: the browser sends its UTC date (`useToday`, which ticks at UTC midnight), the server accepts it only within ±1 day of its own clock (`resolveToday`). The overdue list for n8n gets `today` from the HTTP action. Mutations read the clock directly (they're never cached).
- An overdue loan blocks the tool until the owner marks it returned: its end is treated as open when checking overlaps.
- **n8n owns reminders**: WF2's Schedule Trigger runs at 09:00 with the workflow timezone explicitly UTC, fetches the overdue list (signed GET) and writes each reminder back with the key `reminder:{loanId}:{YYYY-MM-DD}:email`. Convex skips loans already reminded today, so re-runs are safe.
- Convex's only cron is the outbox safety net.

## Alternatives
- A Convex cron sending reminders: one less moving part, but the brief asks for n8n automation, and it would split notification logic across two systems.
- Storing an `isOverdue` flag updated by a cron: can be wrong between runs and needs backfills.

## Consequences
- "Today" switches at 00:00 UTC for everyone. For one neighbourhood that's fine; multi-timezone support would store the neighbourhood's zone and derive in it (PRODUCTION.md).
