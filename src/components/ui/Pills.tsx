import { AlertTriangle, Check, CircleSlash, Clock, Handshake, RotateCcw, X, CalendarClock } from "lucide-react";
import { CATEGORY_LABEL, type Category } from "@/lib/catalog";
import { cn } from "@/lib/cn";

export type LoanState =
  | "requested"
  | "upcoming"
  | "current"
  | "overdue"
  | "declined"
  | "cancelled"
  | "returned";

const STATUS: Record<LoanState, { label: string; Icon: typeof Check; token: string }> = {
  requested: { label: "Requested", Icon: Clock, token: "requested" },
  upcoming: { label: "Approved", Icon: Check, token: "approved" },
  current: { label: "On loan", Icon: Handshake, token: "current" },
  overdue: { label: "Overdue", Icon: AlertTriangle, token: "overdue" },
  declined: { label: "Declined", Icon: X, token: "declined" },
  cancelled: { label: "Cancelled", Icon: CircleSlash, token: "cancelled" },
  returned: { label: "Returned", Icon: RotateCcw, token: "returned" },
};

/** Status is always text + icon, never colour alone (rule 18). */
export function StatusPill({ state, detail, className }: { state: LoanState; detail?: string; className?: string }) {
  const s = STATUS[state];
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 font-mono text-[11.5px] font-bold uppercase tracking-wide",
        className,
      )}
      style={{ background: `var(--status-${s.token}-bg)`, color: `var(--status-${s.token}-fg)` }}
    >
      <s.Icon aria-hidden className="size-3.5" strokeWidth={2.5} />
      {s.label}
      {detail ? <span className="normal-case tracking-normal">· {detail}</span> : null}
    </span>
  );
}

/** `overdue`: the loan ran past its due date, so the tool is still out with no known return day. */
export function AvailabilityPill({ available, until, overdue }: { available: boolean; until?: string; overdue?: boolean }) {
  return available ? (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 font-mono text-[11.5px] font-bold uppercase tracking-wide"
      style={{ background: "var(--status-approved-bg)", color: "var(--status-approved-fg)" }}>
      <Check aria-hidden className="size-3.5" strokeWidth={2.5} /> Available now
    </span>
  ) : (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 font-mono text-[11.5px] font-bold uppercase tracking-wide"
      style={{ background: "var(--status-cancelled-bg)", color: "var(--status-cancelled-fg)" }}>
      <CalendarClock aria-hidden className="size-3.5" strokeWidth={2.5} /> {overdue ? `Still out${until ? `, was due ${until}` : ""}` : `On loan${until ? ` until ${until}` : ""}`}
    </span>
  );
}

export function CategoryChip({ category, className }: { category: Category; className?: string }) {
  return (
    <span
      className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-[12.5px] font-medium text-ink", className)}
      style={{ background: `var(--cat-${category})` }}
    >
      {CATEGORY_LABEL[category]}
    </span>
  );
}

export function TrustedBadge() {
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-full border border-line px-2 text-[12px] font-semibold"
      style={{ background: "var(--accent-soft)" }}
      title="Marked as a Trusted lender by LendLoop admins">
      <Check aria-hidden className="size-3" strokeWidth={3} /> Trusted lender
    </span>
  );
}
