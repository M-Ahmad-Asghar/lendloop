"use client";
import { useState } from "react";
import { Tab, TabList, TabPanel, Tabs } from "react-aria-components";
import { useMutation, useQuery } from "convex/react";
import { AlertTriangle, CheckCircle2, Clock, Lock, RefreshCw } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { LIMITS } from "@/lib/catalog";
import { rangeLabel, timeAgo } from "@/lib/dates";
import { useAction } from "@/lib/useAction";
import { cn } from "@/lib/cn";
import { useMe } from "@/components/app/UserGate";
import { PageHeader } from "@/components/app/PageHeader";
import { LoanTimelineSheet } from "@/components/app/LoanTimeline";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState, LoadingRegion, Skeleton, StaleRegion } from "@/components/ui/Feedback";
import { Field, Input } from "@/components/ui/Field";
import { CategoryChip, StatusPill } from "@/components/ui/Pills";
import { useToday } from "@/lib/useToday";
import { useStableQuery } from "@/lib/useStableQuery";

export function AdminView() {
  const me = useMe();
  if (me?.role !== "admin") {
    return (
      <EmptyState
        art={<Lock aria-hidden className="size-10" />}
        title="Admins only"
        body="This area is for LendLoop admins. Admin access is granted on the server, not in the app."
        action={<ButtonLink href="/browse">Back to browse</ButtonLink>}
      />
    );
  }
  const tabs = [
    { id: "loans", label: "All loans" },
    { id: "automation", label: "Automation" },
    { id: "listings", label: "Listings" },
    { id: "users", label: "Users" },
  ];
  return (
    <>
      <PageHeader tape="Admin" title="Keeping the loop healthy" intro="Loans are read-only here: admins can't approve, decline or rewrite anyone's loan." />
      <Tabs defaultSelectedKey="loans">
        <TabList aria-label="Admin sections" className="mb-6 flex gap-1 overflow-x-auto border-b-2 border-line-soft">
          {tabs.map((t) => (
            <Tab
              key={t.id}
              id={t.id}
              className={({ isSelected }) =>
                cn(
                  "-mb-0.5 flex h-11 cursor-pointer items-center whitespace-nowrap border-b-[3px] px-3 text-[15px] font-medium outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-focus",
                  isSelected ? "border-ink font-semibold" : "border-transparent text-ink-2 hover:text-ink",
                )
              }
            >
              {t.label}
            </Tab>
          ))}
        </TabList>
        <TabPanel id="loans" className="outline-none"><LoansTab /></TabPanel>
        <TabPanel id="automation" className="outline-none"><AutomationTab /></TabPanel>
        <TabPanel id="listings" className="outline-none"><ListingsTab /></TabPanel>
        <TabPanel id="users" className="outline-none"><UsersTab /></TabPanel>
      </Tabs>
    </>
  );
}

const LOAN_FILTERS = ["all", "requested", "approved", "overdue", "returned", "declined", "cancelled"] as const;
type LoanRow = FunctionReturnType<typeof api.admin.allLoans>[number];

function LoansTab() {
  const [filter, setFilter] = useState<(typeof LOAN_FILTERS)[number]>("all");
  const today = useToday();
  const { data: loans, isStale } = useStableQuery(api.admin.allLoans, { filter, today });
  const [timeline, setTimeline] = useState<LoanRow | null>(null);
  return (
    <>
      <div role="group" aria-label="Filter loans by status" className="mb-4 flex flex-wrap gap-2">
        {LOAN_FILTERS.map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={cn("h-9 rounded-full border-2 px-3.5 text-[13.5px] font-medium capitalize", filter === f ? "border-line bg-ink text-paper" : "border-line-soft bg-card hover:border-line")}>
            {f}
          </button>
        ))}
      </div>
      <StaleRegion isStale={isStale}>
      {loans === undefined ? (
        <LoadingRegion label="Loading loans"><Skeleton className="h-80 rounded-panel" /></LoadingRegion>
      ) : loans.length === 0 ? (
        <EmptyState title="No loans in this view" />
      ) : (
        <div className="overflow-x-auto rounded-panel border-2 border-line bg-card">
          <table className="w-full min-w-[760px] text-left text-[14px]">
            <caption className="sr-only">All loans, newest first</caption>
            <thead className="border-b-2 border-line bg-sunk font-mono text-[11.5px] uppercase tracking-wider">
              <tr>
                <th scope="col" className="px-4 py-2.5">Ref</th>
                <th scope="col" className="px-4 py-2.5">Tool</th>
                <th scope="col" className="px-4 py-2.5">Borrower</th>
                <th scope="col" className="px-4 py-2.5">Lender</th>
                <th scope="col" className="px-4 py-2.5">Dates</th>
                <th scope="col" className="px-4 py-2.5">Status</th>
                <th scope="col" className="px-4 py-2.5"><span className="sr-only">Timeline</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {loans.map((l) => (
                <tr key={l._id} className="h-12 hover:bg-paper">
                  <td className="whitespace-nowrap px-4 font-mono text-[13px]">{l.ref}</td>
                  <td className="px-4 font-medium">{l.toolName}</td>
                  <td className="px-4">{l.borrower}</td>
                  <td className="px-4">{l.lender}</td>
                  <td className="whitespace-nowrap px-4 font-mono text-[13px]">{rangeLabel(l.startDate, l.endDate)}</td>
                  <td className="whitespace-nowrap px-4"><StatusPill state={l.state} /></td>
                  <td className="px-4 text-right">
                    <Button variant="ghost" size="sm" onClick={() => setTimeline(l)} aria-label={`Timeline for ${l.toolName}, ${l.borrower}`}>Timeline</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </StaleRegion>
      <LoanTimelineSheet loan={timeline} onClose={() => setTimeline(null)} />
    </>
  );
}

function AutomationTab() {
  const data = useQuery(api.admin.automation);
  const retry = useAction(useMutation(api.admin.retryEvent), { success: "Queued for another try." });
  const [retryingId, setRetryingId] = useState<string | null>(null);
  if (data === undefined) return <LoadingRegion label="Loading automation"><Skeleton className="h-80 rounded-panel" /></LoadingRegion>;
  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-3 gap-3">
        {[
          { label: "Delivered", value: data.counts.delivered, Icon: CheckCircle2 },
          { label: "Pending", value: data.counts.pending, Icon: Clock },
          { label: "Failed", value: data.counts.failed, Icon: AlertTriangle, danger: data.counts.failed > 0 },
        ].map((s) => (
          <div key={s.label} className={cn("rounded-panel border-2 bg-card p-4", s.danger ? "border-danger" : "border-line")}>
            <dt className="flex items-center gap-1.5 font-mono text-[11.5px] uppercase tracking-wider text-ink-2"><s.Icon aria-hidden className="size-4" />{s.label}</dt>
            <dd className={cn("mt-1 font-display text-3xl font-bold", s.danger && "text-danger")}>{s.value}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="events-h">
        <h2 id="events-h" className="mb-3 font-display text-xl font-bold">Outbox: Convex → n8n</h2>
        {data.events.length === 0 ? <EmptyState title="No events yet" body="Every loan status change creates one." /> : (
          <ul className="divide-y-2 divide-line-soft overflow-hidden rounded-panel border-2 border-line bg-card">
            {data.events.map((e) => (
              <li key={e._id} className={cn("flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center", e.status === "failed" && "shadow-[inset_4px_0_0_var(--danger)]")}>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[13.5px] font-bold">{e.type}</p>
                  <p className="text-[13px] text-ink-2">
                    {e.status === "delivered"
                      ? `Delivered ${timeAgo(e.deliveredAt!)}${e.notifiedAt ? " · notification sent" : " · n8n hasn't confirmed sending yet"}`
                      : null}
                    {e.status === "pending" ? `Pending · attempt ${e.attempts + 1} of ${LIMITS.deliveryAttempts}${e.lastError ? ` · last error: ${e.lastError}` : ""}` : null}
                    {e.status === "failed" ? `Failed after ${e.attempts} ${e.attempts === 1 ? "attempt" : "attempts"} · ${e.lastError ?? "unknown error"}` : null}
                  </p>
                  <p className="font-mono text-[11px] text-ink-3">{e.eventId} · {timeAgo(e.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <EventStatus status={e.status} />
                  {e.status === "failed" ? (
                    <Button size="sm" variant="secondary" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={async () => { setRetryingId(e._id); await retry.run({ automationEventId: e._id }); setRetryingId(null); }} pending={retry.pending && retryingId === e._id} disabled={retry.pending && retryingId !== e._id} aria-label={`Retry ${e.type} event`}>
                      Retry
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="rem-h">
          <h2 id="rem-h" className="mb-3 font-display text-xl font-bold">Overdue reminders (n8n → Convex)</h2>
          {data.reminders.length === 0 ? <EmptyState title="No reminders yet" body="The daily n8n workflow writes one row per loan per day." /> : (
            <ul className="divide-y divide-line-soft rounded-panel border-2 border-line bg-card">
              {data.reminders.map((r) => (
                <li key={r._id} className="px-4 py-2.5">
                  <p className="break-all font-mono text-[12px]">{r.idempotencyKey}</p>
                  <p className="text-[13px] text-ink-2">{r.status} via {r.channel} · {timeAgo(r.sentAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="err-h">
          <h2 id="err-h" className="mb-3 font-display text-xl font-bold">Workflow errors</h2>
          {data.workflowErrors.length === 0 ? <EmptyState title="No workflow errors" body="n8n's error workflow reports failures here." /> : (
            <ul className="divide-y divide-line-soft rounded-panel border-2 border-danger bg-card">
              {data.workflowErrors.map((w) => (
                <li key={w._id} className="px-4 py-2.5">
                  <p className="text-[14px] font-semibold">{w.workflow}{w.node ? <span className="font-normal text-ink-2"> · {w.node}</span> : null}</p>
                  <p className="text-[13px] text-danger">{w.message}</p>
                  <p className="font-mono text-[11px] text-ink-3">{timeAgo(w.at)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function EventStatus({ status }: { status: "pending" | "delivered" | "failed" }) {
  const map = {
    delivered: { label: "Delivered", token: "approved", Icon: CheckCircle2 },
    pending: { label: "Pending", token: "requested", Icon: Clock },
    failed: { label: "Failed", token: "declined", Icon: AlertTriangle },
  }[status];
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 font-mono text-[11.5px] font-bold uppercase" style={{ background: `var(--status-${map.token}-bg)`, color: `var(--status-${map.token}-fg)` }}>
      <map.Icon aria-hidden className="size-3.5" /> {map.label}
    </span>
  );
}

function ListingsTab() {
  const tools = useQuery(api.admin.tools);
  const [target, setTarget] = useState<{ _id: Id<"tools">; name: string } | null>(null);
  const [reason, setReason] = useState("");
  const remove = useAction(useMutation(api.admin.removeTool), { success: "Listing removed." });
  if (tools === undefined) return <LoadingRegion label="Loading listings"><Skeleton className="h-64 rounded-panel" /></LoadingRegion>;
  if (tools.length === 0) return <EmptyState title="No active listings" />;
  return (
    <>
      <ul className="divide-y-2 divide-line-soft rounded-panel border-2 border-line bg-card">
        {tools.map((t) => (
          <li key={t._id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="w-20 font-mono text-[13px]">{t.ref}</span>
            <span className="min-w-0 flex-1 font-medium">{t.name} <span className="font-normal text-ink-2">· {t.owner}</span></span>
            <CategoryChip category={t.category} />
            <Button size="sm" variant="danger" onClick={() => { setTarget(t); setReason(""); }}>Remove</Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!target}
        onOpenChange={(o) => !o && setTarget(null)}
        title={`Remove ${target?.name ?? "listing"}?`}
        body="Pending requests are cancelled and borrowers told. It's blocked while a loan is approved, so nobody's plans get cancelled silently."
        confirmLabel="Remove listing"
        pendingLabel="Removing…"
        pending={remove.pending}
        error={remove.error?.message}
        onConfirm={async () => {
          if (!target) return;
          const r = await remove.run({ toolId: target._id, reason });
          if (r.ok) setTarget(null);
        }}
      >
        <Field label="Reason (kept in the audit log)" error={remove.error?.field === "reason" ? remove.error.message : undefined}>
          {(p) => <Input {...p} value={reason} maxLength={LIMITS.removeReason.max} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Not a tool, or unsafe" />}
        </Field>
      </ConfirmDialog>
    </>
  );
}

function UsersTab() {
  const users = useQuery(api.admin.users);
  const setTrusted = useAction(useMutation(api.admin.setTrusted));
  const [savingId, setSavingId] = useState<string | null>(null);
  if (users === undefined) return <LoadingRegion label="Loading users"><Skeleton className="h-64 rounded-panel" /></LoadingRegion>;
  return (
    <ul className="divide-y-2 divide-line-soft rounded-panel border-2 border-line bg-card">
      {users.map((u) => (
        <li key={u._id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{u.firstName} {u.role === "admin" ? <span className="ml-1 font-mono text-[11px] font-bold uppercase">· admin</span> : null}</p>
            <p className="truncate font-mono text-[12px] text-ink-3">{u.email}</p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus">
            <input
              type="checkbox"
              role="switch"
              className="peer sr-only"
              checked={u.isTrustedLender}
              aria-label={`Trusted lender: ${u.firstName}`}
              disabled={savingId === u._id}
              onChange={async (e) => {
                setSavingId(u._id);
                await setTrusted.run({ userId: u._id, trusted: e.target.checked });
                setSavingId(null);
              }}
            />
            <span aria-hidden className="relative h-6 w-10 rounded-full border-2 border-line bg-sunk transition-colors peer-checked:bg-accent after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-ink after:transition-transform peer-checked:after:translate-x-4" />
            Trusted lender
          </label>
        </li>
      ))}
    </ul>
  );
}
