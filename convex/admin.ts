import { v } from "convex/values";
import { adminMutation, adminQuery } from "./lib/functions";
import { appError } from "./lib/errors";
import { deriveLoanState, resolveToday } from "./lib/dates";
import { toolRef, cleanText } from "./lib/format";
import { LIMITS, todayArg } from "./lib/validators";
import { removeToolAndCancelRequests } from "./tools";
import { internal } from "./_generated/api";

/** Read-only view of every loan. Admins can't change loan state (by design). */
export const allLoans = adminQuery({
  args: {
    today: todayArg,
    filter: v.optional(
      v.union(
        v.literal("all"),
        v.literal("requested"),
        v.literal("approved"),
        v.literal("overdue"),
        v.literal("declined"),
        v.literal("cancelled"),
        v.literal("returned"),
      ),
    ),
  },
  handler: async (ctx, { filter = "all", today: clientToday }) => {
    const today = resolveToday(clientToday);
    let loans;
    if (filter === "overdue") {
      loans = await ctx.db
        .query("loans")
        .withIndex("by_status_endDate", (q) => q.eq("status", "approved").lt("endDate", today))
        .take(200);
    } else if (filter === "all") {
      loans = await ctx.db.query("loans").order("desc").take(200);
    } else {
      loans = await ctx.db
        .query("loans")
        .withIndex("by_status_endDate", (q) => q.eq("status", filter))
        .order("desc")
        .take(200);
    }
    return await Promise.all(
      loans.map(async (l) => {
        const [tool, owner, borrower] = await Promise.all([
          ctx.db.get("tools", l.toolId),
          ctx.db.get("users", l.ownerId),
          ctx.db.get("users", l.borrowerId),
        ]);
        return {
          _id: l._id,
          ref: tool ? toolRef(tool.refNo) : "LL-????",
          toolName: tool?.name ?? "Removed tool",
          lender: owner?.firstName ?? "?",
          borrower: borrower?.firstName ?? "?",
          startDate: l.startDate,
          endDate: l.endDate,
          state: deriveLoanState(l, today),
          createdAt: l.createdAt,
        };
      }),
    );
  },
});

export const automation = adminQuery({
  args: {},
  handler: async (ctx) => {
    const [recent, pending, failed, errors, reminders] = await Promise.all([
      ctx.db.query("automationEvents").order("desc").take(40),
      ctx.db.query("automationEvents").withIndex("by_status_nextAttemptAt", (q) => q.eq("status", "pending")).take(100),
      ctx.db.query("automationEvents").withIndex("by_status_nextAttemptAt", (q) => q.eq("status", "failed")).take(100),
      ctx.db.query("workflowErrors").withIndex("by_at").order("desc").take(20),
      ctx.db.query("reminders").order("desc").take(20),
    ]);
    const delivered = await ctx.db
      .query("automationEvents")
      .withIndex("by_status_nextAttemptAt", (q) => q.eq("status", "delivered"))
      .take(1000);
    return {
      counts: { delivered: delivered.length, pending: pending.length, failed: failed.length },
      events: recent.map((e) => ({
        _id: e._id,
        eventId: e.eventId,
        loanId: e.loanId,
        type: e.type,
        status: e.status,
        attempts: e.attempts,
        lastError: e.lastError,
        nextAttemptAt: e.nextAttemptAt,
        deliveredAt: e.deliveredAt,
        notifiedAt: e.notifiedAt,
        createdAt: e.createdAt,
      })),
      workflowErrors: errors,
      reminders: reminders.map((r) => ({
        _id: r._id,
        idempotencyKey: r.idempotencyKey,
        status: r.status,
        channel: r.channel,
        sentAt: r.sentAt,
      })),
    };
  },
});

export const users = adminQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("users").order("desc").take(200);
    return rows.map((u) => ({
      _id: u._id,
      firstName: u.firstName,
      email: u.email,
      role: u.role,
      isTrustedLender: u.isTrustedLender,
    }));
  },
});

export const tools = adminQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("tools")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .order("desc")
      .take(200);
    return await Promise.all(
      rows.map(async (t) => ({
        _id: t._id,
        ref: toolRef(t.refNo),
        name: t.name,
        category: t.category,
        owner: (await ctx.db.get("users", t.ownerId))?.firstName ?? "?",
      })),
    );
  },
});

export const setTrusted = adminMutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    const target = await ctx.db.get("users", userId);
    if (!target) throw appError("NOT_FOUND", "User not found.");
    await ctx.db.patch("users", userId, { isTrustedLender: trusted });
    console.log(JSON.stringify({ audit: "trusted_lender_changed", by: ctx.user._id, userId, trusted }));
  },
});

export const removeTool = adminMutation({
  args: { toolId: v.id("tools"), reason: v.string() },
  handler: async (ctx, { toolId, reason }) => {
    const tool = await ctx.db.get("tools", toolId);
    if (!tool || tool.status !== "active") throw appError("NOT_FOUND", "Tool not found.");
    const clean = cleanText(reason);
    if (clean.length < LIMITS.removeReason.min || clean.length > LIMITS.removeReason.max) {
      throw appError("INVALID_INPUT", `Please give a short reason (${LIMITS.removeReason.min}–${LIMITS.removeReason.max} characters).`, { field: "reason" });
    }
    const result = await removeToolAndCancelRequests(ctx, tool, { id: ctx.user._id, reason: clean });
    console.log(JSON.stringify({ audit: "tool_removed_by_admin", by: ctx.user._id, toolId, reason: clean }));
    return result;
  },
});

/** Ops action: re-queue a failed delivery (e.g. after n8n was down). */
export const retryEvent = adminMutation({
  args: { automationEventId: v.id("automationEvents") },
  handler: async (ctx, { automationEventId }) => {
    const ev = await ctx.db.get("automationEvents", automationEventId);
    if (!ev) throw appError("NOT_FOUND", "Event not found.");
    if (ev.status !== "failed") throw appError("INVALID_TRANSITION", "Only failed events can be retried.");
    await ctx.db.patch("automationEvents", automationEventId, { status: "pending", attempts: 0, nextAttemptAt: Date.now(), lastError: undefined });
    await ctx.scheduler.runAfter(0, internal.outbox.deliver, { automationEventId });
  },
});
