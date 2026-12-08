import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import { sign } from "../../convex/lib/hmac";
import { aliceTool, day, setup } from "./setup";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function requestLoan() {
  const ctx = await setup();
  vi.stubEnv("N8N_WEBHOOK_URL", "https://n8n.test/webhook/lendloop");
  vi.stubEnv("N8N_OUTBOUND_SECRET", "outbound-secret");
  const toolId = await aliceTool(ctx.as);
  const loanId = await ctx.as("bob").mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) });
  return { ...ctx, loanId };
}

const events = (t: Awaited<ReturnType<typeof setup>>["t"]) =>
  t.run((ctx) => ctx.db.query("automationEvents").collect());

describe("Convex -> n8n outbox delivery", () => {
  test("signs the exact body it sends", async () => {
    const fetchMock = vi.fn(async (...args: [string, RequestInit]) => { void args; return new Response("ok", { status: 200 }); });
    vi.stubGlobal("fetch", fetchMock);
    const { t } = await requestLoan();
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const [, init] = fetchMock.mock.calls[0];
    const h = init.headers as Record<string, string>;
    const expected = await sign("outbound-secret", {
      eventId: h["X-LendLoop-Event-Id"],
      eventType: h["X-LendLoop-Event-Type"],
      timestamp: h["X-LendLoop-Timestamp"],
      rawBody: init.body as string,
    });
    expect(h["X-LendLoop-Signature"]).toBe(expected);
    expect(h["X-LendLoop-Event-Type"]).toBe("loan.requested");
  });

  test("500, 500, 200 -> delivered after 3 attempts, with retry visible in the timeline", async () => {
    const statuses = [500, 500, 200];
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: statuses.shift() ?? 200 })));
    const { t, as, loanId } = await requestLoan();
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const [ev] = await events(t);
    expect(ev.status).toBe("delivered");
    expect(ev.attempts).toBe(3);
    const types = (await as("bob").query(api.loans.timeline, { loanId }))!.events.map((e) => e.type);
    expect(types).toEqual(["requested", "notification_queued", "notification_retrying", "notification_delivered"]);
  });

  test("permanent 400 fails immediately and is visible to admins", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("bad payload", { status: 400 })));
    const { t, as } = await requestLoan();
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const [ev] = await events(t);
    expect(ev.status).toBe("failed");
    expect(ev.attempts).toBe(1);
    expect(ev.lastError).toContain("HTTP 400");
    const { counts } = await as("admin").query(api.admin.automation, {});
    expect(counts.failed).toBe(1);
  });

  test("404 while the n8n workflow is unpublished is retried, then delivers", async () => {
    const statuses = [404, 401, 200];
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: statuses.shift() ?? 200 })));
    const { t } = await requestLoan();
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const [ev] = await events(t);
    expect(ev.status).toBe("delivered");
    expect(ev.attempts).toBe(3);
  });

  test("n8n down: retries with backoff, gives up after 5 attempts, admin can retry", async () => {
    let down = true;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        if (down) throw new TypeError("fetch failed: ECONNREFUSED");
        return new Response("ok");
      }),
    );
    const { t, as } = await requestLoan();
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    let [ev] = await events(t);
    expect(ev.status).toBe("failed");
    expect(ev.attempts).toBe(5);

    down = false;
    await as("admin").mutation(api.admin.retryEvent, { automationEventId: ev._id });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    [ev] = await events(t);
    expect(ev.status).toBe("delivered");
  });

  test("recovery cron re-enqueues stranded pending events", async () => {
    const fetchMock = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);
    const { t } = await requestLoan();
    // Simulate a lost scheduled job: wipe the schedule by marking the event as old.
    await t.run(async (ctx) => {
      const [ev] = await ctx.db.query("automationEvents").collect();
      await ctx.db.patch("automationEvents", ev._id, { nextAttemptAt: Date.now() - 60 * 60_000 });
    });
    const { internal } = await import("../../convex/_generated/api");
    const n = await t.mutation(internal.outbox.recoverStranded, {});
    expect(n).toBe(1);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const [ev] = await events(t);
    expect(ev.status).toBe("delivered");
  });
});
