import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { authedMutation, authedQuery } from "./lib/functions";
import { appError } from "./lib/errors";
import {
  addDays,
  daysInclusive,
  deriveLoanState,
  isIsoDate,
  rangesOverlap,
  resolveToday,
  todayUtc,
} from "./lib/dates";
import { nextStatus } from "./lib/loanStateMachine";
import { recordTransition } from "./lib/outbox";
import { rateLimiter } from "./lib/rateLimits";
import { LIMITS, todayArg } from "./lib/validators";
import { cleanText, toolRef } from "./lib/format";
import { blockingLoans, occupiedRange } from "./lib/availability";

// ---------- validation ----------

export function validateRange(startDate: string, endDate: string, today: string) {
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
    throw appError("INVALID_RANGE", "Please pick valid dates.");
  }
  if (startDate < today) throw appError("INVALID_RANGE", "The start date can't be in the past.");
  if (endDate < startDate) throw appError("INVALID_RANGE", "The return date must be on or after the start date.");
  if (daysInclusive(startDate, endDate) > LIMITS.maxLoanDays) {
    throw appError("INVALID_RANGE", `Loans can be at most ${LIMITS.maxLoanDays} days.`);
  }
  if (startDate > addDays(today, LIMITS.maxAdvanceDays)) {
    throw appError("INVALID_RANGE", `You can book up to ${LIMITS.maxAdvanceDays} days ahead.`);
  }
}

function conflictWith(
  loans: Doc<"loans">[],
  range: { startDate: string; endDate: string },
  today: string,
  excludeId?: Id<"loans">,
) {
  const hit = loans.find((l) => l._id !== excludeId && rangesOverlap(occupiedRange(l, today), range));
  if (!hit) return undefined;
  const occ = occupiedRange(hit, today);
  // Report the real loan dates; `overdue` tells the UI the tool hasn't come back yet.
  return { startDate: occ.startDate, endDate: occ.dueDate, overdue: occ.overdue };
}

// ---------- mutations (intents, never state) ----------

export const request = authedMutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    message: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const today = todayUtc();
    validateRange(args.startDate, args.endDate, today);
    const message = args.message ? cleanText(args.message) : undefined;
    if (message && message.length > LIMITS.message.max) {
      throw appError("INVALID_INPUT", `Messages can be at most ${LIMITS.message.max} characters.`, { field: "message" });
    }

    const tool = await ctx.db.get("tools", args.toolId);
    if (!tool || tool.status !== "active") throw appError("NOT_FOUND", "That tool isn't available any more.");
    if (tool.ownerId === ctx.user._id) throw appError("OWN_TOOL", "This is your own tool.");

    const range = { startDate: args.startDate, endDate: args.endDate };
    const clash = conflictWith(await blockingLoans(ctx, tool._id), range, today);
    if (clash) {
      throw appError("DATE_CONFLICT", "Those dates are already booked.", {
        conflict: clash,
      });
    }
    const mine = await ctx.db
      .query("loans")
      .withIndex("by_borrower_status", (q) => q.eq("borrowerId", ctx.user._id).eq("status", "requested"))
      .take(100);
    // An unanswered request whose start date has passed can never be approved,
    // so it doesn't block asking again.
    const dup = mine.find((l) => l.toolId === tool._id && l.startDate >= today && rangesOverlap(l, range));
    if (dup) {
      throw appError("DUPLICATE_REQUEST", "You already asked for these dates.", {
        conflict: { startDate: dup.startDate, endDate: dup.endDate },
      });
    }

    const limit = await rateLimiter.limit(ctx, "createLoanRequest", { key: ctx.user._id });
    if (!limit.ok) throw appError("RATE_LIMITED", "You've sent a lot of requests. Try again in a little while.");

    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId: ctx.user._id,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "requested",
      message,
      createdAt: Date.now(),
    });
    const loan = (await ctx.db.get("loans", loanId))!;
    await recordTransition(ctx, {
      loan,
      actorId: ctx.user._id,
      timelineType: "requested",
      eventType: "loan.requested",
      recipientId: tool.ownerId,
    });
    return loanId;
  },
});

async function loadParticipantLoan(ctx: { db: QueryCtx["db"]; user: Doc<"users"> }, loanId: Id<"loans">) {
  const loan = await ctx.db.get("loans", loanId);
  // Non-participants get NOT_FOUND so loan ids can't be probed.
  if (!loan || (loan.ownerId !== ctx.user._id && loan.borrowerId !== ctx.user._id)) {
    throw appError("NOT_FOUND", "We couldn't find that loan.");
  }
  return loan;
}

export const decide = authedMutation({
  args: {
    loanId: v.id("loans"),
    decision: v.union(v.literal("approve"), v.literal("decline")),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { loanId, decision, note }) => {
    const loan = await loadParticipantLoan(ctx, loanId);
    const today = todayUtc();
    const actor = loan.ownerId === ctx.user._id ? "owner" : "borrower";
    const to = nextStatus(decision, loan.status, actor, { startDate: loan.startDate, today });

    const limit = await rateLimiter.limit(ctx, "decideLoan", { key: ctx.user._id });
    if (!limit.ok) throw appError("RATE_LIMITED", "Slow down a little and try again.");

    const cleanNote = note ? cleanText(note).slice(0, LIMITS.declineNote.max) : undefined;

    if (decision === "approve") {
      if (loan.startDate < today) {
        throw appError("INVALID_RANGE", "These dates have already started. Ask for new dates instead.");
      }
      // A removed tool can still have a pending request (removal cancels them in
      // batches), so check the tool itself before lending it out.
      const tool = await ctx.db.get("tools", loan.toolId);
      if (!tool || tool.status !== "active") {
        throw appError("NOT_FOUND", "This tool is no longer listed.");
      }
      // Overlap check and status change in ONE serializable mutation:
      // two concurrent approvals can't both commit.
      const clash = conflictWith(await blockingLoans(ctx, loan.toolId), loan, today, loan._id);
      if (clash) {
        throw appError("DATE_CONFLICT", "You already lent this out for overlapping dates.", {
          conflict: clash,
        });
      }
    }

    await ctx.db.patch("loans", loan._id, {
      status: to,
      decidedAt: Date.now(),
      declineNote: decision === "decline" ? cleanNote : undefined,
    });
    await recordTransition(ctx, {
      loan: { ...loan, status: to },
      actorId: ctx.user._id,
      timelineType: decision === "approve" ? "approved" : "declined",
      eventType: decision === "approve" ? "loan.approved" : "loan.declined",
      recipientId: loan.borrowerId,
      note: cleanNote,
    });
  },
});

export const cancel = authedMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await loadParticipantLoan(ctx, loanId);
    const actor = loan.borrowerId === ctx.user._id ? "borrower" : "owner";
    const to = nextStatus("cancel", loan.status, actor, { startDate: loan.startDate, today: todayUtc() });
    await ctx.db.patch("loans", loan._id, { status: to, decidedAt: Date.now() });
    await recordTransition(ctx, {
      loan: { ...loan, status: to },
      actorId: ctx.user._id,
      timelineType: "cancelled",
      eventType: "loan.cancelled",
      recipientId: loan.ownerId,
    });
  },
});

export const markReturned = authedMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await loadParticipantLoan(ctx, loanId);
    const actor = loan.ownerId === ctx.user._id ? "owner" : "borrower";
    const to = nextStatus("return", loan.status, actor, { startDate: loan.startDate, today: todayUtc() });
    await ctx.db.patch("loans", loan._id, { status: to, returnedAt: Date.now() });
    await recordTransition(ctx, {
      loan: { ...loan, status: to },
      actorId: ctx.user._id,
      timelineType: "returned",
      eventType: "loan.returned",
      recipientId: loan.borrowerId,
    });
  },
});

// ---------- queries ----------

async function decorate(ctx: QueryCtx, loan: Doc<"loans">, today: string) {
  const [tool, owner, borrower] = await Promise.all([
    ctx.db.get("tools", loan.toolId),
    ctx.db.get("users", loan.ownerId),
    ctx.db.get("users", loan.borrowerId),
  ]);
  return {
    _id: loan._id,
    toolId: loan.toolId,
    toolName: tool?.name ?? "Removed tool",
    toolCategory: tool?.category ?? "other",
    toolRef: tool ? toolRef(tool.refNo) : "LL-????",
    ownerFirstName: owner?.firstName ?? "A neighbour",
    borrowerFirstName: borrower?.firstName ?? "A neighbour",
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    state: deriveLoanState(loan, today),
    message: loan.message,
    declineNote: loan.declineNote,
    lastReminderAt: loan.lastReminderAt,
    createdAt: loan.createdAt,
  };
}

export const myRequests = authedQuery({
  args: { today: todayArg },
  handler: async (ctx, { today: clientToday }) => {
    const today = resolveToday(clientToday);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", ctx.user._id))
      .order("desc")
      .take(100);
    return await Promise.all(
      loans.map(async (l) => ({
        ...(await decorate(ctx, l, today)),
        // Same rule as the owner's view: dates started without an answer.
        expired: l.status === "requested" && l.startDate < today,
      })),
    );
  },
});

export const incoming = authedQuery({
  args: { today: todayArg },
  handler: async (ctx, { today: clientToday }) => {
    const today = resolveToday(clientToday);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", ctx.user._id))
      .order("desc")
      .take(200);
    const approvedByTool = new Map<Id<"tools">, Doc<"loans">[]>();
    for (const l of loans) {
      if (l.status === "approved") {
        approvedByTool.set(l.toolId, [...(approvedByTool.get(l.toolId) ?? []), l]);
      }
    }
    const rows = await Promise.all(
      loans.map(async (l) => {
        const base = await decorate(ctx, l, today);
        const clash =
          l.status === "requested" ? conflictWith(approvedByTool.get(l.toolId) ?? [], l, today) : undefined;
        return {
          ...base,
          conflict: clash,
          expired: l.status === "requested" && l.startDate < today,
        };
      }),
    );
    return {
      // Same rule as the nav badge: a request whose start date has passed no longer needs an answer.
      needsAnswer: rows.filter((r) => r.state === "requested" && !r.expired),
      upcoming: rows.filter((r) => r.state === "upcoming"),
      current: rows.filter((r) => r.state === "current" || r.state === "overdue"),
      past: rows.filter((r) => ["declined", "cancelled", "returned"].includes(r.state) || r.expired),
    };
  },
});

export const active = authedQuery({
  args: { today: todayArg },
  handler: async (ctx, { today: clientToday }) => {
    const today = resolveToday(clientToday);
    const [lending, borrowing] = await Promise.all([
      ctx.db
        .query("loans")
        .withIndex("by_owner_status", (q) => q.eq("ownerId", ctx.user._id).eq("status", "approved"))
        .take(100),
      ctx.db
        .query("loans")
        .withIndex("by_borrower_status", (q) => q.eq("borrowerId", ctx.user._id).eq("status", "approved"))
        .take(100),
    ]);
    const order = { overdue: 0, current: 1, upcoming: 2 } as Record<string, number>;
    const sort = <T extends { state: string; endDate: string }>(rows: T[]) =>
      rows.sort((a, b) => (order[a.state] ?? 9) - (order[b.state] ?? 9) || a.endDate.localeCompare(b.endDate));
    return {
      today,
      lending: sort(await Promise.all(lending.map((l) => decorate(ctx, l, today)))),
      borrowing: sort(await Promise.all(borrowing.map((l) => decorate(ctx, l, today)))),
    };
  },
});

/** Timeline for one loan: visible to its two participants and to admins. */
export const timeline = authedQuery({
  args: { today: todayArg, loanId: v.id("loans") },
  handler: async (ctx, { loanId, today: clientToday }) => {
    const loan = await ctx.db.get("loans", loanId);
    const allowed =
      loan && (loan.ownerId === ctx.user._id || loan.borrowerId === ctx.user._id || ctx.user.role === "admin");
    if (!loan || !allowed) return null;
    const events = await ctx.db
      .query("loanEvents")
      .withIndex("by_loan", (q) => q.eq("loanId", loanId))
      .order("asc")
      .take(100);
    const actorNames = new Map<string, string>();
    for (const e of events) {
      if (e.actorId && !actorNames.has(e.actorId)) {
        actorNames.set(e.actorId, (await ctx.db.get("users", e.actorId))?.firstName ?? "Someone");
      }
    }
    return {
      loan: await decorate(ctx, loan, resolveToday(clientToday)),
      events: events.map((e) => ({
        _id: e._id,
        type: e.type,
        at: e.at,
        note: e.note,
        actor: e.actorId ? actorNames.get(e.actorId) : undefined,
      })),
    };
  },
});

/** Small, cheap query for nav badges. */
export const badgeCounts = authedQuery({
  args: { today: todayArg },
  handler: async (ctx, { today: clientToday }) => {
    const today = resolveToday(clientToday);
    const [needsAnswer, lending] = await Promise.all([
      ctx.db
        .query("loans")
        .withIndex("by_owner_status", (q) => q.eq("ownerId", ctx.user._id).eq("status", "requested"))
        .take(100),
      ctx.db
        .query("loans")
        .withIndex("by_owner_status", (q) => q.eq("ownerId", ctx.user._id).eq("status", "approved"))
        .take(100),
    ]);
    return {
      needsAnswer: needsAnswer.filter((l) => l.startDate >= today).length,
      overdue: lending.filter((l) => l.endDate < today).length,
    };
  },
});
