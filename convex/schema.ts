import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  automationStatus,
  category,
  condition,
  eventType,
  loanEventType,
  loanStatus,
  role,
} from "./lib/validators";

export default defineSchema({
  users: defineTable({
    clerkId: v.string(), // identity.subject
    email: v.string(),
    firstName: v.string(),
    role, // "user" | "admin" — assigned server-side from ADMIN_EMAILS only
    isTrustedLender: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_clerkId", ["clerkId"])
    .index("by_email", ["email"]),

  tools: defineTable({
    refNo: v.number(), // human catalogue reference, shown as LL-0042
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    status: v.union(v.literal("active"), v.literal("removed")),
    removedAt: v.optional(v.number()),
    removedBy: v.optional(v.id("users")),
    removedReason: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_refNo", ["refNo"])
    // Kept alongside by_status_category for newest-first ordering of the catalogue.
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes
    .index("by_status", ["status"])
    .index("by_status_category", ["status", "category"])
    .index("by_owner_status", ["ownerId", "status"])
    .searchIndex("search_name", {
      searchField: "name",
      filterFields: ["status", "category"],
    }),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(), // YYYY-MM-DD, UTC calendar day
    endDate: v.string(), // inclusive
    status: loanStatus,
    message: v.optional(v.string()),
    declineNote: v.optional(v.string()),
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
    lastReminderAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_tool_status", ["toolId", "status"])
    .index("by_owner_status", ["ownerId", "status"])
    .index("by_borrower_status", ["borrowerId", "status"])
    // by_borrower / by_owner give newest-first lists across all statuses.
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes
    .index("by_borrower", ["borrowerId"])
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes
    .index("by_owner", ["ownerId"])
    .index("by_status_endDate", ["status", "endDate"]),

  // Audit trail + per-loan timeline. Append-only.
  loanEvents: defineTable({
    loanId: v.id("loans"),
    actorId: v.optional(v.id("users")), // undefined = system / automation
    type: loanEventType,
    at: v.number(),
    note: v.optional(v.string()),
  }).index("by_loan", ["loanId"]),

  // Transactional outbox: written in the same mutation as the state change.
  automationEvents: defineTable({
    eventId: v.string(), // uuid, sent as X-LendLoop-Event-Id, delivery dedupe key
    loanId: v.id("loans"),
    type: eventType,
    payload: v.string(), // exact JSON body that gets signed + sent
    status: automationStatus,
    attempts: v.number(),
    nextAttemptAt: v.optional(v.number()),
    lastError: v.optional(v.string()),
    deliveredAt: v.optional(v.number()),
    notifiedAt: v.optional(v.number()), // n8n callback: notification actually sent
    createdAt: v.number(),
  })
    .index("by_eventId", ["eventId"])
    .index("by_loan", ["loanId"])
    .index("by_status_nextAttemptAt", ["status", "nextAttemptAt"]),

  // Business idempotency for reminders: one per loan per UTC day per channel.
  reminders: defineTable({
    idempotencyKey: v.string(), // reminder:{loanId}:{YYYY-MM-DD}:{channel}
    payloadHash: v.string(),
    loanId: v.id("loans"),
    status: v.union(v.literal("sent"), v.literal("failed")),
    channel: v.string(),
    sentAt: v.number(),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),

  // Inbound delivery dedupe for signed n8n -> Convex calls.
  inboundEvents: defineTable({
    eventId: v.string(),
    eventType: v.string(),
    payloadHash: v.string(),
    receivedAt: v.number(),
  }).index("by_eventId", ["eventId"]),

  workflowErrors: defineTable({
    workflow: v.string(),
    executionId: v.optional(v.string()),
    node: v.optional(v.string()),
    message: v.string(),
    at: v.number(),
  }).index("by_at", ["at"]),
});
