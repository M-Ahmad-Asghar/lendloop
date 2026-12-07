import { v } from "convex/values";
import { query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { authedMutation, authedQuery } from "./lib/functions";
import { appError } from "./lib/errors";
import { resolveToday } from "./lib/dates";
import { availabilityFrom, availabilityStrip, blockingLoans, occupiedRange } from "./lib/availability";
import { category, condition, LIMITS, todayArg, type Category } from "./lib/validators";
import { cleanText, toolRef } from "./lib/format";
import { rateLimiter } from "./lib/rateLimits";
import { recordTransition } from "./lib/outbox";
import type { MutationCtx } from "./_generated/server";

/**
 * PUBLIC (no auth). Data minimisation is enforced by the `returns` validator:
 * Convex rejects any extra field, so owner, dates and borrowers can never leak here.
 */
export const publicList = query({
  args: { today: todayArg, category: v.optional(category) },
  returns: v.array(
    v.object({
      id: v.id("tools"),
      name: v.string(),
      category,
      isAvailableNow: v.boolean(),
    }),
  ),
  handler: async (ctx, args) => {
    // "today" comes from the client (clamped server-side), so the cached result
    // refreshes when the day changes (ADR 0005).
    // resolveToday only reads the clock as a fallback when the client sends nothing.
    // eslint-disable-next-line @convex-dev/no-time-or-random-in-queries
    const today = resolveToday(args.today);
    const tools = args.category
      ? await ctx.db
          .query("tools")
          .withIndex("by_status_category", (q) =>
            q.eq("status", "active").eq("category", args.category as Category),
          )
          .order("desc")
          .take(60)
      : await ctx.db
          .query("tools")
          .withIndex("by_status", (q) => q.eq("status", "active"))
          .order("desc")
          .take(60);
    return await Promise.all(
      tools.map(async (t) => {
        const loans = await blockingLoans(ctx, t._id);
        return {
          id: t._id,
          name: t.name,
          category: t.category,
          isAvailableNow: availabilityFrom(loans, today).state === "available",
        };
      }),
    );
  },
});

async function ownerSummary(ctx: { db: { get: (id: Id<"users">) => Promise<Doc<"users"> | null> } }, ownerId: Id<"users">) {
  const owner = await ctx.db.get(ownerId);
  return { firstName: owner?.firstName ?? "A neighbour", isTrustedLender: owner?.isTrustedLender ?? false };
}

export const browse = authedQuery({
  args: {
    today: todayArg,
    category: v.optional(category),
    search: v.optional(v.string()),
    availableOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const today = resolveToday(args.today);
    const search = args.search?.trim().slice(0, 60);
    let tools: Doc<"tools">[];
    if (search) {
      tools = await ctx.db
        .query("tools")
        .withSearchIndex("search_name", (q) => {
          const base = q.search("name", search).eq("status", "active");
          return args.category ? base.eq("category", args.category) : base;
        })
        .take(48);
    } else if (args.category) {
      tools = await ctx.db
        .query("tools")
        .withIndex("by_status_category", (q) =>
          q.eq("status", "active").eq("category", args.category as Category),
        )
        .order("desc")
        .take(48);
    } else {
      tools = await ctx.db
        .query("tools")
        .withIndex("by_status", (q) => q.eq("status", "active"))
        .order("desc")
        .take(48);
    }

    const rows = await Promise.all(
      tools.map(async (t) => {
        const loans = await blockingLoans(ctx, t._id);
        return {
          _id: t._id,
          ref: toolRef(t.refNo),
          name: t.name,
          category: t.category,
          condition: t.condition,
          isMine: t.ownerId === ctx.user._id,
          owner: await ownerSummary(ctx, t.ownerId),
          availability: availabilityFrom(loans, today),
          strip: availabilityStrip(loans, today),
        };
      }),
    );
    return args.availableOnly ? rows.filter((r) => r.availability.state === "available") : rows;
  },
});

export const get = authedQuery({
  // A string, not v.id(): a mistyped link should show "not found", not a server error.
  args: { today: todayArg, toolId: v.string() },
  handler: async (ctx, { toolId: rawId, today: clientToday }) => {
    const toolId = ctx.db.normalizeId("tools", rawId);
    const tool = toolId ? await ctx.db.get("tools", toolId) : null;
    if (!tool || tool.status !== "active") return null;
    const today = resolveToday(clientToday);
    const loans = await blockingLoans(ctx, tool._id);
    const myOpen = await ctx.db
      .query("loans")
      .withIndex("by_borrower_status", (q) => q.eq("borrowerId", ctx.user._id).eq("status", "requested"))
      .take(50);
    return {
      _id: tool._id,
      ref: toolRef(tool.refNo),
      name: tool.name,
      category: tool.category,
      condition: tool.condition,
      description: tool.description,
      isMine: tool.ownerId === ctx.user._id,
      owner: await ownerSummary(ctx, tool.ownerId),
      availability: availabilityFrom(loans, today),
      // Booked ranges only: never who borrowed it. Overdue loans block until returned.
      booked: loans.map((l) => occupiedRange(l, today)),
      myPendingRequests: myOpen
        .filter((l) => l.toolId === tool._id)
        .map((l) => ({ _id: l._id, startDate: l.startDate, endDate: l.endDate })),
      today,
    };
  },
});

export const mine = authedQuery({
  args: { today: todayArg },
  handler: async (ctx, { today: clientToday }) => {
    const today = resolveToday(clientToday);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner_status", (q) => q.eq("ownerId", ctx.user._id).eq("status", "active"))
      .order("desc")
      .take(100);
    return await Promise.all(
      tools.map(async (t) => {
        const loans = await blockingLoans(ctx, t._id);
        const pending = await ctx.db
          .query("loans")
          .withIndex("by_tool_status", (q) => q.eq("toolId", t._id).eq("status", "requested"))
          .take(50);
        return {
          _id: t._id,
          ref: toolRef(t.refNo),
          name: t.name,
          category: t.category,
          condition: t.condition,
          description: t.description,
          availability: availabilityFrom(loans, today),
          strip: availabilityStrip(loans, today),
          // Expired requests (start date passed) don't need an answer any more.
          pendingCount: pending.filter((l) => l.startDate >= today).length,
          // Any approved loan (upcoming, current or overdue) blocks removal.
          activeLoanCount: loans.length,
        };
      }),
    );
  },
});

const toolFields = {
  name: v.string(),
  category,
  condition,
  description: v.string(),
};

function validateToolInput(input: { name: string; description: string }) {
  const name = cleanText(input.name);
  const description = input.description.trim();
  if (name.length < LIMITS.toolName.min || name.length > LIMITS.toolName.max) {
    throw appError("INVALID_INPUT", `Name must be ${LIMITS.toolName.min}–${LIMITS.toolName.max} characters.`, { field: "name" });
  }
  if (description.length > LIMITS.description.max) {
    throw appError("INVALID_INPUT", `Notes can be at most ${LIMITS.description.max} characters.`, { field: "description" });
  }
  return { name, description };
}

export const create = authedMutation({
  args: toolFields,
  handler: async (ctx, args) => {
    const { name, description } = validateToolInput(args);
    const limit = await rateLimiter.limit(ctx, "createTool", { key: ctx.user._id });
    if (!limit.ok) throw appError("RATE_LIMITED", "You're listing tools very quickly. Try again in a bit.");
    const last = await ctx.db.query("tools").withIndex("by_refNo").order("desc").first();
    return await ctx.db.insert("tools", {
      refNo: (last?.refNo ?? 0) + 1,
      ownerId: ctx.user._id,
      name,
      category: args.category,
      condition: args.condition,
      description,
      status: "active",
      createdAt: Date.now(),
    });
  },
});

async function getOwnTool(ctx: MutationCtx & { user: Doc<"users"> }, toolId: Id<"tools">) {
  const tool = await ctx.db.get("tools", toolId);
  if (!tool || tool.status !== "active") throw appError("NOT_FOUND", "That tool doesn't exist any more.");
  if (tool.ownerId !== ctx.user._id) throw appError("FORBIDDEN", "Only the owner can change this tool.");
  return tool;
}

export const update = authedMutation({
  args: { toolId: v.id("tools"), ...toolFields },
  handler: async (ctx, { toolId, ...args }) => {
    await getOwnTool(ctx, toolId);
    const { name, description } = validateToolInput(args);
    await ctx.db.patch("tools", toolId, { name, description, category: args.category, condition: args.condition });
  },
});

/**
 * Soft-delete. Blocked while an approved loan is upcoming/current/overdue
 * (we never silently cancel someone's confirmed plans). Pending requests are
 * cancelled by the system and the borrowers are notified.
 */
export async function removeToolAndCancelRequests(
  ctx: MutationCtx,
  tool: Doc<"tools">,
  actor: { id: Id<"users">; reason?: string },
) {
  const blocking = await blockingLoans(ctx, tool._id);
  if (blocking.length > 0) {
    throw appError(
      "TOOL_HAS_ACTIVE_LOANS",
      "This tool has an approved loan. Wait until it's returned before removing it.",
    );
  }
  const pending = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", tool._id).eq("status", "requested"))
    .take(100);
  for (const loan of pending) {
    await ctx.db.patch("loans", loan._id, { status: "cancelled", decidedAt: Date.now() });
    await recordTransition(ctx, {
      loan: { ...loan, status: "cancelled" },
      actorId: undefined,
      timelineType: "cancelled",
      eventType: "loan.cancelled",
      recipientId: loan.borrowerId,
      note: "Tool was removed from LendLoop",
    });
  }
  await ctx.db.patch("tools", tool._id, {
    status: "removed",
    removedAt: Date.now(),
    removedBy: actor.id,
    removedReason: actor.reason,
  });
  return { cancelledRequests: pending.length };
}

export const remove = authedMutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const tool = await getOwnTool(ctx, toolId);
    return await removeToolAndCancelRequests(ctx, tool, { id: ctx.user._id, reason: "Removed by owner" });
  },
});
