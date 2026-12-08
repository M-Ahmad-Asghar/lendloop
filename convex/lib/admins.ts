import type { UserIdentity } from "convex/server";
import { env } from "../_generated/server";

function adminEmails(): Set<string> {
  return new Set(
    (env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Admin = a VERIFIED email on the server-side ADMIN_EMAILS allowlist.
 * Checked from the live identity on every admin call, not only when the
 * stored role is refreshed, so removing an email revokes access at once.
 * (Clerk shortcodes may render `email_verified` as a string, so accept "true" too.)
 */
export function isAdminIdentity(identity: UserIdentity): boolean {
  const email = (identity.email ?? "").toLowerCase();
  const verified = String(identity.emailVerified) === "true";
  return verified && email !== "" && adminEmails().has(email);
}
