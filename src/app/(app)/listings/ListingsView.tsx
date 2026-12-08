"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation } from "convex/react";
import { Plus } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@convex/_generated/api";
import { CONDITION_LABEL } from "@/lib/catalog";
import { shortDate, plural } from "@/lib/dates";
import { useAction } from "@/lib/useAction";
import { PageHeader } from "@/components/app/PageHeader";
import { AvailabilityStrip } from "@/components/ui/AvailabilityStrip";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, LoadingRegion, Skeleton } from "@/components/ui/Feedback";
import { AvailabilityPill, CategoryChip } from "@/components/ui/Pills";
import { ToolArt } from "@/components/ui/ToolArt";
import { useToday } from "@/lib/useToday";
import { useStableQuery } from "@/lib/useStableQuery";

type Row = FunctionReturnType<typeof api.tools.mine>[number];

export function ListingsView() {
  const today = useToday();
  const tools = useStableQuery(api.tools.mine, { today }).data;
  return (
    <>
      <PageHeader
        tape="My listings"
        title="Your shed"
        intro="Tools you're lending to the neighbourhood."
        actions={<ButtonLink href="/listings/new" icon={<Plus aria-hidden className="size-4" strokeWidth={3} />}>List a tool</ButtonLink>}
      />
      {tools === undefined ? (
        <LoadingRegion label="Loading your tools">
          <div className="grid gap-5 md:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-56 rounded-panel" />)}</div>
        </LoadingRegion>
      ) : tools.length === 0 ? (
        <EmptyState
          art={<ToolArt name="toolbox" category="other" className="size-20" />}
          title="Nothing listed yet"
          body="That drill you use twice a year? Someone nearby needs it this weekend."
          action={<ButtonLink href="/listings/new">List your first tool</ButtonLink>}
        />
      ) : (
        <ul className="grid gap-5 md:grid-cols-2">
          {tools.map((t) => <li key={t._id} className="flex"><ListingCard tool={t} /></li>)}
        </ul>
      )}
    </>
  );
}

function ListingCard({ tool }: { tool: Row }) {
  const remove = useAction(useMutation(api.tools.remove), {
    success: (r) => (r.cancelledRequests ? `Removed. ${plural(r.cancelledRequests, "pending request")} cancelled and the borrowers told.` : "Removed from LendLoop."),
  });
  const [open, setOpen] = useState(false);
  return (
    <article className="flex w-full flex-col rounded-panel border-2 border-line bg-card p-4">
      <div className="flex gap-4">
        <ToolArt name={tool.name} category={tool.category} framed className="size-20 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5"><CategoryChip category={tool.category} /><span className="font-mono text-[11px] text-ink-3">{tool.ref}</span></div>
          <h3 className="mt-1 font-display text-[19px] font-bold"><Link href={`/tools/${tool._id}`} className="hover:underline">{tool.name}</Link></h3>
          <p className="text-[14px] text-ink-2">{CONDITION_LABEL[tool.condition]} condition</p>
        </div>
      </div>
      <div className="mt-4"><AvailabilityStrip strip={tool.strip} compact /></div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <AvailabilityPill available={tool.availability.state === "available"} until={tool.availability.state === "on_loan" ? shortDate(tool.availability.until) : undefined} overdue={tool.availability.state === "on_loan" && tool.availability.overdue} />
        {tool.pendingCount ? (
          <Link href="/requests" className="inline-flex h-7 items-center rounded-full px-2.5 font-mono text-[11.5px] font-bold uppercase" style={{ background: "var(--status-requested-bg)", color: "var(--status-requested-fg)" }}>
            {plural(tool.pendingCount, "request")} waiting
          </Link>
        ) : null}
      </div>
      <div className="mt-4 flex flex-wrap gap-2 border-t-2 border-dashed border-line-soft pt-4">
        <ButtonLink href={`/listings/${tool._id}/edit`} variant="secondary" size="sm">Edit</ButtonLink>
        <Button variant="danger" size="sm" onClick={() => setOpen(true)} disabled={tool.activeLoanCount > 0} title={tool.activeLoanCount > 0 ? "Wait until approved loans are returned" : undefined}>
          Remove
        </Button>
        {tool.activeLoanCount > 0 ? <span className="self-center text-[12.5px] text-ink-3">Can&apos;t remove while a loan is approved</span> : null}
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Remove ${tool.name}?`}
        body={tool.pendingCount ? `${plural(tool.pendingCount, "pending request")} will be cancelled and the borrowers notified. Past loans stay in the history.` : "It disappears from browse. Past loans stay in the history."}
        confirmLabel="Remove tool"
        pendingLabel="Removing…"
        pending={remove.pending}
        error={remove.error?.message}
        onConfirm={async () => {
          const r = await remove.run({ toolId: tool._id });
          if (r.ok) setOpen(false);
        }}
      />
    </article>
  );
}
