"use client";
import { Button as AriaButton, CalendarCell, CalendarGrid, CalendarGridBody, CalendarGridHeader, CalendarHeaderCell, Heading, RangeCalendar, type DateValue } from "react-aria-components";
import { parseDate, type CalendarDate } from "@internationalized/date";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { LIMITS } from "@/lib/catalog";
import { addDaysIso, rangeLabel, shortDate } from "@/lib/dates";

export type IsoRange = { start: string; end: string } | null;

/**
 * Click start, click end, or use the keyboard (arrows, Enter) — no dragging required.
 * Booked days are unavailable AND listed as text beside the calendar.
 */
export function DateRangeField({
  value,
  onChange,
  booked,
  today,
  maxAdvanceDays = LIMITS.maxAdvanceDays,
  errorId,
  invalid,
}: {
  value: IsoRange;
  onChange: (r: IsoRange) => void;
  /** Ranges the tool is occupied. `overdue` = not back yet: blocks until returned. */
  booked: { startDate: string; endDate: string; overdue?: boolean; dueDate?: string }[];
  today: string;
  maxAdvanceDays?: number;
  errorId?: string;
  invalid?: boolean;
}) {
  const isBooked = (d: DateValue) => {
    const iso = d.toString();
    return booked.some((b) => b.startDate <= iso && iso <= b.endDate);
  };
  const calValue = value ? { start: parseDate(value.start), end: parseDate(value.end) } : null;

  return (
    <div className="grid gap-4">
      <RangeCalendar
        aria-label="Borrowing dates"
        aria-describedby={errorId}
        value={calValue}
        onChange={(r: { start: CalendarDate; end: CalendarDate } | null) => onChange(r ? { start: r.start.toString(), end: r.end.toString() } : null)}
        minValue={parseDate(today)}
        maxValue={parseDate(addDaysIso(today, maxAdvanceDays))}
        isDateUnavailable={isBooked}
        isInvalid={invalid}
        firstDayOfWeek="mon"
        className="w-full"
      >
        <header className="mb-3 flex items-center justify-between">
          <AriaButton slot="previous" className="grid size-10 place-items-center rounded-control border-2 border-line bg-card hover:bg-sunk disabled:opacity-30">
            <ChevronLeft aria-hidden className="size-5" />
          </AriaButton>
          <Heading className="font-display text-[17px] font-bold" />
          <AriaButton slot="next" className="grid size-10 place-items-center rounded-control border-2 border-line bg-card hover:bg-sunk disabled:opacity-30">
            <ChevronRight aria-hidden className="size-5" />
          </AriaButton>
        </header>
        <CalendarGrid className="w-full border-separate border-spacing-y-1" weekdayStyle="short">
          <CalendarGridHeader>
            {(day) => <CalendarHeaderCell className="pb-1 font-mono text-[11px] font-bold uppercase text-ink-3">{day.slice(0, 2)}</CalendarHeaderCell>}
          </CalendarGridHeader>
          <CalendarGridBody>
            {(date) => (
              <CalendarCell
                date={date}
                className={({ isSelected, isSelectionStart, isSelectionEnd, isUnavailable, isDisabled, isOutsideMonth, isToday }) =>
                  cn(
                    "relative mx-auto grid h-10 w-full place-items-center font-mono text-[14px] outline-none",
                    isOutsideMonth && "invisible",
                    isSelected && "bg-accent",
                    isSelectionStart && "rounded-l-control",
                    isSelectionEnd && "rounded-r-control",
                    (isSelectionStart || isSelectionEnd) && "font-bold ring-2 ring-inset ring-ink",
                    isUnavailable && "hatch-soft cursor-not-allowed font-semibold text-ink-2",
                    isDisabled && !isUnavailable && "cursor-not-allowed text-ink-3 opacity-50",
                    !isSelected && !isUnavailable && !isDisabled && "cursor-pointer rounded-control hover:bg-sunk",
                    isToday && !isSelected && "underline decoration-2 underline-offset-4",
                    "data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-focus data-[focus-visible]:z-10",
                  )
                }
              />
            )}
          </CalendarGridBody>
        </CalendarGrid>
      </RangeCalendar>
      <p className="text-[13.5px] text-ink-2">
        <span className="font-semibold text-ink">Already booked: </span>
        {booked.length
          ? booked
              .map((b) =>
                b.overdue
                  ? `still out, was due ${shortDate(b.dueDate ?? b.endDate)} (no new dates until it's back)`
                  : rangeLabel(b.startDate, b.endDate),
              )
              .join(", ")
          : "nothing yet, every day is free."}
      </p>
    </div>
  );
}
