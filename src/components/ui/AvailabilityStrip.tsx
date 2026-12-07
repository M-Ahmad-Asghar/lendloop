import { addDaysIso, dayDate, todayIso } from "@/lib/dates";
import { cn } from "@/lib/cn";

/** 14 squares from today. Booked = hatched. A text summary is provided for screen readers. */
export function AvailabilityStrip({ strip, from = todayIso(), compact }: { strip: boolean[]; from?: string; compact?: boolean }) {
  const booked = strip.filter(Boolean).length;
  const firstFree = strip.findIndex((b) => !b);
  const summary =
    booked === 0
      ? "Free every day for the next two weeks"
      : booked === strip.length
        ? "Booked every day for the next two weeks"
        : `${booked} of the next ${strip.length} days booked${firstFree >= 0 ? `; next free ${dayDate(addDaysIso(from, firstFree))}` : ""}`;
  return (
    <div>
      <p className="sr-only">{summary}</p>
      <div aria-hidden className="flex gap-[3px]">
        {strip.map((b, i) => (
          <span
            key={i}
            className={cn(
              "flex-1 rounded-[3px] border-[1.5px] border-line",
              compact ? "h-3.5" : "h-4",
              b ? "hatch bg-card" : i === 0 ? "bg-accent" : "bg-card",
            )}
          />
        ))}
      </div>
      {!compact ? (
        <div aria-hidden className="mt-1.5 flex items-center gap-3 font-mono text-[11px] text-ink-3">
          <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-[2px] border border-line bg-accent" />Today</span>
          <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-[2px] border border-line bg-card" />Free</span>
          <span className="inline-flex items-center gap-1"><span className="hatch size-2.5 rounded-[2px] border border-line" />Booked</span>
        </div>
      ) : null}
    </div>
  );
}
