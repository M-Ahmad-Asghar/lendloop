import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton rounded-control", className)} />;
}

/** Announces loading to screen readers once, while sighted users see skeletons. */
export function LoadingRegion({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export function EmptyState({
  art,
  title,
  body,
  action,
  className,
}: {
  art?: ReactNode;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-panel border-2 border-dashed border-line-soft bg-card px-6 py-10 text-center",
        className,
      )}
    >
      {art ? <div className="mb-1">{art}</div> : null}
      <h2 className="font-display text-xl font-bold">{title}</h2>
      {body ? <p className="max-w-sm text-[15px] text-ink-2">{body}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function InlineAlert({
  tone = "danger",
  icon,
  children,
  className,
}: {
  tone?: "danger" | "warning" | "info";
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const style =
    tone === "danger"
      ? { background: "var(--danger-soft)", color: "var(--status-declined-fg)" }
      : tone === "warning"
        ? { background: "var(--status-requested-bg)", color: "var(--status-requested-fg)" }
        : { background: "var(--status-current-bg)", color: "var(--status-current-fg)" };
  return (
    <div className={cn("flex items-start gap-2 rounded-control px-3 py-2 text-[14px] font-medium", className)} style={style}>
      {icon ? <span className="mt-0.5 shrink-0">{icon}</span> : null}
      <div>{children}</div>
    </div>
  );
}

/**
 * Wraps a list that keeps its previous results while new ones load
 * (useStableQuery). Dims only if the refresh takes longer than 300ms, so quick
 * filter changes don't flicker; aria-busy tells screen readers it's updating.
 */
export function StaleRegion({ isStale, children }: { isStale: boolean; children: React.ReactNode }) {
  return (
    <div
      aria-busy={isStale}
      className={isStale ? "opacity-60 transition-opacity delay-300 duration-200" : "transition-opacity duration-100"}
    >
      {children}
    </div>
  );
}
