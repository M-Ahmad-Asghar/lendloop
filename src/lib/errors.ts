import { ConvexError } from "convex/values";
import type { AppErrorData, ErrorCode } from "../../convex/lib/errors";
import { rangeLabel, shortDate } from "./dates";

export type FriendlyError = { code: ErrorCode | "UNKNOWN"; message: string; field?: string };

/**
 * Turns any thrown error into copy a person can act on (rule 10): what happened,
 * then what to do next. Unknown errors get a safe generic message (no internals).
 */
export function toFriendlyError(err: unknown): FriendlyError {
  if (!(err instanceof ConvexError)) {
    return { code: "UNKNOWN", message: "Something went wrong on our side. Please try again." };
  }
  const data = err.data as AppErrorData;
  const c = data.conflict;
  const say = (message: string): FriendlyError => ({ code: data.code, message, field: data.field });
  switch (data.code) {
    case "DATE_CONFLICT":
      if (c?.overdue) {
        return say(`It hasn't come back from its last loan yet (due ${shortDate(c.endDate)}). You can ask again once it's returned.`);
      }
      return say(c ? `Already booked ${rangeLabel(c.startDate, c.endDate)}. Pick dates around it.` : data.message);
    case "DUPLICATE_REQUEST":
      return say(c ? `You already asked for ${rangeLabel(c.startDate, c.endDate)}. You'll find it in My requests.` : data.message);
    case "INVALID_RANGE":
      return say(`${data.message} Adjust the dates and try again.`);
    case "INVALID_INPUT":
      return say(data.message);
    case "ALREADY_DECIDED":
      return say("This request was already answered. The list has been refreshed.");
    case "INVALID_TRANSITION":
      return say(`${data.message} The page shows the latest status.`);
    case "TOOL_HAS_ACTIVE_LOANS":
      return say("This tool is lent out. Mark the loan returned first, then you can remove it.");
    case "OWN_TOOL":
      return say("This is your own tool, so there's nothing to borrow.");
    case "NOT_FOUND":
      return say("We couldn't find that any more. It may have been removed. Go back and pick another.");
    case "RATE_LIMITED":
      return say("That's a lot in a short time. Take a breather and try again in a few minutes.");
    case "UNAUTHENTICATED":
      return say("Your session ended. Please sign in again.");
    case "USER_NOT_SYNCED":
      return say("We're still setting up your account. Try again in a moment.");
    case "FORBIDDEN":
      return say("You don't have permission to do that.");
    default:
      return { code: "UNKNOWN", message: "Something went wrong on our side. Please try again." };
  }
}
