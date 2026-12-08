# ADR 0003 · CSP without nonces, so pages stay static

**Status:** accepted (trade-off)

## Context
A strict nonce-based CSP needs a fresh nonce per request, so every page has to be dynamically rendered. LendLoop's pages are a static shell (Next.js `cacheComponents` / partial prerendering) with client components that subscribe to Convex. Next.js and Clerk inject inline scripts.

## Decision
Use an **allowlist CSP** set in `next.config.ts`:
- `default-src 'self'`; `connect-src` limited to the Convex deployment (https + wss) and the Clerk Frontend API; `frame-ancestors 'none'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`.
- `script-src 'self' 'unsafe-inline'` + the Clerk host and Cloudflare Turnstile (Clerk bot protection), + `'unsafe-eval'` in development only.
- Plus `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive `Permissions-Policy`, HSTS in production, and no `X-Powered-By`.

## Why it's acceptable
`'unsafe-inline'` weakens XSS protection, so we lean on the other layers: React escapes all output, user text is never rendered as HTML (no `dangerouslySetInnerHTML`), inputs are length-limited and validated server-side, and scripts can only load from our origin and Clerk.

## Alternative
Nonce CSP in `proxy.ts` with `'strict-dynamic'`: stronger, but forces dynamic rendering of every route and must be tested deployed with Clerk. It's the first "Should do" item in PRODUCTION.md if the threat model grows.
