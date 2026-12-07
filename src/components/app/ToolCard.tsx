import Link from "next/link";
import type { Category } from "@/lib/catalog";
import { CONDITION_LABEL, type Condition } from "@/lib/catalog";
import { shortDate } from "@/lib/dates";
import { AvailabilityStrip } from "@/components/ui/AvailabilityStrip";
import { AvailabilityPill, CategoryChip, TrustedBadge } from "@/components/ui/Pills";
import { ToolArt } from "@/components/ui/ToolArt";
import { buttonClass } from "@/components/ui/Button";

export type BrowseTool = {
  _id: string;
  ref: string;
  name: string;
  category: Category;
  condition: Condition;
  isMine: boolean;
  owner: { firstName: string; isTrustedLender: boolean };
  availability: { state: "available" } | { state: "on_loan"; until: string; overdue: boolean };
  strip: boolean[];
};

export function ToolCard({ tool }: { tool: BrowseTool }) {
  const available = tool.availability.state === "available";
  return (
    <article className="group relative flex flex-col rounded-panel border-2 border-line bg-card p-4 transition-transform hover:-translate-y-0.5">
      <div className="flex items-start gap-4">
        <ToolArt name={tool.name} category={tool.category} framed className="size-24 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <CategoryChip category={tool.category} />
            <span className="font-mono text-[11px] text-ink-3">{tool.ref}</span>
          </div>
          <h3 className="mt-1.5 font-display text-[19px] font-bold leading-tight">
            {/* The whole card is clickable via this link's ::after; buttons stay separately focusable. */}
            <Link href={`/tools/${tool._id}`} className="after:absolute after:inset-0 after:rounded-panel">
              {tool.name}
            </Link>
          </h3>
          <p className="mt-1 text-[14px] text-ink-2">
            {CONDITION_LABEL[tool.condition]} condition · {tool.isMine ? "Yours" : `Lent by ${tool.owner.firstName}`}
          </p>
          {tool.owner.isTrustedLender && !tool.isMine ? <div className="mt-1.5"><TrustedBadge /></div> : null}
        </div>
      </div>
      <div className="mt-4">
        <p className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-3">Next 14 days</p>
        <AvailabilityStrip strip={tool.strip} compact />
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        {available ? (
          <AvailabilityPill available />
        ) : (
          <AvailabilityPill available={false} until={tool.availability.state === "on_loan" ? shortDate(tool.availability.until) : undefined} overdue={tool.availability.state === "on_loan" && tool.availability.overdue} />
        )}
        <span aria-hidden className={buttonClass(tool.isMine ? "secondary" : available ? "primary" : "secondary", "sm", "pointer-events-none")}>
          {tool.isMine ? "Manage" : available ? "Request to borrow" : "See dates"}
        </span>
      </div>
    </article>
  );
}
