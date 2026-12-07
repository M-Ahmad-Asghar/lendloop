import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Chips keep the SAME width whether selected or not, so picking one never
 * shoves its neighbours sideways. Selected = 12px check + 6px gap on the left;
 * unselected = that 18px split evenly into the padding (pl 12 + 18 = 2 × 23 − 16).
 * Weight never changes (bold text is wider). Border is always 2px, just
 * transparent when off.
 */
export function chipClass(active: boolean, className?: string) {
  return cn(
    "inline-flex h-10 shrink-0 items-center rounded-full border-2 text-[14px] font-semibold transition-[background-color,border-color] duration-100",
    active ? "gap-1.5 border-line pl-3 pr-4" : "border-transparent px-[23px] hover:border-line-soft",
    className,
  );
}

export function ChipCheck({ active }: { active: boolean }) {
  return active ? <Check aria-hidden className="size-3 shrink-0" strokeWidth={3.5} /> : null;
}
