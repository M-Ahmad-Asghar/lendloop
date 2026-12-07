"use client";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { AlertTriangle, Bell, Check, CircleSlash, Clock, Mail, RefreshCw, RotateCcw, Send, X } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { rangeLabel, timeAgo } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/Feedback";
import { StatusPill } from "@/components/ui/Pills";
import { useToday } from "@/lib/useToday";
import { useStableQuery } from "@/lib/useStableQuery";

const EVENT_COPY: Record<string, { label: (actor?: string) => string; Icon: typeof Check; tone?: "danger" | "muted" }> = {
  requested: { label: (a) => `${a ?? "Someone"} asked to borrow`, Icon: Clock },
  approved: { label: (a) => `${a ?? "Owner"} approved`, Icon: Check },
  declined: { label: (a) => `${a ?? "Owner"} said not this time`, Icon: X },
  cancelled: { label: (a) => (a ? `${a} cancelled` : "Cancelled (tool removed)"), Icon: CircleSlash },
  returned: { label: (a) => `${a ?? "Owner"} marked it returned`, Icon: RotateCcw },
  notification_queued: { label: () => "Notification queued", Icon: Send, tone: "muted" },
  notification_delivered: { label: () => "Handed to automation (n8n)", Icon: Send, tone: "muted" },
  notification_sent: { label: () => "Notification sent", Icon: Mail },
  notification_retrying: { label: () => "Delivery failed, retrying", Icon: RefreshCw, tone: "danger" },
  notification_failed: { label: () => "Notification could not be delivered", Icon: AlertTriangle, tone: "danger" },
  reminder_sent: { label: () => "Overdue reminder sent", Icon: Bell },
  reminder_failed: { label: () => "Overdue reminder failed", Icon: AlertTriangle, tone: "danger" },
};

export function TimelineList({ loanId }: { loanId: Id<"loans"> }) {
  const today = useToday();
  const data = useStableQuery(api.loans.timeline, { loanId, today }).data;
  if (data === undefined) return <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>;
  if (data === null) return <p className="text-ink-2">This timeline isn&apos;t available.</p>;
  return (
    <ol className="relative flex flex-col gap-4 before:absolute before:bottom-3 before:left-[15px] before:top-3 before:w-0.5 before:bg-ink">
      {data.events.map((e) => {
        const copy = EVENT_COPY[e.type] ?? { label: () => e.type, Icon: Clock };
        return (
          <li key={e._id} className="relative flex gap-3">
            <span
              className={cn(
                "relative z-10 grid size-8 shrink-0 place-items-center rounded-full border-2 border-line",
                copy.tone === "danger" ? "bg-danger-soft text-danger" : copy.tone === "muted" ? "bg-sunk" : "bg-card",
              )}
            >
              <copy.Icon aria-hidden className="size-4" strokeWidth={2.5} />
            </span>
            <div className="pt-1">
              <p className={cn("text-[14.5px] font-semibold", copy.tone === "danger" && "text-danger")}>{copy.label(e.actor)}</p>
              <p className="font-mono text-[12px] text-ink-3">
                <time dateTime={new Date(e.at).toISOString()}>{timeAgo(e.at)}</time>
                {e.note ? <span className="font-sans"> · {e.note}</span> : null}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Side sheet with a loan's full story: status changes + automation activity. */
export function LoanTimelineSheet({
  loan,
  onClose,
}: {
  loan: { _id: Id<"loans">; toolName: string; startDate: string; endDate: string; state: Parameters<typeof StatusPill>[0]["state"] } | null;
  onClose: () => void;
}) {
  return (
    <ModalOverlay isOpen={!!loan} onOpenChange={(o) => !o && onClose()} isDismissable className="fixed inset-0 z-50 flex justify-end" style={{ background: "rgb(23 23 23 / 0.35)" }}>
      <Modal className="h-full w-full max-w-md overflow-y-auto border-l-2 border-line bg-paper p-6">
        <Dialog className="outline-none">
          {loan ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-ink-3">Loan timeline</p>
                  <Heading slot="title" className="mt-1 font-display text-2xl font-bold">{loan.toolName}</Heading>
                  <p className="mt-1 font-mono text-[13px]">{rangeLabel(loan.startDate, loan.endDate)}</p>
                </div>
                <button type="button" onClick={onClose} aria-label="Close timeline" className="grid size-10 place-items-center rounded-control border-2 border-line bg-card hover:bg-sunk">
                  <X aria-hidden className="size-5" />
                </button>
              </div>
              <div className="mt-3"><StatusPill state={loan.state} /></div>
              <div className="mt-6"><TimelineList loanId={loan._id} /></div>
            </>
          ) : null}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
