"use client";
import { useDeferredValue, useState } from "react";
import { Search, X } from "lucide-react";
import { api } from "@convex/_generated/api";
import { CATEGORIES, CATEGORY_LABEL, type Category } from "@/lib/catalog";
import { PageHeader } from "@/components/app/PageHeader";
import { ToolCard } from "@/components/app/ToolCard";
import { EmptyState, LoadingRegion, Skeleton, StaleRegion } from "@/components/ui/Feedback";
import { ButtonLink, Button } from "@/components/ui/Button";
import { ToolArt } from "@/components/ui/ToolArt";
import { useToday } from "@/lib/useToday";
import { useStableQuery } from "@/lib/useStableQuery";
import { ChipCheck, chipClass } from "@/components/ui/Chip";

export function BrowseView() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category | undefined>();
  const [availableOnly, setAvailableOnly] = useState(false);
  const deferredSearch = useDeferredValue(search);
  const today = useToday();
  const { data: tools, isStale } = useStableQuery(api.tools.browse, {
    today,
    search: deferredSearch.trim() || undefined,
    category,
    availableOnly: availableOnly || undefined,
  });
  const filtered = !!(search || category || availableOnly);

  return (
    <>
      <PageHeader
        tape="Browse tools"
        title="Borrow from neighbours"
        intro="Everything here belongs to someone nearby. Pick dates, send a request, and they'll say yes or not this time."
      />

      <div className="mb-6 flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <label htmlFor="tool-search" className="sr-only">Search tools by name</label>
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ink-3" />
            <input
              id="tool-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search drills, ladders, tents…"
              maxLength={60}
              className="h-12 w-full rounded-control border-2 border-line bg-card pl-11 pr-4 text-[15px] placeholder:text-ink-3"
            />
          </div>
          <label className="inline-flex h-12 cursor-pointer items-center gap-3 rounded-control border-2 border-line bg-card px-4 text-[15px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus">
            <input type="checkbox" role="switch" checked={availableOnly} onChange={(e) => setAvailableOnly(e.target.checked)} className="peer sr-only" />
            <span aria-hidden className="relative h-6 w-10 rounded-full border-2 border-line bg-sunk transition-colors peer-checked:bg-accent after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-ink after:transition-transform peer-checked:after:translate-x-4" />
            Available now
          </label>
        </div>
        <div role="group" aria-label="Filter by category" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          <CategoryFilter active={!category} onClick={() => setCategory(undefined)} label="All tools" />
          {CATEGORIES.map((c) => (
            <CategoryFilter key={c} active={category === c} onClick={() => setCategory(category === c ? undefined : c)} label={CATEGORY_LABEL[c]} tint={`var(--cat-${c})`} />
          ))}
        </div>
      </div>

      <StaleRegion isStale={isStale}>
      {tools === undefined ? (
        <LoadingRegion label="Loading tools">
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-[248px] rounded-panel" />
            ))}
          </div>
        </LoadingRegion>
      ) : tools.length === 0 ? (
        filtered ? (
          <EmptyState
            art={<ToolArt name="toolbox" category="other" className="size-20" />}
            title="Nothing matches that yet"
            body="Try another word or category, or turn off “Available now”."
            action={<Button variant="secondary" onClick={() => { setSearch(""); setCategory(undefined); setAvailableOnly(false); }} icon={<X aria-hidden className="size-4" />}>Clear filters</Button>}
          />
        ) : (
          <EmptyState
            art={<ToolArt name="toolbox" category="other" className="size-20" />}
            title="The shed is empty"
            body="No one has listed a tool yet. Be the first: it takes a minute."
            action={<ButtonLink href="/listings/new">List a tool</ButtonLink>}
          />
        )
      ) : (
        <>
          <p className="mb-3 font-mono text-[12px] uppercase tracking-wider text-ink-3" aria-live="polite">
            {tools.length} {tools.length === 1 ? "tool" : "tools"}
          </p>
          <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {tools.map((t) => (
              <li key={t._id} className="flex"><div className="flex w-full flex-col [&>article]:flex-1"><ToolCard tool={t} /></div></li>
            ))}
          </ul>
        </>
      )}
      </StaleRegion>
    </>
  );
}

function CategoryFilter({ active, onClick, label, tint }: { active: boolean; onClick: () => void; label: string; tint?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={chipClass(active)}
      style={{ background: active && !tint ? "var(--accent)" : tint ?? "var(--card)" }}
    >
      <ChipCheck active={active} />
      {label}
    </button>
  );
}
