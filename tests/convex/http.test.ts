import { describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { sign } from "../../convex/lib/hmac";
import { aliceTool, day, setup } from "./setup";

const SECRET = "inbound-test-secret";

async function signedFetch(
  t: Awaited<ReturnType<typeof setup>>["t"],
  path: string,
  opts: { eventId: string; eventType: string; body?: unknown; secret?: string; skew?: number; tamper?: boolean },
) {
  const rawBody = opts.body === undefined ? "" : JSON.stringify(opts.body);
  const timestamp = String(Math.floor(Date.now() / 1000) + (opts.skew ?? 0));
  const signature = await sign(opts.secret ?? SECRET, {
    eventId: opts.eventId,
    eventType: opts.eventType,
    timestamp,
    rawBody,
  });
  return t.fetch(path, {
    method: opts.body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      "X-LendLoop-Event-Id": opts.eventId,
      "X-LendLoop-Event-Type": opts.eventType,
      "X-LendLoop-Timestamp": timestamp,
      "X-LendLoop-Signature": signature,
    },
    body: opts.body === undefined ? undefined : opts.tamper ? rawBody.replace("sent", "failed") : rawBody,
  });
}

async function overdueLoan() {
  const ctx = await setup();
  vi.stubEnv("N8N_INBOUND_SECRET", SECRET);
  const toolId = await aliceTool(ctx.as);
  // Insert an overdue approved loan directly (dates in the past can't be requested).
  const loanId = await ctx.t.run(async (db) => {
    const users = await db.db.query("users").collect();
    const alice = users.find((u) => u.email === "alice@test.dev")!;
    const bob = users.find((u) => u.email === "bob@test.dev")!;
    return db.db.insert("loans", {
      toolId,
      ownerId: alice._id,
      borrowerId: bob._id,
      startDate: day(-5),
      endDate: day(-2),
      status: "approved",
      createdAt: Date.now(),
    });
  });
  return { ...ctx, loanId };
}

describe("n8n -> Convex inbound endpoints", () => {
  test("bad signature, stale timestamp and tampered body are all 401", async () => {
    const { t, loanId } = await overdueLoan();
    const body = { idempotencyKey: `reminder:${loanId}:${day(0)}:email`, loanId, status: "sent", channel: "email" };
    const common = { eventId: "e1", eventType: "reminder.recorded", body };
    expect((await signedFetch(t, "/n8n/reminders", { ...common, secret: "wrong" })).status).toBe(401);
    expect((await signedFetch(t, "/n8n/reminders", { ...common, skew: -400 })).status).toBe(401);
    expect((await signedFetch(t, "/n8n/reminders", { ...common, tamper: true })).status).toBe(401);
    const rows = await t.run((ctx) => ctx.db.query("reminders").collect());
    expect(rows).toHaveLength(0);
  });

  test("reminder write-back is idempotent: retries create one row; reused key with new payload is 409", async () => {
    const { t, as, loanId } = await overdueLoan();
    const key = `reminder:${loanId}:${day(0)}:email`;
    const body = { idempotencyKey: key, loanId, status: "sent", channel: "email" };

    const first = await signedFetch(t, "/n8n/reminders", { eventId: "e1", eventType: "reminder.recorded", body });
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ result: "recorded" });

    // n8n retry of the same delivery (same eventId)
    const retry = await signedFetch(t, "/n8n/reminders", { eventId: "e1", eventType: "reminder.recorded", body });
    expect(await retry.json()).toEqual({ result: "duplicate" });

    // a re-run of the workflow (new eventId, same business key + payload)
    const rerun = await signedFetch(t, "/n8n/reminders", { eventId: "e2", eventType: "reminder.recorded", body });
    expect(rerun.status).toBe(200);
    expect(await rerun.json()).toEqual({ result: "duplicate" });

    // same business key, different payload -> conflict, flagged
    const clash = await signedFetch(t, "/n8n/reminders", {
      eventId: "e3",
      eventType: "reminder.recorded",
      body: { ...body, status: "failed" },
    });
    expect(clash.status).toBe(409);

    const rows = await t.run((ctx) => ctx.db.query("reminders").collect());
    expect(rows).toHaveLength(1);
    const timeline = await as("bob").query(api.loans.timeline, { loanId });
    expect(timeline!.events.filter((e) => e.type === "reminder_sent")).toHaveLength(1);
    expect(timeline!.loan.lastReminderAt).toBeTypeOf("number");
  });

  test("a failed reminder can be upgraded to sent by a later run the same day (and only that way)", async () => {
    const { t, loanId } = await overdueLoan();
    const key = `reminder:${loanId}:${day(0)}:email`;
    const base = { idempotencyKey: key, loanId, channel: "email" };
    const failed = await signedFetch(t, "/n8n/reminders", { eventId: "f1", eventType: "reminder.recorded", body: { ...base, status: "failed" } });
    expect(failed.status).toBe(200);
    const sent = await signedFetch(t, "/n8n/reminders", { eventId: "f2", eventType: "reminder.recorded", body: { ...base, status: "sent" } });
    expect(sent.status).toBe(200);
    const back = await signedFetch(t, "/n8n/reminders", { eventId: "f3", eventType: "reminder.recorded", body: { ...base, status: "failed" } });
    expect(back.status).toBe(409);
    const rows = await t.run((ctx) => ctx.db.query("reminders").collect());
    expect(rows.map((r) => r.status)).toEqual(["sent"]);
  });

  test("overdue list is signed, minimal, and skips loans already reminded today", async () => {
    const { t, loanId } = await overdueLoan();
    expect((await t.fetch("/n8n/overdue-loans")).status).toBe(401);

    const res = await signedFetch(t, "/n8n/overdue-loans", { eventId: "list1", eventType: "overdue.list" });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.loans).toHaveLength(1);
    expect(Object.keys(data.loans[0]).sort()).toEqual([
      "borrower",
      "daysOverdue",
      "endDate",
      "idempotencyKey",
      "loanId",
      "toolName",
    ]);
    expect(data.loans[0].daysOverdue).toBe(2);

    await signedFetch(t, "/n8n/reminders", {
      eventId: "e1",
      eventType: "reminder.recorded",
      body: { idempotencyKey: data.loans[0].idempotencyKey, loanId, status: "sent", channel: "email" },
    });
    const again = await (await signedFetch(t, "/n8n/overdue-loans", { eventId: "list2", eventType: "overdue.list" })).json();
    expect(again.loans).toHaveLength(0);
  });

  test("workflow errors are recorded for the admin view", async () => {
    const { t, as } = await overdueLoan();
    const res = await signedFetch(t, "/n8n/workflow-errors", {
      eventId: "err1",
      eventType: "workflow.error",
      body: { workflow: "Loan event notification", node: "Send email", message: "SMTP timeout" },
    });
    expect(res.status).toBe(200);
    const { workflowErrors } = await as("admin").query(api.admin.automation, {});
    expect(workflowErrors[0].message).toBe("SMTP timeout");
  });
});
