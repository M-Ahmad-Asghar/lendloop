"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { CATEGORIES, CATEGORY_LABEL, type Category } from "@/lib/catalog";
import { EmptyState, LoadingRegion, Skeleton, StaleRegion } from "@/components/ui/Feedback";
import { AvailabilityPill, CategoryChip } from "@/components/ui/Pills";
import { ToolArt } from "@/components/ui/ToolArt";
import { useToday } from "@/lib/useToday";
import { useStableQuery } from "@/lib/useStableQuery";
import { ChipCheck, chipClass } from "@/components/ui/Chip";

/** Uses tools.publicList: name, category, available-now only. No owners, no dates. */
export function PublicCatalogue() {
  const [category, setCategory] = useState<Category | undefined>();
  const today = useToday();
  const { data: tools, isStale } = useStableQuery(api.tools.publicList, { category, today });
  return (
    <>
      <div role="group" aria-label="Filter by category" className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
        {[undefined, ...CATEGORIES].map((c) => (
          <button
            key={c ?? "all"}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
            className={chipClass(category === c)}
            style={{ background: c ? `var(--cat-${c})` : category === undefined ? "var(--accent)" : "var(--card)" }}
          >
            <ChipCheck active={category === c} />
            {c ? CATEGORY_LABEL[c] : "All"}
          </button>
        ))}
      </div>
      <StaleRegion isStale={isStale}>
      {tools === undefined ? (
        <LoadingRegion label="Loading the catalogue">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-28 rounded-panel" />)}</div>
        </LoadingRegion>
      ) : tools.length === 0 ? (
        <EmptyState title={category ? "Nothing in this category yet" : "No tools listed yet"} body="Be the first to list one." />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tools.map((t) => (
            <li key={t.id} className="flex gap-3 rounded-panel border-2 border-line bg-card p-3">
              <ToolArt name={t.name} category={t.category} framed className="size-20 shrink-0" />
              <div className="flex min-w-0 flex-col items-start gap-1.5">
                <p className="font-display text-[16px] font-bold leading-tight">{t.name}</p>
                <CategoryChip category={t.category} />
                <AvailabilityPill available={t.isAvailableNow} />
              </div>
            </li>
          ))}
        </ul>
      )}
      </StaleRegion>
      <p className="mt-6 text-[15px]">
        <Link href="/sign-in" className="font-semibold underline underline-offset-4">Sign in to request a tool</Link>
      </p>
    </>
  );
}
