import {
  customCtx,
  customMutation,
  customQuery,
} from "convex-helpers/server/customFunctions";
import { mutation, query, type QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { appError } from "./errors";

/**
 * Every client-callable function goes through one of these wrappers
 * (the only exception is `tools.publicList`, which is a plain `query`
 * with a strict `returns` validator).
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

function requireAdmin(user: Doc<"users">) {
  if (user.role !== "admin") throw appError("FORBIDDEN", "Admins only.");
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
  customCtx(async (ctx) => ({ user: requireAdmin(await getCurrentUser(ctx)) })),
);

export const adminMutation = customMutation(
  mutation,
  customCtx(async (ctx) => ({ user: requireAdmin(await getCurrentUser(ctx)) })),
);
