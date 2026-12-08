import { describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import { resolveToday } from "../../convex/lib/dates";
import { aliceTool, day, errorCode, setup } from "./setup";

/** An approved loan that ended two days ago and was never marked returned. */
async function withOverdueLoan() {
  const ctx = await setup();
  const toolId = await aliceTool(ctx.as);
  const loanId = await ctx.t.run(async ({ db }) => {
    const users = await db.query("users").collect();
    const alice = users.find((u) => u.email === "alice@test.dev")!;
    const bob = users.find((u) => u.email === "bob@test.dev")!;
    return db.insert("loans", {
      toolId,
      ownerId: alice._id,
      borrowerId: bob._id,
      startDate: day(-5),
      endDate: day(-2),
      status: "approved",
      createdAt: Date.now(),
    });
  });
  return { ...ctx, toolId, loanId };
}

describe("overdue loans keep the tool occupied", () => {
  test("a tool that hasn't come back can't be requested for later dates", async () => {
    const { as, toolId } = await withOverdueLoan();
    const p = as("carol").mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(3) });
    expect(await errorCode(p)).toBe("DATE_CONFLICT");
    try {
      await as("carol").mutation(api.loans.request, { toolId, startDate: day(20), endDate: day(22) });
    } catch (e) {
      const conflict = (e as { data: { conflict: unknown } }).data.conflict;
      // The real loan dates are reported, flagged as overdue, never an invented end date.
      expect(conflict).toEqual({ startDate: day(-5), endDate: day(-2), overdue: true });
    }
  });

  test("tool detail lists the overdue loan as blocking every bookable day", async () => {
    const { as, toolId } = await withOverdueLoan();
    const tool = (await as("carol").query(api.tools.get, { toolId }))!;
    expect(tool.availability).toMatchObject({ state: "on_loan", overdue: true });
    expect(tool.booked).toHaveLength(1);
    expect(tool.booked[0]).toMatchObject({ overdue: true, dueDate: day(-2) });
    expect(tool.booked[0].endDate > day(90)).toBe(true);
  });

  test("once it is marked returned, the dates free up", async () => {
    const { as, toolId, loanId } = await withOverdueLoan();
    await as("alice").mutation(api.loans.markReturned, { loanId });
    await as("carol").mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(3) });
  });
});

describe("date-dependent queries take today as an argument", () => {
  test("resolveToday accepts the client's UTC date within ±1 day, else uses the server's", () => {
    const now = Date.parse("2026-12-07T12:00:00Z");
    expect(resolveToday("2026-12-08", now)).toBe("2026-12-08");
    expect(resolveToday("2026-12-06", now)).toBe("2026-12-06");
    expect(resolveToday("2026-12-20", now)).toBe("2026-12-07");
    expect(resolveToday("not-a-date", now)).toBe("2026-12-07");
    expect(resolveToday(undefined, now)).toBe("2026-12-07");
  });

  test("the overdue list is computed for the date the HTTP action passes in", async () => {
    const { t } = await withOverdueLoan();
    const twoDaysAgo = await t.query(internal.inbound.overdueLoans, { today: day(-2) });
    expect(twoDaysAgo.loans).toHaveLength(0); // due that day, not overdue yet
    const today = await t.query(internal.inbound.overdueLoans, { today: day(0) });
    expect(today.loans).toHaveLength(1);
  });
});

describe("admin role needs a verified email", () => {
  test("an unverified address on the allowlist stays a normal user", async () => {
    const { t } = await setup();
    const sneaky = t.withIdentity({ subject: "user_sneaky", email: "admin@test.dev", emailVerified: false, givenName: "Sneaky" });
    await sneaky.mutation(api.users.ensure, {});
    expect((await sneaky.query(api.users.me, {}))!.role).toBe("user");
    expect(await errorCode(sneaky.query(api.admin.users, {}))).toBe("FORBIDDEN");
  });

  test("an admin removed from the allowlist is refused at once, without calling ensure again", async () => {
    const { as } = await setup();
    await as("admin").query(api.admin.users, {}); // works while on the allowlist
    vi.stubEnv("ADMIN_EMAILS", "someone-else@test.dev");
    expect(await errorCode(as("admin").query(api.admin.users, {}))).toBe("FORBIDDEN");
  });
});

describe("removed tools", () => {
  test("a pending request left on a removed tool can't be approved", async () => {
    const { t, as } = await setup();
    const toolId = await aliceTool(as);
    const loanId = await as("bob").mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) });
    // Simulate a request that survived removal (cancellation runs in batches).
    await t.run(async ({ db }) => { await db.patch("tools", toolId, { status: "removed" }); });
    expect(await errorCode(as("alice").mutation(api.loans.decide, { loanId, decision: "approve" }))).toBe("NOT_FOUND");
  });
});

describe("tool links", () => {
  test("a malformed tool id reads as 'not found', not a server error", async () => {
    const { as } = await setup();
    expect(await as("bob").query(api.tools.get, { toolId: "not-a-real-id" })).toBeNull();
  });
});

describe("incoming requests", () => {
  test("a request whose start date passed moves out of 'needs answer'", async () => {
    const { t, as } = await setup();
    const toolId = await aliceTool(as);
    await t.run(async ({ db }) => {
      const users = await db.query("users").collect();
      const alice = users.find((u) => u.email === "alice@test.dev")!;
      const bob = users.find((u) => u.email === "bob@test.dev")!;
      await db.insert("loans", {
        toolId,
        ownerId: alice._id,
        borrowerId: bob._id,
        startDate: day(-1),
        endDate: day(1),
        status: "requested",
        createdAt: Date.now(),
      });
    });
    const incoming = await as("alice").query(api.loans.incoming, {});
    expect(incoming.needsAnswer).toHaveLength(0);
    expect(incoming.past).toHaveLength(1);
    expect((await as("alice").query(api.loans.badgeCounts, {})).needsAnswer).toBe(0);

    // The borrower sees the same thing, and can ask again for those dates.
    const [mine] = await as("bob").query(api.loans.myRequests, {});
    expect(mine.expired).toBe(true);
    await as("bob").mutation(api.loans.request, { toolId, startDate: day(0), endDate: day(1) });
  });
});

describe("neighbours never see raw automation errors", () => {
  test("timeline notes for failed deliveries are plain words", async () => {
    vi.stubEnv("N8N_WEBHOOK_URL", "https://n8n.test/webhook");
    vi.stubEnv("N8N_OUTBOUND_SECRET", "s");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("stack trace: secret internals", { status: 400 })));
    const { t, as } = await setup();
    const toolId = await aliceTool(as);
    const loanId = await as("bob").mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const { events } = (await as("bob").query(api.loans.timeline, { loanId }))!;
    const failed = events.find((e) => e.type === "notification_failed");
    expect(failed?.note).toBe("listed for an admin to retry");
    expect(JSON.stringify(events)).not.toContain("stack trace");
    vi.unstubAllGlobals();
  });
});
