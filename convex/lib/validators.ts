import { v, type Infer } from "convex/values";

export const CATEGORIES = [
  "power_tools",
  "hand_tools",
  "garden",
  "kitchen",
  "camping",
  "cleaning",
  "other",
] as const;
export const CONDITIONS = ["new", "good", "fair", "worn"] as const;

export const category = v.union(...CATEGORIES.map((c) => v.literal(c)));
export const condition = v.union(...CONDITIONS.map((c) => v.literal(c)));
export const role = v.union(v.literal("user"), v.literal("admin"));

export const loanStatus = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);

export const eventType = v.union(
  v.literal("loan.requested"),
  v.literal("loan.approved"),
  v.literal("loan.declined"),
  v.literal("loan.cancelled"),
  v.literal("loan.returned"),
);

export const loanEventType = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
  v.literal("notification_queued"),
  v.literal("notification_delivered"),
  v.literal("notification_sent"),
  v.literal("notification_retrying"),
  v.literal("notification_failed"),
  v.literal("reminder_sent"),
  v.literal("reminder_failed"),
);

export const automationStatus = v.union(
  v.literal("pending"),
  v.literal("delivered"),
  v.literal("failed"),
);

export type Category = Infer<typeof category>;
export type Condition = Infer<typeof condition>;
export type LoanStatus = Infer<typeof loanStatus>;
export type EventType = Infer<typeof eventType>;
export type LoanEventType = Infer<typeof loanEventType>;

export const LIMITS = {
  toolName: { min: 2, max: 60 },
  description: { max: 280 },
  message: { max: 280 },
  declineNote: { max: 140 },
  removeReason: { min: 3, max: 200 },
  maxLoanDays: 14,
  maxAdvanceDays: 90,
  /** Convex -> n8n delivery attempts before an event is marked failed. */
  deliveryAttempts: 5,
} as const;

/** Optional UTC "YYYY-MM-DD" from the client; see resolveToday in ./dates. */
export const todayArg = v.optional(v.string());
