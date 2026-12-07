import { describe, expect, test } from "vitest";
import { canonicalString, sign, timingSafeEqual, verify } from "../../convex/lib/hmac";

const base = { eventId: "evt_1", eventType: "reminder.recorded", rawBody: '{"a":1}' };
const now = 1_800_000_000;

describe("HMAC signing", () => {
  test("canonical string format is versioned and binds id, type, time and body", () => {
    expect(canonicalString({ ...base, timestamp: "123" })).toBe('v1.evt_1.reminder.recorded.123.{"a":1}');
  });

  test("valid signature verifies", async () => {
    const timestamp = String(now);
    const sig = await sign("s3cret", { ...base, timestamp });
    expect(sig).toMatch(/^v1=[0-9a-f]{64}$/);
    const r = await verify({ secrets: ["s3cret"], signatureHeader: sig, ...base, timestamp, nowSeconds: now });
    expect(r).toEqual({ ok: true });
  });

  test.each([
    ["tampered body", { rawBody: '{"a":2}' }],
    ["different event id", { eventId: "evt_2" }],
    ["different event type", { eventType: "workflow.error" }],
  ])("rejects %s", async (_l, change) => {
    const timestamp = String(now);
    const sig = await sign("s3cret", { ...base, timestamp });
    const r = await verify({ secrets: ["s3cret"], signatureHeader: sig, ...base, ...change, timestamp, nowSeconds: now });
    expect(r).toEqual({ ok: false, reason: "bad_signature" });
  });

  test("rejects timestamps outside ±300s (replay window)", async () => {
    const timestamp = String(now - 301);
    const sig = await sign("s3cret", { ...base, timestamp });
    const r = await verify({ secrets: ["s3cret"], signatureHeader: sig, ...base, timestamp, nowSeconds: now });
    expect(r).toEqual({ ok: false, reason: "stale" });
  });

  test("accepts the previous secret during rotation, rejects unknown ones", async () => {
    const timestamp = String(now);
    const old = await sign("old", { ...base, timestamp });
    expect(await verify({ secrets: ["new", "old"], signatureHeader: old, ...base, timestamp, nowSeconds: now })).toEqual({ ok: true });
    expect(await verify({ secrets: ["new"], signatureHeader: old, ...base, timestamp, nowSeconds: now })).toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  test("missing headers and missing secrets fail closed", async () => {
    expect(
      await verify({ secrets: ["s"], signatureHeader: null, ...base, timestamp: String(now), nowSeconds: now }),
    ).toEqual({ ok: false, reason: "missing_headers" });
    const sig = await sign("s", { ...base, timestamp: String(now) });
    expect(
      await verify({ secrets: [undefined, ""], signatureHeader: sig, ...base, timestamp: String(now), nowSeconds: now }),
    ).toEqual({ ok: false, reason: "no_secret" });
  });

  test("timingSafeEqual", () => {
    expect(timingSafeEqual("abc", "abc")).toBe(true);
    expect(timingSafeEqual("abc", "abd")).toBe(false);
    expect(timingSafeEqual("abc", "abcd")).toBe(false);
  });
});
