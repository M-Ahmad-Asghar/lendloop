import { v } from "convex/values";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { daysBetween, isIsoDate } from "./lib/dates";

/**
 * Processes a VERIFIED inbound n8n call. Delivery dedupe (inbound eventId) and the
 * business effect happen in the same mutation, so a retry can never double-apply.
 */
export const processEvent = internalMutation({
  args: {
    eventId: v.string(),
    eventType: v.string(),
    payloadHash: v.string(),
    body: v.any(),
  },
  handler: async (ctx, { eventId, eventType, payloadHash, body }) => {
    const seen = await ctx.db
      .query("inboundEvents")
      .withIndex("by_eventId", (q) => q.eq("eventId", eventId))
      .unique();
    if (seen) {
      return seen.payloadHash === payloadHash
        ? ({ status: 200, result: "duplicate" } as const)
        : ({ status: 409, result: "event_id_reused_with_different_payload" } as const);
    }

    let outcome: { status: 200 | 400 | 409; result: string };
    switch (eventType) {
      case "notification.result":
        outcome = await notificationResult(ctx, body);
        break;
      case "reminder.recorded":
        outcome = await reminderRecorded(ctx, body, payloadHash);
        break;
      case "workflow.error":
        outcome = await workflowError(ctx, body);
        break;
      default:
        outcome = { status: 400, result: "unknown_event_type" };
    }
    if (outcome.status === 200) {
      await ctx.db.insert("inboundEvents", { eventId, eventType, payloadHash, receivedAt: Date.now() });
    }
    return outcome;
  },
});

type Ctx = MutationCtx;

async function notificationResult(ctx: Ctx, body: unknown) {
  const b = body as { eventId?: unknown; status?: unknown; channel?: unknown };
  if (typeof b?.eventId !== "string" || (b.status !== "sent" && b.status !== "failed")) {
    return { status: 400 as const, result: "invalid_body" };
  }
  const ev = await ctx.db
    .query("automationEvents")
    .withIndex("by_eventId", (q) => q.eq("eventId", b.eventId as string))
    .unique();
  if (!ev) return { status: 400 as const, result: "unknown_event" };
  if (b.status === "sent" && !ev.notifiedAt) {
    await ctx.db.patch("automationEvents", ev._id, { notifiedAt: Date.now() });
    await ctx.db.insert("loanEvents", {
      loanId: ev.loanId,
      type: "notification_sent",
      at: Date.now(),
      note: typeof b.channel === "string" ? `via ${b.channel.slice(0, 20)}` : undefined,
    });
  }
  return { status: 200 as const, result: "recorded" };
}

const REMINDER_KEY = /^reminder:([a-z0-9]+):(\d{4}-\d{2}-\d{2}):([a-z_]{2,20})$/;

async function reminderRecorded(ctx: Ctx, body: unknown, payloadHash: string) {
  const b = body as { idempotencyKey?: unknown; loanId?: unknown; status?: unknown; channel?: unknown };
  const key = typeof b?.idempotencyKey === "string" ? b.idempotencyKey : "";
  const match = REMINDER_KEY.exec(key);
  if (!match || b.loanId !== match[1] || b.channel !== match[3] || !isIsoDate(match[2])) {
    return { status: 400 as const, result: "invalid_body" };
  }
  if (b.status !== "sent" && b.status !== "failed") return { status: 400 as const, result: "invalid_body" };

  const loanId = ctx.db.normalizeId("loans", match[1]);
  const loan = loanId ? await ctx.db.get("loans", loanId) : null;
  if (!loan) return { status: 400 as const, result: "unknown_loan" };

  // Business idempotency: same key + same payload -> no-op; different payload -> 409.
  const existing = await ctx.db
    .query("reminders")
    .withIndex("by_key", (q) => q.eq("idempotencyKey", key))
    .unique();
  const now = Date.now();
  if (existing) {
    if (existing.payloadHash === payloadHash) return { status: 200 as const, result: "duplicate" };
    // The one allowed change: a failed attempt followed by a successful re-run the same day.
    if (existing.status === "failed" && b.status === "sent") {
      await ctx.db.patch("reminders", existing._id, { status: "sent", payloadHash, sentAt: now });
      await ctx.db.patch("loans", loan._id, { lastReminderAt: now });
      await ctx.db.insert("loanEvents", { loanId: loan._id, type: "reminder_sent", at: now });
      return { status: 200 as const, result: "recorded" };
    }
    return { status: 409 as const, result: "idempotency_key_conflict" };
  }
  await ctx.db.insert("reminders", {
    idempotencyKey: key,
    payloadHash,
    loanId: loan._id,
    status: b.status,
    channel: match[3],
    sentAt: now,
  });
  if (b.status === "sent") await ctx.db.patch("loans", loan._id, { lastReminderAt: now });
  await ctx.db.insert("loanEvents", {
    loanId: loan._id,
    type: b.status === "sent" ? "reminder_sent" : "reminder_failed",
    at: now,
  });
  return { status: 200 as const, result: "recorded" };
}

async function workflowError(ctx: Ctx, body: unknown) {
  const b = body as { workflow?: unknown; executionId?: unknown; node?: unknown; message?: unknown };
  if (typeof b?.workflow !== "string" || typeof b.message !== "string") {
    return { status: 400 as const, result: "invalid_body" };
  }
  await ctx.db.insert("workflowErrors", {
    workflow: b.workflow.slice(0, 80),
    executionId: typeof b.executionId === "string" ? b.executionId.slice(0, 80) : undefined,
    node: typeof b.node === "string" ? b.node.slice(0, 80) : undefined,
    message: b.message.slice(0, 500),
    at: Date.now(),
  });
  return { status: 200 as const, result: "recorded" };
}

const MAX_REMINDERS_PER_RUN = 200;

/** Minimal fields only: what a reminder needs, nothing more. */
export const overdueLoans = internalQuery({
  // "today" is an argument, computed by the HTTP action: a query that read the clock
  // itself could be served from cache on the next day and miss newly overdue loans.
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    if (!isIsoDate(today)) throw new Error("today must be YYYY-MM-DD");
    const overdue = ctx.db
      .query("loans")
      .withIndex("by_status_endDate", (q) => q.eq("status", "approved").lt("endDate", today));
    const out = [];
    // Cap the batch AFTER skipping loans already reminded today, so a re-run
    // reaches loan 201+ instead of re-reading the same first 200.
    for await (const loan of overdue) {
      if (out.length >= MAX_REMINDERS_PER_RUN) break;
      const already = await ctx.db
        .query("reminders")
        .withIndex("by_key", (q) => q.eq("idempotencyKey", `reminder:${loan._id}:${today}:email`))
        .unique();
      if (already?.status === "sent") continue; // re-runs don't re-send
      const [borrower, tool] = await Promise.all([ctx.db.get("users", loan.borrowerId), ctx.db.get("tools", loan.toolId)]);
      if (!borrower || !tool) continue;
      out.push({
        loanId: loan._id as Id<"loans">,
        borrower: { email: borrower.email, firstName: borrower.firstName },
        toolName: tool.name,
        endDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, today),
        idempotencyKey: `reminder:${loan._id}:${today}:email`,
      });
    }
    return { date: today, loans: out };
  },
});
