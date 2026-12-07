"use client";
import { useCallback, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { toFriendlyError } from "./errors";

/**
 * Wraps a Convex mutation call: pending flag, success toast AFTER the server
 * confirms (never before, rule 14), friendly error toast + returned error for inline display.
 */
export function useAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>, opts: { success?: string | ((r: R) => string) } = {}) {
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ReturnType<typeof toFriendlyError> | null>(null);
  const { success } = opts;
  const run = useCallback(
    async (...args: A): Promise<{ ok: true; value: R } | { ok: false; error: ReturnType<typeof toFriendlyError> }> => {
      setPending(true);
      setError(null);
      try {
        const value = await fn(...args);
        if (success) toast.success(typeof success === "function" ? success(value) : success);
        restoreFocusIfLost();
        return { ok: true, value };
      } catch (err) {
        const friendly = toFriendlyError(err);
        setError(friendly);
        toast.error(friendly.message);
        return { ok: false, error: friendly };
      } finally {
        setPending(false);
      }
    },
    [fn, success, toast],
  );
  return { run, pending, error, clearError: () => setError(null) };
}

/**
 * Approving, declining, cancelling or returning often removes the very button
 * (or dialog) that had focus, which drops keyboard and screen-reader users back
 * to the top of the document. After the UI re-renders, if focus fell to <body>,
 * move it to the page heading so they keep their place (WCAG 2.4.3).
 */
function restoreFocusIfLost() {
  setTimeout(() => {
    const active = document.activeElement;
    if (!active || active === document.body) {
      document.getElementById("page-title")?.focus();
    }
  }, 50);
}
