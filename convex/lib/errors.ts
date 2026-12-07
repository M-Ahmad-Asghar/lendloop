import { ConvexError } from "convex/values";

/**
 * Every error the client is expected to handle has a stable code.
 * The UI maps codes -> human copy (src/lib/errors.ts); unknown errors get a generic message.
 */
export type ErrorCode =
  | "UNAUTHENTICATED"
  | "USER_NOT_SYNCED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID_INPUT"
  | "INVALID_RANGE"
  | "DATE_CONFLICT"
  | "DUPLICATE_REQUEST"
  | "OWN_TOOL"
  | "ALREADY_DECIDED"
  | "INVALID_TRANSITION"
  | "TOOL_HAS_ACTIVE_LOANS"
  | "RATE_LIMITED";

export type AppErrorData = {
  code: ErrorCode;
  message: string;
  /** Optional structured detail, e.g. the conflicting range for DATE_CONFLICT. */
  conflict?: { startDate: string; endDate: string; overdue?: boolean };
  field?: string;
};

export function appError(
  code: ErrorCode,
  message: string,
  extra: Omit<AppErrorData, "code" | "message"> = {},
): ConvexError<AppErrorData> {
  return new ConvexError<AppErrorData>({ code, message, ...extra });
}
