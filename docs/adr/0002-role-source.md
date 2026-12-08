# ADR 0002 · Roles come from a server-side allowlist

**Status:** accepted

## Context
LendLoop has two roles: user and admin. Options were Clerk public metadata / organizations, a Clerk webhook, or our own `users` table.

## Decision
`users.role` is stored in Convex and **re-derived on every `users.ensure` call** from the `ADMIN_EMAILS` Convex env var (comma-separated, compared lower-case against the Clerk email, and only when the token says `email_verified`). Authorization reads only `users.role`, through `adminQuery` / `adminMutation`. The client never sends a role. A signed-in identity without a `users` row is rejected (`USER_NOT_SYNCED`), never auto-promoted.

`isTrustedLender` is separate from the role: a reputation badge set by an admin (`admin.setTrusted`) and shown next to the owner's name. It grants no permissions.

## Alternatives
- **Clerk metadata in the JWT**: needs a custom JWT template and a way to edit metadata; a stale token keeps the old role until it refreshes.
- **Clerk webhook (svix)**: a second sync path with ordering and idempotency concerns, for no gain at this size.

## Consequences
- Removing an email from `ADMIN_EMAILS` removes admin on that user's next admin call: `adminQuery`/`adminMutation` re-check the live identity against the allowlist, not only the stored role (the stored role still drives the UI and refreshes on the next session load).
- Admin assignment is an ops action (Convex env), not something any user can reach.
- In production this would move to Clerk Organizations or an audited admin-management screen (see PRODUCTION.md).
