import { v } from "convex/values";
import {
  env,
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { sign } from "./lib/hmac";
import { LIMITS } from "./lib/validators";

export const MAX_ATTEMPTS = LIMITS.deliveryAttempts;
const BASE_BACKOFF_MS = 30_000; // 30s, 60s, 120s, 240s
const FETCH_TIMEOUT_MS = 10_000;
const STRANDED_AFTER_MS = 10 * 60_000;

export function backoffMs(attempts: number): number {
  return BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1);
}

/**
 * Only "this payload can never be accepted" is permanent. 401/403/404 are
 * retried: n8n answers 404 while a workflow is unpublished or restarting, and
 * 401 during a secret rotation, and both usually clear within minutes.
 */
const PERMANENT_STATUSES = new Set([400, 413, 415, 422]);
export function isPermanentFailure(status: number): boolean {
  return PERMANENT_STATUSES.has(status);
}

export const getForDelivery = internalQuery({
  args: { automationEventId: v.id("automationEvents") },
  handler: async (ctx, { automationEventId }) => {
    const ev = await ctx.db.get("automationEvents", automationEventId);
    if (!ev || ev.status !== "pending") return null;
    return { eventId: ev.eventId, type: ev.type, payload: ev.payload, attempts: ev.attempts };
  },
});

/** One delivery attempt. Scheduled actions run at most once, so retries are explicit. */
export const deliver = internalAction({
  args: { automationEventId: v.id("automationEvents") },
  handler: async (ctx, { automationEventId }) => {
    const ev = await ctx.runQuery(internal.outbox.getForDelivery, { automationEventId });
    if (!ev) return; // already delivered/failed or deleted

    const url = env.N8N_WEBHOOK_URL;
    const secret = env.N8N_OUTBOUND_SECRET;
    if (!url || !secret) {
      await ctx.runMutation(internal.outbox.recordAttempt, {
        automationEventId,
        outcome: "retry",
        error: "N8N_WEBHOOK_URL or N8N_OUTBOUND_SECRET is not configured",
      });
      return;
    }

    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await sign(secret, {
      eventId: ev.eventId,
      eventType: ev.type,
      timestamp,
      rawBody: ev.payload,
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Event-Id": ev.eventId,
          "X-LendLoop-Event-Type": ev.type,
          "X-LendLoop-Timestamp": timestamp,
          "X-LendLoop-Signature": signature,
        },
        body: ev.payload,
        signal: controller.signal,
      });
      if (res.ok) {
        await ctx.runMutation(internal.outbox.recordAttempt, {
          automationEventId,
          outcome: "delivered",
        });
      } else {
        const text = (await res.text().catch(() => "")).slice(0, 200);
        await ctx.runMutation(internal.outbox.recordAttempt, {
          automationEventId,
          outcome: isPermanentFailure(res.status) ? "failed" : "retry",
          error: `HTTP ${res.status}${text ? `: ${text}` : ""}`,
        });
      }
    } catch (err) {
      const aborted = err instanceof Error && err.name === "AbortError";
      await ctx.runMutation(internal.outbox.recordAttempt, {
        automationEventId,
        outcome: "retry",
        error: aborted ? `Timed out after ${FETCH_TIMEOUT_MS / 1000}s` : String(err).slice(0, 200),
      });
    } finally {
      clearTimeout(timer);
    }
  },
});

export const recordAttempt = internalMutation({
  args: {
    automationEventId: v.id("automationEvents"),
    outcome: v.union(v.literal("delivered"), v.literal("retry"), v.literal("failed")),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { automationEventId, outcome, error }) => {
    const ev = await ctx.db.get("automationEvents", automationEventId);
    if (!ev || ev.status !== "pending") return; // idempotent: late duplicates are ignored
    const now = Date.now();
    const attempts = ev.attempts + 1;

    if (outcome === "delivered") {
      await ctx.db.patch("automationEvents", automationEventId, {
        status: "delivered",
        attempts,
        deliveredAt: now,
        nextAttemptAt: undefined,
        lastError: undefined,
      });
      await ctx.db.insert("loanEvents", { loanId: ev.loanId, type: "notification_delivered", at: now });
      return;
    }

    if (outcome === "failed" || attempts >= MAX_ATTEMPTS) {
      await ctx.db.patch("automationEvents", automationEventId, {
        status: "failed",
        attempts,
        lastError: error,
        nextAttemptAt: undefined,
      });
      await ctx.db.insert("loanEvents", {
        loanId: ev.loanId,
        type: "notification_failed",
        at: now,
        // Raw n8n errors stay admin-only (Admin → Automation); neighbours see a plain note.
        note: "listed for an admin to retry",
      });
      return;
    }

    const delay = backoffMs(attempts);
    await ctx.db.patch("automationEvents", automationEventId, {
      attempts,
      lastError: error,
      nextAttemptAt: now + delay,
    });
    // Only one "retrying" row per event in the timeline, to keep it readable.
    if (attempts === 1) {
      await ctx.db.insert("loanEvents", {
        loanId: ev.loanId,
        type: "notification_retrying",
        at: now,
        note: "retrying automatically",
      });
    }
    await ctx.scheduler.runAfter(delay, internal.outbox.deliver, { automationEventId });
  },
});

/**
 * Recovery: if a deploy/crash lost a scheduled delivery, the event stays `pending`
 * with an old nextAttemptAt. Re-enqueue those (cron, every 5 minutes).
 */
export const recoverStranded = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - STRANDED_AFTER_MS;
    const stranded = await ctx.db
      .query("automationEvents")
      .withIndex("by_status_nextAttemptAt", (q) =>
        q.eq("status", "pending").lt("nextAttemptAt", cutoff),
      )
      .take(50);
    for (const ev of stranded) {
      await ctx.db.patch("automationEvents", ev._id, { nextAttemptAt: Date.now() });
      await ctx.scheduler.runAfter(0, internal.outbox.deliver, { automationEventId: ev._id });
    }
    return stranded.length;
  },
});
