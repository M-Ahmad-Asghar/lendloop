import { env, mutation, query } from "./_generated/server";
import { appError } from "./lib/errors";
import { firstNameFrom } from "./lib/format";

function adminEmails(): Set<string> {
  return new Set(
    (env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Called by the client right after sign-in. Creates or refreshes the user's row
 * from the VERIFIED identity (never from arguments). Role is re-derived from the
 * server-side ADMIN_EMAILS allowlist on every call, so removing an email demotes.
 */
export const ensure = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw appError("UNAUTHENTICATED", "Please sign in.");
    const email = (identity.email ?? "").toLowerCase();
    if (!email) {
      // Almost always setup, not the user: Clerk's session token must carry the
      // email claims (Clerk → Sessions → Customize session token, see README).
      console.error(JSON.stringify({ setup: "missing_email_claim", subject: identity.subject }));
      throw appError(
        "INVALID_INPUT",
        "Your sign-in didn't include an email address. If you run this app, add the email claims to the Clerk session token (see README).",
      );
    }
    // Only a VERIFIED email can match the admin allowlist: otherwise anyone could
    // sign up as admin@… on an instance where verification is optional.
    // (Clerk shortcodes may render the claim as a string, so accept "true" too.)
    const verified = String(identity.emailVerified) === "true";
    const role = verified && adminEmails().has(email) ? "admin" : "user";
    const firstName = firstNameFrom(identity);

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .unique();
    if (existing) {
      if (existing.email !== email || existing.role !== role || existing.firstName !== firstName) {
        await ctx.db.patch("users", existing._id, { email, role, firstName });
      }
      return existing._id;
    }
    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      email,
      firstName,
      role,
      isTrustedLender: false,
      createdAt: Date.now(),
    });
  },
});

/** Returns null while signed out or before `ensure` has run (never throws). */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .unique();
    if (!user) return null;
    return {
      _id: user._id,
      firstName: user.firstName,
      email: user.email,
      role: user.role,
      isTrustedLender: user.isTrustedLender,
    };
  },
});
