"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { AlertTriangle, ArrowLeft, CheckCircle2 } from "lucide-react";
import { api } from "@convex/_generated/api";
import { CATEGORY_LABEL, CONDITION_LABEL, LIMITS } from "@/lib/catalog";
import { dayDate, daysInclusive, rangeLabel } from "@/lib/dates";
import { useAction } from "@/lib/useAction";
import { DateRangeField, type IsoRange } from "@/components/app/DateRangeField";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState, InlineAlert, LoadingRegion, Skeleton } from "@/components/ui/Feedback";
import { Field, TextArea } from "@/components/ui/Field";
import { AvailabilityPill, TrustedBadge } from "@/components/ui/Pills";
import { Tape } from "@/components/ui/Tape";
import { ToolArt } from "@/components/ui/ToolArt";
import { useToday } from "@/lib/useToday";
import { useStableQuery } from "@/lib/useStableQuery";

export function ToolDetail({ id }: { id: string }) {
  const today = useToday();
  const tool = useStableQuery(api.tools.get, { toolId: id, today }).data;

  if (tool === undefined) {
    return (
      <LoadingRegion label="Loading tool">
        <div className="grid gap-8 lg:grid-cols-[1fr_440px]">
          <Skeleton className="h-[460px] rounded-panel" />
          <Skeleton className="h-[560px] rounded-panel" />
        </div>
      </LoadingRegion>
    );
  }
  if (tool === null) {
    return (
      <EmptyState
        art={<ToolArt name="toolbox" category="other" className="size-20" />}
        title="This tool isn't on the shelf any more"
        body="The owner may have removed it. Plenty more to borrow, though."
        action={<ButtonLink href="/browse">Back to browse</ButtonLink>}
      />
    );
  }

  return (
    <>
      <title>{`${tool.name} · LendLoop`}</title>
      <nav aria-label="Breadcrumb" className="mb-5">
        <Link href="/browse" className="inline-flex items-center gap-1.5 font-mono text-[13px] text-ink-2 hover:text-ink">
          <ArrowLeft aria-hidden className="size-4" /> Browse <span aria-hidden>/</span> {CATEGORY_LABEL[tool.category]}
        </Link>
      </nav>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_440px]">
        <section aria-labelledby="tool-name" className="flex flex-col gap-5">
          <div className="relative">
            <ToolArt name={tool.name} category={tool.category} framed className="aspect-[16/9] w-full border-2 border-line p-6 sm:p-10 lg:aspect-[4/3] lg:p-16" />
            <Tape className="absolute -bottom-3 left-5">{`${tool.ref} / ${CATEGORY_LABEL[tool.category]}`}</Tape>
          </div>
          <div className="pt-3">
            <h1 id="tool-name" className="font-display text-[36px] font-bold leading-tight tracking-tight md:text-[44px]">{tool.name}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <AvailabilityPill available={tool.availability.state === "available"} until={tool.availability.state === "on_loan" ? dayDate(tool.availability.until) : undefined} overdue={tool.availability.state === "on_loan" && tool.availability.overdue} />
              <span className="inline-flex h-7 items-center rounded-full border-2 border-line px-2.5 text-[13px] font-medium">
                Condition: {CONDITION_LABEL[tool.condition]}
              </span>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2 text-[16px]">
              <span>{tool.isMine ? "This is your tool." : <>Lent by <strong>{tool.owner.firstName}</strong></>}</span>
              {tool.owner.isTrustedLender && !tool.isMine ? <TrustedBadge /> : null}
            </div>
            {tool.description ? (
              <div className="mt-5 rounded-panel border-2 border-line bg-card p-4">
                <p className="mb-1 font-mono text-[11px] uppercase tracking-wider text-ink-3">Owner&apos;s notes</p>
                <p className="whitespace-pre-line text-[15.5px] leading-relaxed">{tool.description}</p>
              </div>
            ) : null}
          </div>
        </section>

        {tool.isMine ? (
          <aside className="rounded-panel border-2 border-line bg-card p-6">
            <h2 className="font-display text-xl font-bold">Manage your tool</h2>
            <p className="mt-2 text-[15px] text-ink-2">Edit the details or see who has asked to borrow it.</p>
            <div className="mt-5 border-t-2 border-dashed border-line-soft pt-4">
              <h3 className="font-mono text-[11px] uppercase tracking-wider text-ink-3">Booked dates</h3>
              {tool.booked.length ? (
                <ul className="mt-2 flex flex-col gap-1.5 font-mono text-[13.5px]">
                  {[...tool.booked].sort((a, b) => a.startDate.localeCompare(b.startDate)).map((b) => (
                    <li key={b.startDate} className="flex flex-wrap items-center gap-2">
                      {rangeLabel(b.startDate, b.dueDate)}
                      {b.overdue ? <span className="rounded-full px-2 py-0.5 font-sans text-[12px] font-semibold" style={{ background: "var(--danger-soft)", color: "var(--status-declined-fg)" }}>Overdue</span> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[14px] text-ink-2">Nothing booked. It&apos;s free for anyone to ask.</p>
              )}
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <ButtonLink href={`/listings/${tool._id}/edit`} variant="secondary">Edit details</ButtonLink>
              <ButtonLink href="/requests">See requests</ButtonLink>
            </div>
          </aside>
        ) : (
          <RequestPanel tool={tool} />
        )}
      </div>
    </>
  );
}

type ToolData = NonNullable<FunctionReturnType<typeof api.tools.get>>;

function RequestPanel({ tool }: { tool: ToolData }) {
  const [range, setRange] = useState<IsoRange>(null);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState<{ start: string; end: string } | null>(null);
  const requestLoan = useMutation(api.loans.request);
  const { run, pending, error, clearError } = useAction(requestLoan);
  const errorId = useId();
  const submitRef = useRef<HTMLButtonElement>(null);
  const sentHeadingRef = useRef<HTMLHeadingElement>(null);

  // The success panel is much shorter than the form: bring it into view and
  // move focus to it, so neither sighted nor screen-reader users lose their place.
  useEffect(() => {
    if (!sent) return;
    const el = sentHeadingRef.current;
    el?.focus({ preventScroll: true });
    el?.closest("aside")?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [sent]);

  const days = range ? daysInclusive(range.start, range.end) : 0;
  const tooLong = days > LIMITS.maxLoanDays;
  const clientError = tooLong ? `Loans can be at most ${LIMITS.maxLoanDays} days. You picked ${days}.` : null;
  const shownError = clientError ?? (error && ["DATE_CONFLICT", "DUPLICATE_REQUEST", "INVALID_RANGE"].includes(error.code) ? error.message : null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!range || tooLong) return;
    const res = await run({ toolId: tool._id, startDate: range.start, endDate: range.end, message: message.trim() || undefined });
    if (res.ok) {
      setSent(range);
      setRange(null);
      setMessage("");
    }
  }

  if (sent) {
    return (
      <aside className="scroll-mt-6 rounded-panel border-2 border-line bg-card p-6 shadow-press lg:sticky lg:top-8" aria-live="polite">
        <CheckCircle2 aria-hidden className="size-9" strokeWidth={2} />
        <h2 ref={sentHeadingRef} tabIndex={-1} className="mt-3 font-display text-2xl font-bold outline-none">Your request is with {tool.owner.firstName}.</h2>
        <p className="mt-2 text-[15.5px] text-ink-2">
          You asked for {rangeLabel(sent.start, sent.end)}. {tool.owner.firstName} gets a notification and can approve it or say not this time.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <ButtonLink href="/my-requests">See my requests</ButtonLink>
          <Button variant="secondary" onClick={() => setSent(null)}>Ask for other dates</Button>
        </div>
      </aside>
    );
  }

  return (
    <aside className="rounded-panel border-2 border-line bg-card p-5 sm:p-6 lg:sticky lg:top-8">
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <div>
          <h2 className="font-display text-[22px] font-bold">Pick your dates</h2>
          <p className="mt-1 text-[14px] text-ink-2">Choose a start day, then a return day. Up to {LIMITS.maxLoanDays} days.</p>
        </div>
        {tool.myPendingRequests.length ? (
          <InlineAlert tone="info">
            You already asked for {tool.myPendingRequests.map((r) => rangeLabel(r.startDate, r.endDate)).join(", ")}.{" "}
            <Link className="underline" href="/my-requests">See it</Link>
          </InlineAlert>
        ) : null}
        <DateRangeField
          value={range}
          onChange={(r) => { setRange(r); clearError(); }}
          booked={tool.booked}
          today={tool.today}
          invalid={!!shownError}
          errorId={shownError ? errorId : undefined}
        />
        {shownError ? (
          <div id={errorId}>
            <InlineAlert icon={<AlertTriangle aria-hidden className="size-4" />}>{shownError}</InlineAlert>
          </div>
        ) : null}
        <Field label={`Message to ${tool.owner.firstName}`} optional counter={`${message.length}/${LIMITS.message.max}`}>
          {(p) => (
            <TextArea {...p} value={message} maxLength={LIMITS.message.max} onChange={(e) => setMessage(e.target.value)} placeholder="What's it for? When can you pick it up?" />
          )}
        </Field>
        <div className="flex flex-col gap-3 border-t-2 border-dashed border-line-soft pt-4">
          <p className="font-display text-[17px] font-bold" aria-live="polite">
            {range && !tooLong ? `${days} ${days === 1 ? "day" : "days"}, back by ${dayDate(range.end)}` : "No dates picked yet"}
          </p>
          <Button ref={submitRef} type="submit" size="lg" disabled={!range || tooLong} pending={pending} pendingLabel="Sending request…" className="w-full">
            Send request
          </Button>
          <p className="text-[13px] text-ink-3">{tool.owner.firstName} will get a notification and can approve or say not this time.</p>
        </div>
      </form>
    </aside>
  );
}
