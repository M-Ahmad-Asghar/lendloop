# ADR 0004 · Minimal notification payloads

**Status:** accepted

## Context
n8n runs outside our trust boundary: executions are logged and kept, nodes can be added by anyone with editor access, and on n8n Cloud the data sits with another processor. The reviewer works somewhere where data minimisation is not optional.

## Decision
The outbox payload contains **only what the message needs**:

```json
{ "eventId": "…", "eventType": "loan.approved", "occurredAt": "2026-12-07T09:00:00.000Z",
  "recipient": { "email": "…", "firstName": "Omar" },
  "tool": { "name": "Cordless drill" },
  "loan": { "id": "…", "startDate": "2026-12-12", "endDate": "2026-12-14" } }
```

No surname, no other user's email, no messages or decline notes, no Clerk IDs, no tool descriptions. The overdue list sent to WF2 is equally minimal. Write-backs from n8n carry IDs and status only. n8n prunes execution data after 7 days (docker-compose).

## Consequences
- Richer emails (e.g. quoting the borrower's message) would need a deliberate change to this ADR.
- If n8n's execution log leaks, the exposure is first name + email + tool name + dates.
