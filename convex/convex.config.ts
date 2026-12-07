import { defineApp } from "convex/server";
import { v } from "convex/values";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";

/**
 * Typed environment. All optional so a fresh clone deploys; features that need a
 * value (n8n delivery, inbound verification) fail closed and visibly without it.
 */
const app = defineApp({
  env: {
    ADMIN_EMAILS: v.optional(v.string()), // comma-separated allowlist
    N8N_WEBHOOK_URL: v.optional(v.string()),
    N8N_OUTBOUND_SECRET: v.optional(v.string()),
    N8N_INBOUND_SECRET: v.optional(v.string()),
    N8N_INBOUND_SECRET_PREVIOUS: v.optional(v.string()), // accepted during rotation
  },
});
app.use(rateLimiter);

export default app;
