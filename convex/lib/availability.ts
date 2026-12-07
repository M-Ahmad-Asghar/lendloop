import type { QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { addDays, deriveLoanState } from "./dates";
import { LIMITS } from "./validators";

/**
 * Approved loans that still occupy the tool (upcoming, current or overdue).
 * Overdue loans keep blocking the tool until the owner marks them returned.
 */
export async function blockingLoans(
  ctx: QueryCtx,
  toolId: Id<"tools">,
): Promise<Doc<"loans">[]> {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .take(200);
  // Every approved loan blocks: past-dated ones are overdue (not returned yet).
  return approved.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export type Occupied = { startDate: string; endDate: string; overdue: boolean; dueDate: string };

/**
 * The days a loan really occupies. An overdue loan's end is open: the tool is
 * still with the borrower, so it blocks the whole bookable window until the
 * owner marks it returned.
 */
export function occupiedRange(loan: Doc<"loans">, today: string): Occupied {
  const overdue = deriveLoanState(loan, today) === "overdue";
  return {
    startDate: loan.startDate,
    endDate: overdue ? addDays(today, LIMITS.maxAdvanceDays + LIMITS.maxLoanDays) : loan.endDate,
    overdue,
    dueDate: loan.endDate,
  };
}

export type Availability =
  | { state: "available" }
  | { state: "on_loan"; until: string; overdue: boolean };

export function availabilityFrom(loans: Doc<"loans">[], today: string): Availability {
  const current = loans.find((l) => {
    const s = deriveLoanState(l, today);
    return s === "current" || s === "overdue";
  });
  if (!current) return { state: "available" };
  return {
    state: "on_loan",
    until: current.endDate,
    overdue: deriveLoanState(current, today) === "overdue",
  };
}

/** 14-day strip starting today: true = booked. */
export function availabilityStrip(loans: Doc<"loans">[], today: string, days = 14): boolean[] {
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(today, i);
    return loans.some(
      (l) =>
        l.startDate <= day &&
        (day <= l.endDate || deriveLoanState(l, today) === "overdue"),
    );
  });
}
