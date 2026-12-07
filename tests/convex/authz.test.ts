import { describe, expect, test } from "vitest";
import { convexTest } from "convex-test";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { aliceTool, day, errorCode, modules, setup } from "./setup";

describe("authorization matrix", () => {
  test("anonymous visitors can only call tools.publicList", async () => {
    const { t, as } = await setup();
    const toolId = await aliceTool(as);
    await expect(t.query(api.tools.publicList, {})).resolves.toHaveLength(1);
    expect(await errorCode(t.query(api.tools.browse, {}))).toBe("UNAUTHENTICATED");
    expect(await errorCode(t.query(api.tools.get, { toolId }))).toBe("UNAUTHENTICATED");
    expect(await errorCode(t.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) }))).toBe(
      "UNAUTHENTICATED",
    );
    expect(await errorCode(t.query(api.loans.myRequests, {}))).toBe("UNAUTHENTICATED");
    expect(await errorCode(t.query(api.admin.allLoans, {}))).toBe("UNAUTHENTICATED");
    await expect(t.query(api.users.me, {})).resolves.toBeNull();
  });

  test("a signed-in identity without a users row is rejected (no implicit provisioning)", async () => {
    const t = convexTest(schema, modules);
    const ghost = t.withIdentity({ subject: "user_ghost", email: "ghost@test.dev" });
    expect(await errorCode(ghost.query(api.tools.browse, {}))).toBe("USER_NOT_SYNCED");
  });

  test("publicList returns exactly the whitelisted fields", async () => {
    const { t, as } = await setup();
    await aliceTool(as);
    const [row] = await t.query(api.tools.publicList, {});
    expect(Object.keys(row).sort()).toEqual(["category", "id", "isAvailableNow", "name"]);
  });

  test("only the owner can edit or remove a tool", async () => {
    const { as } = await setup();
    const toolId = await aliceTool(as);
    const edit = { toolId, name: "Hacked", category: "other" as const, condition: "worn" as const, description: "" };
    expect(await errorCode(as("bob").mutation(api.tools.update, edit))).toBe("FORBIDDEN");
    expect(await errorCode(as("admin").mutation(api.tools.update, edit))).toBe("FORBIDDEN");
    expect(await errorCode(as("bob").mutation(api.tools.remove, { toolId }))).toBe("FORBIDDEN");
    await expect(as("alice").mutation(api.tools.update, { ...edit, name: "Drill" })).resolves.toBeNull();
  });

  test("you can't borrow your own tool", async () => {
    const { as } = await setup();
    const toolId = await aliceTool(as);
    expect(
      await errorCode(as("alice").mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })),
    ).toBe("OWN_TOOL");
  });

  test("only the owner decides; only the borrower cancels; strangers get NOT_FOUND", async () => {
    const { as } = await setup();
    const toolId = await aliceTool(as);
    const loanId = await as("bob").mutation(api.loans.request, { toolId, startDate: day(2), endDate: day(3) });

    expect(await errorCode(as("bob").mutation(api.loans.decide, { loanId, decision: "approve" }))).toBe("FORBIDDEN");
    expect(await errorCode(as("carol").mutation(api.loans.decide, { loanId, decision: "approve" }))).toBe("NOT_FOUND");
    expect(await errorCode(as("admin").mutation(api.loans.decide, { loanId, decision: "approve" }))).toBe("NOT_FOUND");
    expect(await errorCode(as("alice").mutation(api.loans.cancel, { loanId }))).toBe("FORBIDDEN");
    expect(await errorCode(as("carol").mutation(api.loans.cancel, { loanId }))).toBe("NOT_FOUND");
    await expect(as("carol").query(api.loans.timeline, { loanId })).resolves.toBeNull();
    await expect(as("admin").query(api.loans.timeline, { loanId })).resolves.not.toBeNull();
  });

  test("admin functions reject non-admins", async () => {
    const { as } = await setup();
    const toolId = await aliceTool(as);
    const bob = as("bob");
    const me = await bob.query(api.users.me, {});
    expect(await errorCode(bob.query(api.admin.allLoans, {}))).toBe("FORBIDDEN");
    expect(await errorCode(bob.query(api.admin.users, {}))).toBe("FORBIDDEN");
    expect(await errorCode(bob.query(api.admin.automation, {}))).toBe("FORBIDDEN");
    expect(await errorCode(bob.mutation(api.admin.setTrusted, { userId: me!._id, trusted: true }))).toBe("FORBIDDEN");
    expect(await errorCode(bob.mutation(api.admin.removeTool, { toolId, reason: "spam" }))).toBe("FORBIDDEN");

    await expect(as("admin").query(api.admin.allLoans, {})).resolves.toEqual([]);
    await as("admin").mutation(api.admin.setTrusted, { userId: me!._id, trusted: true });
    expect((await bob.query(api.users.me, {}))!.isTrustedLender).toBe(true);
  });

  test("roles come from the server-side allowlist, never from the client", async () => {
    const { as } = await setup();
    expect((await as("admin").query(api.users.me, {}))!.role).toBe("admin");
    expect((await as("bob").query(api.users.me, {}))!.role).toBe("user");
    // ensure() accepts no arguments: a client can't smuggle in a role.
    await expect(
      as("bob").mutation(api.users.ensure, { role: "admin" } as unknown as Record<string, never>),
    ).rejects.toThrow();
  });

  test("mutations take intents, not state (no client-supplied status/ownerId)", async () => {
    const { as } = await setup();
    const toolId = await aliceTool(as);
    await expect(
      as("bob").mutation(api.loans.request, {
        toolId,
        startDate: day(1),
        endDate: day(2),
        status: "approved",
      } as never),
    ).rejects.toThrow();
  });
});
