import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { aliceTool, day, errorCode, setup } from "./setup";

describe("loan requests: validation", () => {
  test.each([
    ["start in the past", day(-1), day(1)],
    ["end before start", day(3), day(2)],
    ["longer than 14 days", day(1), day(15)],
    ["not a real date", "2026-02-30", "2026-03-01"],
    ["wrong format", "12/12/2026", "13/12/2026"],
  ])("rejects %s", async (_label, startDate, endDate) => {
    const { as } = await setup();
    const toolId = await aliceTool(as);
    expect(await errorCode(as("bob").mutation(api.loans.request, { toolId, startDate, endDate }))).toBe(
      "INVALID_RANGE",
    );
  });

  test("blocks a second pending request for overlapping dates", async () => {
    const { as } = await setup();
    const toolId = await aliceTool(as);
    await as("bob").mutation(api.loans.request, { toolId, startDate: day(2), endDate: day(4) });
    expect(
      await errorCode(as("bob").mutation(api.loans.request, { toolId, startDate: day(4), endDate: day(5) })),
    ).toBe("DUPLICATE_REQUEST");
  });
});

describe("loan lifecycle", () => {
  test("request -> approve -> return writes timeline + outbox rows atomically", async () => {
    const { t, as } = await setup();
    const toolId = await aliceTool(as);
    const loanId = await as("bob").mutation(api.loans.request, {
      toolId,
      startDate: day(0),
      endDate: day(2),
      message: "  Shelves   this weekend ",
    });
    await as("alice").mutation(api.loans.decide, { loanId, decision: "approve" });
    await as("alice").mutation(api.loans.markReturned, { loanId });

    const { loan, events } = (await as("bob").query(api.loans.timeline, { loanId }))!;
    expect(loan.status).toBe("returned");
    expect(loan.message).toBe("Shelves this weekend");
    expect(events.map((e) => e.type).filter((x) => !x.startsWith("notification"))).toEqual([
      "requested",
      "approved",
      "returned",
    ]);

    const outbox = await t.run((ctx) => ctx.db.query("automationEvents").collect());
    expect(outbox.map((e) => e.type)).toEqual(["loan.requested", "loan.approved", "loan.returned"]);
    const payload = JSON.parse(outbox[0].payload);
    expect(Object.keys(payload).sort()).toEqual(["eventId", "eventType", "loan", "occurredAt", "recipient", "tool"]);
    expect(Object.keys(payload.recipient).sort()).toEqual(["email", "firstName"]);
    expect(payload.recipient.email).toBe("alice@test.dev"); // requested -> owner
    expect(JSON.parse(outbox[1].payload).recipient.email).toBe("bob@test.dev"); // approved -> borrower
  });

  test("approving an overlapping request fails with the conflicting range", async () => {
    const { as } = await setup();
    const toolId = await aliceTool(as);
    const a = await as("bob").mutation(api.loans.request, { toolId, startDate: day(3), endDate: day(5) });
    const b = await as("carol").mutation(api.loans.request, { toolId, startDate: day(5), endDate: day(6) });
    await as("alice").mutation(api.loans.decide, { loanId: a, decision: "approve" });
    try {
      await as("alice").mutation(api.loans.decide, { loanId: b, decision: "approve" });
      expect.unreachable();
    } catch (e) {
      const data = (e as { data: { code: string; conflict: unknown } }).data;
      expect(data.code).toBe("DATE_CONFLICT");
      expect(data.conflict).toEqual({ overdue: false, startDate: day(3), endDate: day(5) });
    }
    // and new requests for those dates are rejected up front
    expect(
      await errorCode(as("carol").mutation(api.loans.request, { toolId, startDate: day(4), endDate: day(4) })),
    ).toBe("DATE_CONFLICT");
  });

  test("concurrent approvals of overlapping requests: exactly one wins", async () => {
    const { t, as } = await setup();
    const toolId = await aliceTool(as);
    const a = await as("bob").mutation(api.loans.request, { toolId, startDate: day(3), endDate: day(5) });
    const b = await as("carol").mutation(api.loans.request, { toolId, startDate: day(4), endDate: day(6) });
    const results = await Promise.allSettled([
      as("alice").mutation(api.loans.decide, { loanId: a, decision: "approve" }),
      as("alice").mutation(api.loans.decide, { loanId: b, decision: "approve" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const approved = await t.run((ctx) =>
      ctx.db
        .query("loans")
        .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
        .collect(),
    );
    expect(approved).toHaveLength(1);
  });

  test("a request can only be decided once", async () => {
    const { as } = await setup();
    const toolId = await aliceTool(as);
    const loanId = await as("bob").mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(1) });
    await as("alice").mutation(api.loans.decide, { loanId, decision: "decline", note: "Away that week" });
    expect(await errorCode(as("alice").mutation(api.loans.decide, { loanId, decision: "approve" }))).toBe(
      "ALREADY_DECIDED",
    );
  });

  test("borrower can cancel an approved loan before it starts, not after", async () => {
    const { as } = await setup();
    const toolId = await aliceTool(as);
    const later = await as("bob").mutation(api.loans.request, { toolId, startDate: day(5), endDate: day(6) });
    await as("alice").mutation(api.loans.decide, { loanId: later, decision: "approve" });
    await expect(as("bob").mutation(api.loans.cancel, { loanId: later })).resolves.toBeNull();

    const now = await as("bob").mutation(api.loans.request, { toolId, startDate: day(0), endDate: day(1) });
    await as("alice").mutation(api.loans.decide, { loanId: now, decision: "approve" });
    expect(await errorCode(as("bob").mutation(api.loans.cancel, { loanId: now }))).toBe("INVALID_TRANSITION");
  });

  test("can't mark returned before the loan starts", async () => {
    const { as } = await setup();
    const toolId = await aliceTool(as);
    const loanId = await as("bob").mutation(api.loans.request, { toolId, startDate: day(3), endDate: day(4) });
    await as("alice").mutation(api.loans.decide, { loanId, decision: "approve" });
    expect(await errorCode(as("alice").mutation(api.loans.markReturned, { loanId }))).toBe("INVALID_TRANSITION");
  });

  test("removing a tool: blocked by approved loans, cancels pending requests", async () => {
    const { t, as } = await setup();
    const toolId = await aliceTool(as);
    const pending = await as("bob").mutation(api.loans.request, { toolId, startDate: day(8), endDate: day(9) });
    const approved = await as("carol").mutation(api.loans.request, { toolId, startDate: day(2), endDate: day(3) });
    await as("alice").mutation(api.loans.decide, { loanId: approved, decision: "approve" });

    expect(await errorCode(as("alice").mutation(api.tools.remove, { toolId }))).toBe("TOOL_HAS_ACTIVE_LOANS");

    await as("carol").mutation(api.loans.cancel, { loanId: approved });
    await expect(as("alice").mutation(api.tools.remove, { toolId })).resolves.toEqual({ cancelledRequests: 1 });
    const loan = await t.run((ctx) => ctx.db.get("loans", pending));
    expect(loan!.status).toBe("cancelled");
    await expect(t.query(api.tools.publicList, {})).resolves.toEqual([]);
  });
});
