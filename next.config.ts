import type { NextConfig } from "next";

/**
 * Security headers (rule 28). CSP trade-off (see docs/adr/0003-csp-and-rendering.md):
 * a nonce-based CSP would force every page to render dynamically, so we keep pages
 * static and use an allowlist CSP. 'unsafe-inline' is needed for Next's inline
 * bootstrap scripts without nonces; everything else is locked to known origins.
 */
const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL ?? "";
const convexWs = convexUrl.replace(/^http/, "ws");
const clerkFapi = process.env.NEXT_PUBLIC_CLERK_FRONTEND_API || "https://*.clerk.accounts.dev";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${clerkFapi} https://*.protect.clerk.com:* https://challenges.cloudflare.com${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  `connect-src 'self' ${convexUrl} ${convexWs} ${clerkFapi} https://*.protect.clerk.com:* https://clerk-telemetry.com`,
  "img-src 'self' data: https://img.clerk.com",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "frame-src https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  process.env.NODE_ENV === "production" ? "upgrade-insecure-requests" : "",
]
  .filter(Boolean)
  .join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
