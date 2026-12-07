import type { LoanStatus } from "./validators";
import { appError } from "./errors";

/**
 * The single source of truth for loan transitions.
 * Each edge names the action, who may perform it, and an optional date guard.
 *
 *   requested --approve(owner)-------------> approved --return(owner, started)--> returned
 *   requested --decline(owner)-------------> declined
 *   requested --cancel(borrower)-----------> cancelled
 *   approved  --cancel(borrower, !started)-> cancelled
 *   requested --cancel(system: tool removed)-> cancelled
 */
export type LoanAction = "approve" | "decline" | "cancel" | "return";
export type Actor = "owner" | "borrower" | "system";

type Edge = { from: LoanStatus; to: LoanStatus; actors: readonly Actor[] };

export const TRANSITIONS: Record<LoanAction, readonly Edge[]> = {
  approve: [{ from: "requested", to: "approved", actors: ["owner"] }],
  decline: [{ from: "requested", to: "declined", actors: ["owner"] }],
  cancel: [
    { from: "requested", to: "cancelled", actors: ["borrower", "system"] },
    { from: "approved", to: "cancelled", actors: ["borrower"] },
  ],
  return: [{ from: "approved", to: "returned", actors: ["owner"] }],
};

export function nextStatus(
  action: LoanAction,
  from: LoanStatus,
  actor: Actor,
  dates: { startDate: string; today: string },
): LoanStatus {
  const edge = TRANSITIONS[action].find((e) => e.from === from);
  if (!edge) {
    if (
      (action === "approve" || action === "decline") &&
      from !== "requested"
    ) {
      throw appError("ALREADY_DECIDED", "This request has already been answered.");
    }
    throw appError(
      "INVALID_TRANSITION",
      `A ${from} loan can't be ${action === "return" ? "returned" : action + "d"}.`,
    );
  }
  if (!edge.actors.includes(actor)) {
    throw appError("FORBIDDEN", "You can't do that on this loan.");
  }
  // Date guards
  if (action === "cancel" && from === "approved" && dates.today >= dates.startDate) {
    throw appError(
      "INVALID_TRANSITION",
      "This loan has already started, so it can't be cancelled. Ask the owner to mark it returned.",
    );
  }
  if (action === "return" && dates.today < dates.startDate) {
    throw appError("INVALID_TRANSITION", "This loan hasn't started yet.");
  }
  return edge.to;
}
