"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation } from "convex/react";
import { CalendarDays, History } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@convex/_generated/api";
import { dayDate, rangeLabel } from "@/lib/dates";
import { useAction } from "@/lib/useAction";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/app/PageHeader";
import { LoanTimelineSheet } from "@/components/app/LoanTimeline";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, LoadingRegion, Skeleton } from "@/components/ui/Feedback";
import { StatusPill } from "@/components/ui/Pills";
import { ToolArt } from "@/components/ui/ToolArt";
import { useToday } from "@/lib/useToday";
import { useStableQuery } from "@/lib/useStableQuery";

type Row = FunctionReturnType<typeof api.loans.myRequests>[number];
const FILTERS = [
  { id: "all", label: "All", test: () => true },
  { id: "waiting", label: "Waiting", test: (r: Row) => r.state === "requested" && !r.expired },
  { id: "approved", label: "Approved", test: (r: Row) => ["upcoming", "current", "overdue"].includes(r.state) },
  { id: "past", label: "Past", test: (r: Row) => ["declined", "cancelled", "returned"].includes(r.state) || r.expired },
] as const;

function statusLine(r: Row): string {
  switch (r.state) {
    case "requested":
      return r.expired
        ? `These dates started before ${r.ownerFirstName} answered. You can ask for new dates.`
        : `Your request is with ${r.ownerFirstName}.`;
    case "upcoming": return `Approved. Pick it up from ${r.ownerFirstName} on ${dayDate(r.startDate)}.`;
    case "current": return `It's with you. Back to ${r.ownerFirstName} by ${dayDate(r.endDate)}.`;
    case "overdue": return `This was due back on ${dayDate(r.endDate)}. Please return it to ${r.ownerFirstName}.`;
    case "declined": return `${r.ownerFirstName} said not this time.${r.declineNote ? ` “${r.declineNote}”` : ""}`;
    case "cancelled": return "Cancelled.";
    case "returned": return `Returned. Thanks for looking after it.`;
  }
}

export function MyRequestsView() {
  const today = useToday();
  const rows = useStableQuery(api.loans.myRequests, { today }).data;
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [timelineFor, setTimelineFor] = useState<Row | null>(null);
  const visible = rows?.filter(FILTERS.find((f) => f.id === filter)!.test);

  return (
    <>
      <PageHeader tape="My requests" title="Things you asked to borrow" actions={<ButtonLink href="/browse" variant="secondary">Find a tool</ButtonLink>} />
      <div role="group" aria-label="Filter requests" className="mb-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cn("h-10 rounded-full border-2 px-4 text-[14px] font-medium", filter === f.id ? "border-line bg-accent font-semibold" : "border-line-soft bg-card hover:border-line")}
          >
            {f.label}
            {rows ? <span className="ml-1.5 font-mono text-[12px]">({rows.filter(f.test).length})</span> : null}
          </button>
        ))}
      </div>
      {visible === undefined ? (
        <LoadingRegion label="Loading your requests">
          <div className="flex flex-col gap-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 rounded-panel" />)}</div>
        </LoadingRegion>
      ) : visible.length === 0 ? (
        <EmptyState
          art={<ToolArt name="drill" category="power_tools" className="size-16" />}
          title={rows?.length ? "Nothing in this group" : "You haven't asked for anything yet"}
          body={rows?.length ? "Try another filter." : "Find something in the shed and send your first request."}
          action={rows?.length ? undefined : <ButtonLink href="/browse">Browse tools</ButtonLink>}
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {visible.map((r) => (
            <li key={r._id}><RequestRow row={r} onTimeline={() => setTimelineFor(r)} /></li>
          ))}
        </ul>
      )}
      <LoanTimelineSheet loan={timelineFor} onClose={() => setTimelineFor(null)} />
    </>
  );
}

function RequestRow({ row, onTimeline }: { row: Row; onTimeline: () => void }) {
  const cancel = useMutation(api.loans.cancel);
  const action = useAction(cancel, { success: `Cancelled. We'll let ${row.ownerFirstName} know.` });
  const [open, setOpen] = useState(false);
  const canCancel = (row.state === "requested" && !row.expired) || row.state === "upcoming";
  return (
    <article className="flex flex-col gap-4 rounded-panel border-2 border-line bg-card p-4 sm:flex-row sm:items-center">
      <ToolArt name={row.toolName} category={row.toolCategory} framed className="size-20 shrink-0" />
      <div className="min-w-0 flex-1">
        <h3 className="font-display text-[19px] font-bold">
          <Link href={`/tools/${row.toolId}`} className="hover:underline">{row.toolName}</Link>
          <span className="ml-2 font-sans text-[15px] font-medium text-ink-2">from {row.ownerFirstName}</span>
        </h3>
        <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-[13.5px]"><CalendarDays aria-hidden className="size-4" /> {rangeLabel(row.startDate, row.endDate)}</p>
        <p className={cn("mt-1.5 text-[14.5px]", row.state === "overdue" ? "font-semibold text-danger" : "text-ink-2")}>{statusLine(row)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
        <StatusPill state={row.state} detail={row.expired ? "no answer" : undefined} />
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={onTimeline} icon={<History aria-hidden className="size-4" />}>Timeline</Button>
          {canCancel ? <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>Cancel request</Button> : null}
          {row.state === "declined" || row.expired ? <ButtonLink href={`/tools/${row.toolId}`} variant="secondary" size="sm">Find other dates</ButtonLink> : null}
        </div>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={row.state === "upcoming" ? "Cancel this approved loan?" : "Cancel your request?"}
        body={`${row.toolName}, ${rangeLabel(row.startDate, row.endDate)}. ${row.ownerFirstName} will get a notification.`}
        confirmLabel={row.state === "upcoming" ? "Cancel loan" : "Cancel request"}
        pendingLabel="Cancelling…"
        pending={action.pending}
        error={action.error?.message}
        onConfirm={async () => {
          const r = await action.run({ loanId: row._id });
          if (r.ok) setOpen(false);
        }}
      />
    </article>
  );
}
