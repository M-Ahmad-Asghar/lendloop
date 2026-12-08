# Before real neighbours use LendLoop

What this take-home deliberately leaves at "demo" level, and what I'd change first, in order.

## 1. Must do
- **Real notifications:** wire the SMTP (or Postmark/Resend) node into WF1/WF2 (in WF1: *Build message → Send email → Send notification*, see the node note) with credentials stored in n8n, add an unsubscribe link and a per-user notification preference in Convex.
- **Clerk production instance:** own domain, production keys, bot protection on sign-up, email verification required; set `NEXT_PUBLIC_CLERK_FRONTEND_API` so the CSP names the exact host.
- **Secrets:** generate per-environment `N8N_*` secrets, keep them in Vercel/Convex/n8n secret stores only, document a rotation calendar (current + previous are already supported).
- **Backups:** Convex scheduled exports (or snapshot export in CI) and an n8n volume / `N8N_ENCRYPTION_KEY` backup.
- **Account deletion:** a Clerk `user.deleted` webhook (svix-verified, idempotent) that anonymises the `users` row and keeps loan history with "Former neighbour".

## 2. Should do
- **Nonce CSP** with `'strict-dynamic'` in `proxy.ts`, accepting dynamic rendering (ADR 0003), tested on the deployed preview.
- **Admin management:** move from `ADMIN_EMAILS` to Clerk Organizations roles or an audited admin screen; log admin actions (already in `loanEvents` for loan-related ones) for every admin mutation.
- **Time zones:** store the neighbourhood's IANA zone and derive "today" in it (ADR 0005).
- **Observability:** forward Convex logs and n8n execution failures to a log drain with alerts on `failed` outbox rows > 0 for 15 min and on `security: inbound_rejected` spikes.
- **E2E tests:** Playwright + `@clerk/testing` request → approve → return, with `@axe-core/playwright`, in CI against a preview deployment.
- **Abuse:** report a listing, block a neighbour, stronger rate limits for new accounts, and a per-recipient cap on notifications per hour (today requests are limited per sender).
- **Send-then-confirm in n8n:** WF1 answers 200 after verifying and before sending. Add a Convex cron that re-queues events "delivered" but never confirmed after 15 minutes, with WF1 deduping on *sent* rather than *seen*, and move WF1's dedupe from workflow static data to the database.
- **Two-phase reminders:** reserve the reminder key in Convex (`pending`) before sending, then mark it `sent`, so a failed write-back can't lead to a second email on a same-day re-run.
- **Retention:** a cron that strips recipient emails from delivered outbox payloads and deletes old `inboundEvents` after N days; set n8n execution retention on n8n Cloud as well as self-hosted.
- **Pagination** for browse and the loan lists instead of the current caps, and an owner-side "cancel approved loan" with a notification.

## 3. Nice to have
- Photos (with moderation and EXIF stripping), pickup notes, iCal export of loans, reminders the day before a loan starts.
- Workpool for delivery if event volume grows past what one scheduled action per event handles comfortably.

## Operating notes
- **Outbox stuck?** Admin → Automation shows `failed` rows with `lastError`; fix n8n, press Retry. Stranded `pending` rows are re-enqueued by the cron automatically.
- **Rotating the n8n secrets:** see `n8n/README.md#rotating-a-secret`.
- **Removing an admin:** delete the email from `ADMIN_EMAILS` (`npx convex env set`); their next admin call is refused, and the admin menu disappears on their next session load.
