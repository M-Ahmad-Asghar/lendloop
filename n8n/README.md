# LendLoop · n8n workflows

Three workflows, exported without credentials or secrets:

| File | Trigger | What it does |
|---|---|---|
| `workflows/01-loan-event-notification.json` | Webhook `POST /webhook/lendloop-events` (Raw Body on) | Verifies the HMAC over the raw bytes (current + previous secret, ±300 s), dedupes by `eventId`, answers **200 or 401** through a *Respond to Webhook* node, builds a short message, "sends" it (logged mock by default, optional SMTP node disabled), then posts a **signed** `notification.result` back to Convex. |
| `workflows/02-daily-overdue-reminders.json` | Schedule `0 9 * * *` in **UTC** (plus a manual trigger for demos) | Signed `GET /n8n/overdue-loans` → one item per loan → reminder (mock log) → signed `POST /n8n/reminders` carrying the business key `reminder:{loanId}:{YYYY-MM-DD}:email`. Re-running the same day writes nothing new. |
| `workflows/03-error-handler.json` | Error Trigger | Logs a structured error and posts a signed `workflow.error` to Convex, so failures show up in **Admin → Automation**. Optional Discord/Slack alert node (disabled). |

Every HTTP Request node retries 3× (5 s apart). In WF1 and WF2 *continue on fail* is off, so a failure stops the run and reaches the error workflow; WF3's "Report to Convex" continues on error on purpose, so an unreachable Convex can't hide the optional alert. A retry reuses the same signed request, which is inside the 300 s window and deduped by Convex.

## Configuration

The Code nodes read config through `cfg(name)`: env vars on self-hosted n8n, **Variables** (`$vars`) on n8n Cloud. Nothing is hard-coded.

| Name | Matches Convex env | Purpose |
|---|---|---|
| `LENDLOOP_OUTBOUND_SECRET` | `N8N_OUTBOUND_SECRET` | Verify Convex → n8n webhooks |
| `LENDLOOP_OUTBOUND_SECRET_PREVIOUS` | (old value during rotation) | Optional |
| `LENDLOOP_INBOUND_SECRET` | `N8N_INBOUND_SECRET` | Sign n8n → Convex calls |
| `LENDLOOP_CONVEX_SITE_URL` | `NEXT_PUBLIC_CONVEX_SITE_URL` | e.g. `https://happy-otter-123.convex.site` |
| `LENDLOOP_EMAIL_FROM`, `LENDLOOP_ALERT_WEBHOOK_URL` | n/a | Optional |

SMTP goes into an n8n **Credential**, never into the workflow JSON. The *Send email (optional)* node ships disabled and unconnected; its note says where to wire it.

## Run it

### Option A: docker-compose (self-hosted)

```bash
cp n8n/.env.example n8n/.env      # fill in secrets: openssl rand -hex 32
docker compose -f n8n/docker-compose.yml up -d
docker compose -f n8n/docker-compose.yml exec n8n n8n import:workflow --separate --input=/workflows
```

`N8N_ENCRYPTION_KEY` encrypts stored credentials: keep it stable and backed up, or credentials become unreadable after a restart on a new volume. The compose file mounts it as a Docker secret (`N8N_ENCRYPTION_KEY_FILE`), passes only the `LENDLOOP_*` values into the container (no `env_file`), so Code nodes that read env can't see the encryption key, binds port 5678 to `127.0.0.1`, and sets `NODE_FUNCTION_ALLOW_BUILTIN=crypto` (needed for HMAC) and `GENERIC_TIMEZONE=UTC`. On n8n Cloud the `LENDLOOP_*` values are Variables (`$vars`) and env access stays blocked.

If Convex runs locally (`npx convex dev` with a local backend), use `LENDLOOP_CONVEX_SITE_URL=http://host.docker.internal:3211` and `N8N_WEBHOOK_URL=http://localhost:5678/webhook/lendloop-events`.

### Option B: n8n Cloud

1. *Overview → Import from file* for each of the three JSON files.
2. *Settings → Variables*: add the `LENDLOOP_*` names above.
3. Set Convex: `npx convex env set N8N_WEBHOOK_URL https://<you>.app.n8n.cloud/webhook/lendloop-events`.

### Then, in both cases

1. Open workflows 01 and 02 → *Settings → Error workflow* → **LendLoop · Error handler** (the export has a placeholder ID because IDs differ per instance).
2. Publish (activate) all three. Changes made with the CLI (`import:workflow`, `publish:workflow`) reach a running n8n only after `docker compose -f n8n/docker-compose.yml restart n8n`; changes in the editor apply at once.
3. Set the matching secrets in Convex:
   ```bash
   npx convex env set N8N_OUTBOUND_SECRET <same as LENDLOOP_OUTBOUND_SECRET>
   npx convex env set N8N_INBOUND_SECRET  <same as LENDLOOP_INBOUND_SECRET>
   ```

## Verify end to end (2 minutes)

1. In the app, request a tool as one user, approve it as the owner.
2. n8n → *Executions*: WF1 shows a green run; the log line `{"lendloop":"notification",...}` has the message.
3. The loan's timeline in LendLoop now shows **Notification queued → Notification sent (via log)**.
4. Admin → Automation shows the event as *delivered*.
5. Overdue: run `npx convex run seed:run '{"forEmail":"you@example.com"}'` (creates an overdue loan), then click *Execute workflow* on WF2. The timeline shows **Reminder sent**. Execute it again: nothing new is written (same idempotency key).
6. **Convex → n8n failure (outbox).** Stop n8n (`docker compose -f n8n/docker-compose.yml stop n8n`) and approve another request. Admin → Automation shows the event as *pending* with its attempt count and last error, retrying at 30 s, 1, 2 and 4 min. Start n8n again within about 7 minutes and the next attempt delivers it; leave it down and it ends as *failed* after 5 attempts, and is listed in Admin → Automation with a Retry button (the timeline tells the neighbours an admin can retry it).
7. **n8n workflow failure (error workflow).** n8n only runs the error workflow for executions it started itself, not for *Execute workflow* clicks. To see it: at the top of WF2's *Sign request* node add `throw new Error("demo failure")`, set the schedule to `* * * * *`, publish, and wait a minute. (Use *Sign request*, which always runs: once today's reminders exist, Convex returns no overdue loans and *Send reminder* is skipped.) WF3 runs, logs the error and reports it to Convex, and it appears in Admin → Automation. Revert both changes afterwards. (Breaking `LENDLOOP_INBOUND_SECRET` instead also fails WF2, with a 401 logged in Convex, but WF3 signs with the same secret, so its report is rejected too. That is the right behaviour, just not a useful demo.)

## Rotating a secret

Add the new value as the current secret and the old one as `*_PREVIOUS` on the **receiving** side first, switch the sender, then remove `*_PREVIOUS`. Both sides accept current + previous, so no request is rejected mid-rotation.
