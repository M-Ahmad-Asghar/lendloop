import {
  customCtx,
  customMutation,
  customQuery,
} from "convex-helpers/server/customFunctions";
import { mutation, query, type QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { isAdminIdentity } from "./admins";
import { appError } from "./errors";

/**
 * Every client-callable function goes through one of these wrappers
 * (the exceptions are `tools.publicList`, a plain `query` with a strict
 * `returns` validator, and `users.ensure`/`users.me`, which act only on the
 * caller's own row).
 *
 * Identity = the verified Clerk subject in the Convex JWT -> exactly one `users` row.
 * Role and trust come from that row, never from arguments.
 */
export async function getCurrentUser(ctx: QueryCtx): Promise<Doc<"users">> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw appError("UNAUTHENTICATED", "Please sign in.");
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique();
  if (!user) throw appError("USER_NOT_SYNCED", "Your account is still being set up.");
  return user;
}

/**
 * The stored role drives the UI; the live identity is re-checked here so an
 * admin removed from ADMIN_EMAILS loses access on their next call, even if
 * their client never refreshes the row via `users.ensure`.
 */
async function requireAdmin(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await getCurrentUser(ctx);
  const identity = await ctx.auth.getUserIdentity();
  if (user.role !== "admin" || !identity || !isAdminIdentity(identity)) {
    throw appError("FORBIDDEN", "Admins only.");
  }
  return user;
}

export const authedQuery = customQuery(
  query,
  customCtx(async (ctx) => ({ user: await getCurrentUser(ctx) })),
);

export const authedMutation = customMutation(
  mutation,
  customCtx(async (ctx) => ({ user: await getCurrentUser(ctx) })),
);

export const adminQuery = customQuery(
  query,
  customCtx(async (ctx) => ({ user: await requireAdmin(ctx) })),
);

export const adminMutation = customMutation(
  mutation,
  customCtx(async (ctx) => ({ user: await requireAdmin(ctx) })),
);
