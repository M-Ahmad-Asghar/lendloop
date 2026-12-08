import { describe, expect, test } from "vitest";
import { getFunctionName, type FunctionReference } from "convex/server";
// setup first: it mocks the rate limiter before the Convex modules below load.
import { aliceTool, day, errorCode, setup } from "./setup";
import { api } from "../../convex/_generated/api";
import * as admin from "../../convex/admin";
import * as loans from "../../convex/loans";
import * as tools from "../../convex/tools";

/**
 * Every client-callable function in tools/loans/admin, called by an anonymous
 * visitor and by a signed-in non-admin. `publicList` is the only public read;
 * `users.ensure`/`users.me` act only on the caller's own row (see authz.test.ts).
 */
type Ctx = Awaited<ReturnType<typeof setup>> & { toolId: string; loanId: string; userId: string; eventId: string };
type Call = { fn: FunctionReference<"query" | "mutation">; kind: "query" | "mutation"; args: (c: Ctx) => Record<string, unknown>; admin?: boolean };

const tool = { name: "Ladder", category: "garden", condition: "good", description: "" };
const CALLS: Call[] = [
  { fn: api.tools.browse, kind: "query", args: () => ({}) },
  { fn: api.tools.get, kind: "query", args: (c) => ({ toolId: c.toolId }) },
  { fn: api.tools.mine, kind: "query", args: () => ({}) },
  { fn: api.tools.create, kind: "mutation", args: () => tool },
  { fn: api.tools.update, kind: "mutation", args: (c) => ({ toolId: c.toolId, ...tool }) },
  { fn: api.tools.remove, kind: "mutation", args: (c) => ({ toolId: c.toolId }) },
  { fn: api.loans.request, kind: "mutation", args: (c) => ({ toolId: c.toolId, startDate: day(5), endDate: day(6) }) },
  { fn: api.loans.decide, kind: "mutation", args: (c) => ({ loanId: c.loanId, decision: "approve" }) },
  { fn: api.loans.cancel, kind: "mutation", args: (c) => ({ loanId: c.loanId }) },
  { fn: api.loans.markReturned, kind: "mutation", args: (c) => ({ loanId: c.loanId }) },
  { fn: api.loans.myRequests, kind: "query", args: () => ({}) },
  { fn: api.loans.incoming, kind: "query", args: () => ({}) },
  { fn: api.loans.active, kind: "query", args: () => ({}) },
  { fn: api.loans.timeline, kind: "query", args: (c) => ({ loanId: c.loanId }) },
  { fn: api.loans.badgeCounts, kind: "query", args: () => ({}) },
  { fn: api.admin.allLoans, kind: "query", args: () => ({}), admin: true },
  { fn: api.admin.automation, kind: "query", args: () => ({}), admin: true },
  { fn: api.admin.users, kind: "query", args: () => ({}), admin: true },
  { fn: api.admin.tools, kind: "query", args: () => ({}), admin: true },
  { fn: api.admin.setTrusted, kind: "mutation", args: (c) => ({ userId: c.userId, trusted: true }), admin: true },
  { fn: api.admin.removeTool, kind: "mutation", args: (c) => ({ toolId: c.toolId, reason: "Not a tool" }), admin: true },
  { fn: api.admin.retryEvent, kind: "mutation", args: (c) => ({ automationEventId: c.eventId }), admin: true },
];

async function fixture(): Promise<Ctx> {
  const base = await setup();
  const toolId = await aliceTool(base.as);
  const loanId = await base.as("bob").mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) });
  const { userId, eventId } = await base.t.run(async ({ db }) => ({
    userId: (await db.query("users").first())!._id,
    eventId: (await db.query("automationEvents").first())!._id,
  }));
  return { ...base, toolId, loanId, userId, eventId };
}

type Caller = {
  query: (fn: FunctionReference<"query">, args: Record<string, unknown>) => Promise<unknown>;
  mutation: (fn: FunctionReference<"mutation">, args: Record<string, unknown>) => Promise<unknown>;
};
function call(c: Ctx, who: ReturnType<Ctx["as"]> | Ctx["t"], k: Call) {
  const caller = who as unknown as Caller; // the table is heterogeneous; args are checked at runtime
  const args = k.args(c);
  return k.kind === "query"
    ? caller.query(k.fn as FunctionReference<"query">, args)
    : caller.mutation(k.fn as FunctionReference<"mutation">, args);
}

describe("authorization matrix: every client-callable function", () => {
  test("the table covers every exported function of tools, loans and admin", () => {
    // Registered Convex functions carry isPublic; plain helper exports don't.
    const publicFns = (mod: Record<string, unknown>, prefix: string) =>
      Object.entries(mod)
        .filter(([, v]) => (v as { isPublic?: boolean } | undefined)?.isPublic === true)
        .map(([n]) => `${prefix}:${n}`);
    const exported = [...publicFns(tools, "tools"), ...publicFns(loans, "loans"), ...publicFns(admin, "admin")].filter(
      (n) => n !== "tools:publicList",
    );
    const covered = CALLS.map((k) => getFunctionName(k.fn));
    expect(covered.sort()).toEqual(exported.sort());
  });

  test.each(CALLS.map((k) => [getFunctionName(k.fn), k] as const))("anonymous -> %s is refused", async (_name, k) => {
    const c = await fixture();
    expect(await errorCode(call(c, c.t, k))).toBe("UNAUTHENTICATED");
  });

  test.each(CALLS.filter((k) => k.admin).map((k) => [getFunctionName(k.fn), k] as const))(
    "signed-in non-admin -> %s is refused",
    async (_name, k) => {
      const c = await fixture();
      expect(await errorCode(call(c, c.as("carol"), k))).toBe("FORBIDDEN");
    },
  );

  test("a stranger to a loan can't read or act on it", async () => {
    const c = await fixture();
    const carol = c.as("carol");
    for (const k of CALLS.filter((x) => ["loans:decide", "loans:cancel", "loans:markReturned"].includes(getFunctionName(x.fn)))) {
      expect(await errorCode(call(c, carol, k))).toBe("NOT_FOUND");
    }
    await expect(carol.query(api.loans.timeline, { loanId: c.loanId as never })).resolves.toBeNull();
    expect((await carol.query(api.loans.incoming, {})).needsAnswer).toHaveLength(0);
    expect(await carol.query(api.loans.myRequests, {})).toHaveLength(0);
  });
});
