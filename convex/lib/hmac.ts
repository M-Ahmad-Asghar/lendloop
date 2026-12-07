/**
 * HMAC-SHA256 signing shared by both directions (Convex -> n8n, n8n -> Convex).
 *
 * Header:            X-LendLoop-Signature: v1=<hex>
 * Canonical string:  v1.{eventId}.{eventType}.{timestamp}.{rawBody}
 * Timestamp:         unix seconds, accepted within ±300s
 * Rotation:          the verifier accepts the current and the previous secret.
 *
 * Uses WebCrypto only, so it runs in the Convex default runtime and in tests.
 */
export const SIGNATURE_VERSION = "v1";
export const MAX_SKEW_SECONDS = 300;

const encoder = new TextEncoder();

export function canonicalString(p: {
  eventId: string;
  eventType: string;
  timestamp: string;
  rawBody: string;
}): string {
  return `${SIGNATURE_VERSION}.${p.eventId}.${p.eventType}.${p.timestamp}.${p.rawBody}`;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return toHex(new Uint8Array(sig));
}

export async function sha256Hex(message: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(message));
  return toHex(new Uint8Array(digest));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time comparison of two strings of hex. */
export function timingSafeEqual(a: string, b: string): boolean {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  // Compare against the longer length so timing doesn't leak length differences.
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

export async function sign(
  secret: string,
  p: { eventId: string; eventType: string; timestamp: string; rawBody: string },
): Promise<string> {
  return `${SIGNATURE_VERSION}=${await hmacHex(secret, canonicalString(p))}`;
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: "missing_headers" | "bad_timestamp" | "stale" | "bad_signature" | "no_secret" };

export async function verify(args: {
  secrets: (string | undefined)[];
  signatureHeader: string | null;
  eventId: string | null;
  eventType: string | null;
  timestamp: string | null;
  rawBody: string;
  nowSeconds?: number;
}): Promise<VerifyResult> {
  const { signatureHeader, eventId, eventType, timestamp, rawBody } = args;
  if (!signatureHeader || !eventId || !eventType || !timestamp) {
    return { ok: false, reason: "missing_headers" };
  }
  if (!/^\d{9,11}$/.test(timestamp)) return { ok: false, reason: "bad_timestamp" };
  const now = args.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > MAX_SKEW_SECONDS) {
    return { ok: false, reason: "stale" };
  }
  const secrets = args.secrets.filter((s): s is string => !!s && s.length > 0);
  if (secrets.length === 0) return { ok: false, reason: "no_secret" };

  let matched = false;
  for (const secret of secrets) {
    const expected = await sign(secret, { eventId, eventType, timestamp, rawBody });
    // Evaluate every secret (no early return) to keep timing uniform.
    if (timingSafeEqual(expected, signatureHeader)) matched = true;
  }
  return matched ? { ok: true } : { ok: false, reason: "bad_signature" };
}
