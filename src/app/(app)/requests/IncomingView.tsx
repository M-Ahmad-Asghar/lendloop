"use client";
import { useState } from "react";
import { Tab, TabList, TabPanel, Tabs } from "react-aria-components";
import { useMutation } from "convex/react";
import { AlertTriangle, CalendarDays, History } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@convex/_generated/api";
import { daysInclusive, dayDate, plural, rangeLabel } from "@/lib/dates";
import { LIMITS } from "@/lib/catalog";
import { useAction } from "@/lib/useAction";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/app/PageHeader";
import { LoanTimelineSheet } from "@/components/app/LoanTimeline";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, InlineAlert, LoadingRegion, Skeleton } from "@/components/ui/Feedback";
import { Field, TextArea } from "@/components/ui/Field";
import { StatusPill } from "@/components/ui/Pills";
import { ToolArt } from "@/components/ui/ToolArt";
import { useToday } from "@/lib/useToday";
import { useStableQuery } from "@/lib/useStableQuery";

type Incoming = FunctionReturnType<typeof api.loans.incoming>;
type Row = Incoming["needsAnswer"][number];

export function IncomingView() {
  const today = useToday();
  const data = useStableQuery(api.loans.incoming, { today }).data;
  const [timelineFor, setTimelineFor] = useState<Row | null>(null);

  const tabs: { id: keyof Incoming; label: string; empty: { title: string; body: string } }[] = [
    { id: "needsAnswer", label: "Needs answer", empty: { title: "You're all caught up", body: "When a neighbour asks to borrow one of your tools, it shows up here." } },
    { id: "upcoming", label: "Upcoming", empty: { title: "Nothing coming up yet", body: "Approved loans that haven't started yet appear here." } },
    { id: "current", label: "Out now", empty: { title: "Everything's in your shed", body: "Tools that are currently lent out appear here." } },
    { id: "past", label: "Past", empty: { title: "No history yet", body: "Returned, declined and cancelled requests are kept here." } },
  ];

  return (
    <>
      <PageHeader tape="Incoming requests" title="People asking to borrow your tools" />
      {data === undefined ? (
        <LoadingRegion label="Loading requests">
          <div className="flex flex-col gap-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 rounded-panel" />)}</div>
        </LoadingRegion>
      ) : (
        <Tabs defaultSelectedKey={data.needsAnswer.length || !data.current.length ? "needsAnswer" : "current"}>
          <TabList aria-label="Request groups" className="mb-6 flex gap-1 overflow-x-auto border-b-2 border-line-soft">
            {tabs.map((t) => (
              <Tab
                key={t.id}
                id={t.id}
                className={({ isSelected }) =>
                  cn(
                    "-mb-0.5 flex h-11 cursor-pointer items-center gap-2 whitespace-nowrap border-b-[3px] px-3 text-[15px] font-medium outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-focus",
                    isSelected ? "border-ink font-semibold" : "border-transparent text-ink-2 hover:text-ink",
                  )
                }
              >
                {t.label}
                <span className="font-mono text-[12px]">({data[t.id].length})</span>
              </Tab>
            ))}
          </TabList>
          {tabs.map((t) => (
            <TabPanel key={t.id} id={t.id} className="outline-none">
              {data[t.id].length === 0 ? (
                <EmptyState
                  art={<ToolArt name="toolbox" category="other" className="size-16" />}
                  title={t.empty.title}
                  body={t.empty.body}
                  action={t.id === "needsAnswer" ? <ButtonLink href="/listings/new" variant="secondary">List another tool</ButtonLink> : undefined}
                />
              ) : (
                <ul className="flex flex-col gap-4">
                  {data[t.id].map((row) => (
                    <li key={row._id}>
                      <RequestCard row={row} onTimeline={() => setTimelineFor(row)} />
                    </li>
                  ))}
                </ul>
              )}
            </TabPanel>
          ))}
        </Tabs>
      )}
      <LoanTimelineSheet loan={timelineFor} onClose={() => setTimelineFor(null)} />
    </>
  );
}

function RequestCard({ row, onTimeline }: { row: Row; onTimeline: () => void }) {
  const decide = useMutation(api.loans.decide);
  const markReturned = useMutation(api.loans.markReturned);
  const approve = useAction(decide, { success: `Approved. ${row.borrowerFirstName} will get a notification.` });
  const decline = useAction(decide, { success: `Done. We'll let ${row.borrowerFirstName} know.` });
  const returned = useAction(markReturned, { success: `${row.toolName} is back on your shelf.` });
  const [declineOpen, setDeclineOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [note, setNote] = useState("");
  const days = daysInclusive(row.startDate, row.endDate);
  const blocked = !!row.conflict || row.expired;

  return (
    <article className={cn("rounded-panel border-2 border-line bg-card p-4 sm:p-5", row.state === "requested" && row.conflict && "border-dashed")}>
      <div className="flex gap-3 sm:gap-4">
        <ToolArt name={row.toolName} category={row.toolCategory} framed className="size-14 shrink-0 sm:size-24" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="font-display text-[19px] font-bold leading-snug">
              {row.state === "requested" ? (
                <>{row.borrowerFirstName} wants to borrow your {row.toolName}</>
              ) : (
                <>{row.toolName} <span className="font-sans text-[16px] font-medium text-ink-2">with {row.borrowerFirstName}</span></>
              )}
            </h3>
            <StatusPill state={row.state} />
          </div>
          <p className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[13.5px]">
            <CalendarDays aria-hidden className="size-4" /> {rangeLabel(row.startDate, row.endDate)} ({plural(days, "day")})
          </p>
          {row.message ? (
            <blockquote className="relative mt-3 max-w-xl rounded-control bg-sunk px-3.5 py-2.5 text-[14.5px] before:absolute before:-top-1.5 before:left-5 before:size-3 before:rotate-45 before:bg-sunk">
              <span className="sr-only">{row.borrowerFirstName} wrote: </span>
              {row.message}
            </blockquote>
          ) : null}
          {row.state === "requested" && row.conflict ? (
            <InlineAlert className="mt-3" icon={<AlertTriangle aria-hidden className="size-4" />}>
              {row.conflict.overdue ? (
                <>Your {row.toolName} is still out from a loan that was due back {dayDate(row.conflict.endDate)}. Once you mark it returned in “Out now”, you can approve this.</>
              ) : (
                <>Clashes with an approved loan {rangeLabel(row.conflict.startDate, row.conflict.endDate)}. You can only say not this time.</>
              )}
            </InlineAlert>
          ) : null}
          {row.expired ? (
            <InlineAlert tone="warning" className="mt-3">These dates have already started. Say not this time and they can ask again.</InlineAlert>
          ) : null}
          {row.state === "overdue" ? (
            <InlineAlert className="mt-3" icon={<AlertTriangle aria-hidden className="size-4" />}>
              Was due back {dayDate(row.endDate)}.{row.lastReminderAt ? " We've sent a reminder." : ""}
            </InlineAlert>
          ) : null}
          {row.declineNote ? <p className="mt-2 text-[14px] text-ink-2">Your note: “{row.declineNote}”</p> : null}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {row.state === "requested" ? (
              <>
                <Button
                  onClick={() => approve.run({ loanId: row._id, decision: "approve" })}
                  pending={approve.pending}
                  pendingLabel="Approving…"
                  disabled={blocked || decline.pending}
                >
                  Approve
                </Button>
                <Button variant="secondary" onClick={() => setDeclineOpen(true)} disabled={approve.pending}>
                  Not this time
                </Button>
              </>
            ) : null}
            {row.state === "current" || row.state === "overdue" ? (
              <Button onClick={() => setReturnOpen(true)}>Mark returned</Button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={onTimeline} icon={<History aria-hidden className="size-4" />}>
              Timeline
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={declineOpen}
        onOpenChange={setDeclineOpen}
        title={`Say not this time to ${row.borrowerFirstName}?`}
        body={`They asked for ${rangeLabel(row.startDate, row.endDate)}. They can still ask for other dates.`}
        confirmLabel="Not this time"
        pendingLabel="Sending…"
        pending={decline.pending}
        error={decline.error?.message}
        onConfirm={async () => {
          const r = await decline.run({ loanId: row._id, decision: "decline", note: note.trim() || undefined });
          if (r.ok) setDeclineOpen(false);
        }}
      >
        <Field label="Add a short note" optional counter={`${note.length}/${LIMITS.declineNote.max}`}>
          {(p) => <TextArea {...p} value={note} maxLength={LIMITS.declineNote.max} onChange={(e) => setNote(e.target.value)} placeholder="e.g. I need it that weekend" />}
        </Field>
      </ConfirmDialog>

      <ConfirmDialog
        open={returnOpen}
        onOpenChange={setReturnOpen}
        tone="primary"
        title={`Is the ${row.toolName} back with you?`}
        body={`This closes the loan with ${row.borrowerFirstName} and frees up the dates.`}
        confirmLabel="Yes, it's back"
        pendingLabel="Saving…"
        pending={returned.pending}
        error={returned.error?.message}
        onConfirm={async () => {
          const r = await returned.run({ loanId: row._id });
          if (r.ok) setReturnOpen(false);
        }}
      />
    </article>
  );
}
