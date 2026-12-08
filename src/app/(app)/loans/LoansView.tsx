"use client";
import { useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Bell } from "lucide-react";
import { api } from "@convex/_generated/api";
import { dayDate, daysInclusive, plural, timeAgo, rangeLabel } from "@/lib/dates";
import { useAction } from "@/lib/useAction";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/app/PageHeader";
import { LoanTimelineSheet, TimelineList } from "@/components/app/LoanTimeline";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, LoadingRegion, Skeleton } from "@/components/ui/Feedback";
import { StatusPill } from "@/components/ui/Pills";
import { ToolArt } from "@/components/ui/ToolArt";
import { useToday } from "@/lib/useToday";
import { useStableQuery } from "@/lib/useStableQuery";

type Data = FunctionReturnType<typeof api.loans.active>;
type Row = Data["lending"][number];

function dueLine(r: Row, today: string): string {
  if (r.state === "upcoming") return `Starts ${dayDate(r.startDate)}`;
  if (r.state === "overdue") return `${plural(daysInclusive(r.endDate, today) - 1, "day")} overdue`;
  const left = daysInclusive(today, r.endDate) - 1;
  return left === 0 ? "Due back today" : `Due back in ${plural(left, "day")}`;
}

export function LoansView() {
  const today = useToday();
  const data = useStableQuery(api.loans.active, { today }).data;
  const [side, setSide] = useState<"lending" | "borrowing">("lending");
  const [selected, setSelected] = useState<Row | null>(null);
  const [sheet, setSheet] = useState<Row | null>(null);
  const rows = data?.[side];
  const current = selected && rows?.some((r) => r._id === selected._id) ? selected : rows?.[0] ?? null;

  return (
    <>
      <PageHeader tape="Active loans" title="Out in the neighbourhood" />
      <div role="group" aria-label="Show loans" className="mb-6 inline-flex rounded-control border-2 border-line bg-card p-1">
        {(["lending", "borrowing"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={side === s}
            onClick={() => setSide(s)}
            className={cn("h-10 rounded-[6px] px-4 text-[15px] font-semibold", side === s ? "bg-accent shadow-[inset_0_0_0_2px_var(--ink)]" : "hover:bg-sunk")}
          >
            {s === "lending" ? "Lending" : "Borrowing"}
            {data ? <span className="ml-1.5 font-mono text-[12px]">({data[s].length})</span> : null}
          </button>
        ))}
      </div>

      {rows === undefined ? (
        <LoadingRegion label="Loading loans">
          <Skeleton className="h-72 rounded-panel" />
        </LoadingRegion>
      ) : rows.length === 0 ? (
        <EmptyState
          art={<ToolArt name="ladder" category="hand_tools" className="size-16" />}
          title={side === "lending" ? "Nothing lent out right now" : "You're not borrowing anything"}
          body={side === "lending" ? "When you approve a request, the loan shows up here until it's back." : "Approved requests show up here with their return dates."}
          action={<ButtonLink href={side === "lending" ? "/requests" : "/browse"} variant="secondary">{side === "lending" ? "Check requests" : "Browse tools"}</ButtonLink>}
        />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
          <ul className="divide-y-2 divide-line-soft overflow-hidden rounded-panel border-2 border-line bg-card">
            {rows.map((r) => (
              <LoanRow
                key={r._id}
                row={r}
                today={data!.today}
                side={side}
                selected={current?._id === r._id}
                onSelect={() => { setSelected(r); if (window.matchMedia("(max-width: 1023px)").matches) setSheet(r); }}
              />
            ))}
          </ul>
          {current ? (
            <aside aria-label="Loan timeline" className="hidden rounded-panel border-2 border-line bg-card p-5 lg:block">
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-3">Loan timeline</p>
              <h2 className="mt-1 font-display text-lg font-bold">
                {current.toolName}, with {side === "lending" ? current.borrowerFirstName : current.ownerFirstName}
              </h2>
              <div className="mt-5"><TimelineList loanId={current._id} /></div>
            </aside>
          ) : null}
        </div>
      )}
      <LoanTimelineSheet loan={sheet} onClose={() => setSheet(null)} />
    </>
  );
}

function LoanRow({ row, today, side, selected, onSelect }: { row: Row; today: string; side: "lending" | "borrowing"; selected: boolean; onSelect: () => void }) {
  const markReturned = useMutation(api.loans.markReturned);
  const action = useAction(markReturned, { success: `${row.toolName} is back on your shelf.` });
  const [open, setOpen] = useState(false);
  const other = side === "lending" ? row.borrowerFirstName : row.ownerFirstName;
  return (
    <li className={cn("relative flex flex-col gap-3 p-4 sm:flex-row sm:items-center", selected && "bg-accent-soft/40 lg:shadow-[inset_4px_0_0_var(--ink)]")}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <ToolArt name={row.toolName} category={row.toolCategory} className="size-14 shrink-0 sm:size-16" />
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-[18px] font-bold">
            <button type="button" onClick={onSelect} className="text-left after:absolute after:inset-0 hover:underline">
              {row.toolName}
            </button>
          </h3>
          <p className="text-[14.5px] text-ink-2">{side === "lending" ? `with ${other}` : `from ${other}`}</p>
          <p className="font-mono text-[13px]">{row.state === "upcoming" ? rangeLabel(row.startDate, row.endDate) : `Due ${dayDate(row.endDate)}`}</p>
        </div>
      </div>
      <div className="relative z-10 flex flex-wrap items-center gap-3 sm:flex-col sm:items-end">
        <StatusPill state={row.state} detail={row.state === "overdue" ? dueLine(row, today) : undefined} />
        {row.state !== "overdue" ? <span className="text-[13px] text-ink-2">{dueLine(row, today)}</span> : null}
        {row.lastReminderAt ? (
          <span className="inline-flex items-center gap-1 text-[12.5px] text-ink-3"><Bell aria-hidden className="size-3.5" /> Reminder sent {timeAgo(row.lastReminderAt)}</span>
        ) : null}
        {side === "lending" && row.state !== "upcoming" ? (
          <Button size="sm" variant={row.state === "overdue" ? "primary" : "secondary"} onClick={() => setOpen(true)}>Mark returned</Button>
        ) : null}
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        tone="primary"
        title={`Is the ${row.toolName} back with you?`}
        body={`This closes the loan with ${other} and frees up the dates.`}
        confirmLabel="Yes, it's back"
        pendingLabel="Saving…"
        pending={action.pending}
        error={action.error?.message}
        onConfirm={async () => {
          const r = await action.run({ loanId: row._id });
          if (r.ok) setOpen(false);
        }}
      />
    </li>
  );
}
