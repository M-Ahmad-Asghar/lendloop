import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "../_generated/api";

export const rateLimiter = new RateLimiter(components.rateLimiter, {
  // Abuse-sensitive writes, per user.
  createLoanRequest: { kind: "token bucket", rate: 10, period: HOUR, capacity: 5 },
  createTool: { kind: "token bucket", rate: 10, period: HOUR, capacity: 5 },
  decideLoan: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 20 },
});
