"use client";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "lg" | "sm";

const base =
  "inline-flex items-center justify-center gap-2 font-display font-semibold whitespace-nowrap select-none transition-[transform,box-shadow,background-color] duration-100 disabled:cursor-not-allowed";
const variants: Record<Variant, string> = {
  // The offset "press" shadow is reserved for primary actions only.
  primary:
    "bg-accent text-ink border-2 border-line rounded-control shadow-press not-disabled:hover:-translate-x-px not-disabled:hover:-translate-y-px not-disabled:hover:shadow-[4px_4px_0_0_var(--ink)] not-disabled:active:translate-x-[3px] not-disabled:active:translate-y-[3px] not-disabled:active:shadow-none disabled:bg-sunk disabled:text-ink-3 disabled:border-line-soft disabled:shadow-none",
  secondary:
    "bg-card text-ink border-2 border-line rounded-control not-disabled:hover:bg-sunk disabled:text-ink-3 disabled:border-line-soft",
  ghost: "text-ink rounded-control not-disabled:hover:bg-sunk underline-offset-4 disabled:text-ink-3",
  danger:
    "bg-card text-danger border-2 border-danger rounded-control not-disabled:hover:bg-danger-soft disabled:text-ink-3 disabled:border-line-soft",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-4 text-[15px]", // 44px: primary touch target
  lg: "h-12 px-6 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
  pending?: boolean;
  pendingLabel?: string;
  icon?: ReactNode;
};

/** Disables itself while pending and swaps in an explicit pending label (rule 12). */
export function Button({
  variant = "primary",
  size = "md",
  pending,
  pendingLabel,
  icon,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      disabled={disabled || pending}
      aria-disabled={disabled || pending || undefined}
      {...rest}
    >
      {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : icon}
      <span>{pending && pendingLabel ? pendingLabel : children}</span>
    </button>
  );
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  icon,
  children,
  ...rest
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size; icon?: ReactNode }) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {icon}
      <span>{children}</span>
    </Link>
  );
}
