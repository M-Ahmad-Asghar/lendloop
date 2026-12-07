/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { vi } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";

// The rate-limiter component isn't needed for behaviour tests: allow everything.
vi.mock("../../convex/lib/rateLimits", () => ({
  rateLimiter: { limit: async () => ({ ok: true, retryAfter: 0 }) },
}));

export const modules = import.meta.glob("../../convex/**/*.*s");

export type Persona = "alice" | "bob" | "carol" | "admin";
const EMAIL: Record<Persona, string> = {
  alice: "alice@test.dev",
  bob: "bob@test.dev",
  carol: "carol@test.dev",
  admin: "admin@test.dev",
};

export async function setup() {
  vi.useFakeTimers(); // scheduled deliveries only run when a test advances time
  vi.stubEnv("ADMIN_EMAILS", "admin@test.dev");
  const t = convexTest(schema, modules);
  const as = (p: Persona) =>
    t.withIdentity({ subject: `user_${p}`, email: EMAIL[p], emailVerified: true, givenName: p[0].toUpperCase() + p.slice(1) });
  for (const p of ["alice", "bob", "carol", "admin"] as const) {
    await as(p).mutation(api.users.ensure, {});
  }
  return { t, as };
}

export function day(offset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

export async function aliceTool(as: Awaited<ReturnType<typeof setup>>["as"]) {
  return await as("alice").mutation(api.tools.create, {
    name: "Cordless drill",
    category: "power_tools",
    condition: "good",
    description: "Two batteries",
  });
}

/** Extract the ConvexError code from a rejected promise. */
export async function errorCode(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const data = (e as { data?: { code?: string } }).data;
    return data?.code ?? String(e);
  }
  return "NO_ERROR";
}
