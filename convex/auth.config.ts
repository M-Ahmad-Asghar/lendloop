import type { AuthConfig } from "convex/server";

// Clerk issues the JWT; Convex verifies it against this issuer.
// CLERK_JWT_ISSUER_DOMAIN is set with `npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev`.
const authConfig: AuthConfig = {
  providers: [
    {
      // auth.config.ts is evaluated at deploy time, where only process.env is available.
      // eslint-disable-next-line @convex-dev/no-process-env
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
      applicationID: "convex",
    },
  ],
};

export default authConfig;
