import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import type { EventType, LoanEventType } from "./validators";

/**
 * Called inside the SAME mutation that changes a loan's status, so that
 * (1) the status patch, (2) the audit/timeline row and (3) the outbox row
 * commit atomically, or not at all. Delivery is scheduled from here too;
 * Convex only runs the scheduled function if this mutation commits.
 */
export async function recordTransition(
  ctx: MutationCtx,
  args: {
    loan: Doc<"loans">;
    actorId: Id<"users"> | undefined;
    timelineType: LoanEventType;
    eventType: EventType;
    recipientId: Id<"users">;
    note?: string;
  },
) {
  const now = Date.now();
  await ctx.db.insert("loanEvents", {
    loanId: args.loan._id,
    actorId: args.actorId,
    type: args.timelineType,
    at: now,
    note: args.note,
  });

  const [recipient, tool] = await Promise.all([
    ctx.db.get("users", args.recipientId),
    ctx.db.get("tools", args.loan.toolId),
  ]);
  if (!recipient || !tool) return; // nothing to notify (should not happen)

  const eventId = crypto.randomUUID();
  // Minimal payload (data minimisation): only what a notification needs.
  const payload = JSON.stringify({
    eventId,
    eventType: args.eventType,
    occurredAt: new Date(now).toISOString(),
    recipient: { email: recipient.email, firstName: recipient.firstName },
    tool: { name: tool.name },
    loan: {
      id: args.loan._id,
      startDate: args.loan.startDate,
      endDate: args.loan.endDate,
    },
  });

  const automationEventId = await ctx.db.insert("automationEvents", {
    eventId,
    loanId: args.loan._id,
    type: args.eventType,
    payload,
    status: "pending",
    attempts: 0,
    nextAttemptAt: now,
    createdAt: now,
  });
  await ctx.db.insert("loanEvents", {
    loanId: args.loan._id,
    type: "notification_queued",
    at: now,
  });
  await ctx.scheduler.runAfter(0, internal.outbox.deliver, { automationEventId });
}
