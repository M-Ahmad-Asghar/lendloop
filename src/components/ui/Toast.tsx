"use client";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import { cn } from "@/lib/cn";

type Toast = { id: number; tone: "success" | "error"; message: string };
const ToastContext = createContext<((tone: Toast["tone"], message: string) => void) | null>(null);

/**
 * Two live regions, mounted once in the root layout: success is polite, errors are
 * assertive. Errors stay until dismissed (no time limit to read them, WCAG 2.2.1)
 * and are also shown inline by forms and dialogs.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (tone: Toast["tone"], message: string) => {
      const id = nextId.current++;
      setToasts((t) => [...t.slice(-2), { id, tone, message }]);
      if (tone === "success") setTimeout(() => dismiss(id), 5000);
    },
    [dismiss],
  );
  const value = useMemo(() => push, [push]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:pr-6">
        <div aria-live="polite" className="flex w-full flex-col items-center gap-2 md:items-end">
          {toasts.filter((t) => t.tone === "success").map((t) => <ToastCard key={t.id} toast={t} onClose={dismiss} />)}
        </div>
        <div aria-live="assertive" className="flex w-full flex-col items-center gap-2 md:items-end">
          {toasts.filter((t) => t.tone === "error").map((t) => <ToastCard key={t.id} toast={t} onClose={dismiss} />)}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({ toast, onClose }: { toast: Toast; onClose: (id: number) => void }) {
  const Icon = toast.tone === "success" ? CheckCircle2 : AlertCircle;
  return (
    // No role here: the surrounding live region announces it once.
    <div
      className={cn(
        "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-panel border-2 border-line bg-card px-4 py-3 shadow-press-sm",
      )}
    >
      <Icon aria-hidden className={cn("mt-0.5 size-5 shrink-0", toast.tone === "error" && "text-danger")} />
      <p className="flex-1 text-[14.5px] font-medium">{toast.message}</p>
      <button type="button" onClick={() => onClose(toast.id)} className="-m-1 rounded p-1 hover:bg-sunk" aria-label="Dismiss">
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}

export function useToast() {
  const push = useContext(ToastContext);
  if (!push) throw new Error("useToast must be used inside ToastProvider");
  return useMemo(() => ({ success: (m: string) => push("success", m), error: (m: string) => push("error", m) }), [push]);
}
