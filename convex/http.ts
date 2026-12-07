import { httpRouter } from "convex/server";
import { env, httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { sha256Hex, verify } from "./lib/hmac";
import { todayUtc } from "./lib/dates";

/**
 * Inbound endpoints for n8n. Every request must carry a valid HMAC signature
 * (see lib/hmac.ts) made with N8N_INBOUND_SECRET (or N8N_INBOUND_SECRET_PREVIOUS
 * during rotation). We verify over the exact raw bytes before parsing JSON.
 */
const http = httpRouter();

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function authenticate(req: Request, rawBody: string) {
  const result = await verify({
    secrets: [env.N8N_INBOUND_SECRET, env.N8N_INBOUND_SECRET_PREVIOUS],
    signatureHeader: req.headers.get("X-LendLoop-Signature"),
    eventId: req.headers.get("X-LendLoop-Event-Id"),
    eventType: req.headers.get("X-LendLoop-Event-Type"),
    timestamp: req.headers.get("X-LendLoop-Timestamp"),
    rawBody,
  });
  if (!result.ok) {
    // Log the reason server-side; tell the caller nothing useful.
    console.warn(JSON.stringify({ security: "inbound_rejected", path: new URL(req.url).pathname, reason: result.reason }));
  }
  return result.ok;
}

const ingest = (expectedType: string) =>
  httpAction(async (ctx, req) => {
    const rawBody = await req.text();
    if (rawBody.length > 10_000) return json(413, { error: "too_large" });
    if (!(await authenticate(req, rawBody))) return json(401, { error: "unauthorized" });
    const eventType = req.headers.get("X-LendLoop-Event-Type")!;
    if (eventType !== expectedType) return json(400, { error: "wrong_event_type" });
    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return json(400, { error: "invalid_json" });
    }
    // 2xx only after the write is durably recorded (the mutation has committed).
    const outcome = await ctx.runMutation(internal.inbound.processEvent, {
      eventId: req.headers.get("X-LendLoop-Event-Id")!,
      eventType,
      payloadHash: await sha256Hex(rawBody),
      body,
    });
    return json(outcome.status, { result: outcome.result });
  });

http.route({ path: "/n8n/notification-result", method: "POST", handler: ingest("notification.result") });
http.route({ path: "/n8n/reminders", method: "POST", handler: ingest("reminder.recorded") });
http.route({ path: "/n8n/workflow-errors", method: "POST", handler: ingest("workflow.error") });

http.route({
  path: "/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    // Signed GET: the canonical string uses an empty body.
    if (!(await authenticate(req, ""))) return json(401, { error: "unauthorized" });
    if (req.headers.get("X-LendLoop-Event-Type") !== "overdue.list") {
      return json(400, { error: "wrong_event_type" });
    }
    return json(200, await ctx.runQuery(internal.inbound.overdueLoans, { today: todayUtc() }));
  }),
});

export default http;
