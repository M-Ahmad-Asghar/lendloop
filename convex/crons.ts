import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Outbox safety net. Reminders are owned by the n8n Schedule Trigger, not by Convex.
crons.interval("recover stranded automation events", { minutes: 5 }, internal.outbox.recoverStranded, {});

export default crons;
