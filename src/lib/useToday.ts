"use client";
import { useSyncExternalStore } from "react";
import { todayIso } from "./dates";

function subscribe(onChange: () => void) {
  const now = new Date();
  const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const timer = setTimeout(onChange, nextMidnight - now.getTime() + 1_000);
  // Laptops sleep through timers: re-check when the tab becomes visible again.
  const onVisible = () => document.visibilityState === "visible" && onChange();
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/**
 * Today's date in UTC ("YYYY-MM-DD"), updated at UTC midnight.
 * Date-dependent Convex queries take it as an argument, so a page left open
 * overnight re-runs them and "upcoming" becomes "current", "current" becomes
 * "overdue", and yesterday stops being pickable (rule 45, ADR 0005).
 * Undefined while prerendering: the server then falls back to its own clock.
 */
export function useToday(): string | undefined {
  return useSyncExternalStore(subscribe, todayIso, () => undefined);
}
