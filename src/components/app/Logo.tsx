import Link from "next/link";
import { cn } from "@/lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 24" aria-hidden className={cn("h-6 w-10", className)}>
      <circle cx="13" cy="12" r="8.5" fill="var(--accent)" stroke="var(--ink)" strokeWidth="2.5" />
      <circle cx="27" cy="12" r="8.5" fill="none" stroke="var(--ink)" strokeWidth="2.5" />
    </svg>
  );
}

export function Logo({ href = "/", className, wordmarkClassName }: { href?: string; className?: string; wordmarkClassName?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 rounded-control", className)} aria-label="LendLoop home">
      <LogoMark />
      <span className={cn("font-display text-[22px] font-bold tracking-tight", wordmarkClassName)}>LendLoop</span>
    </Link>
  );
}
