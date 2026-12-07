"use client";
import { useId, type ComponentProps, type ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/cn";
import { ChipCheck, chipClass } from "./Chip";

const control =
  "w-full rounded-control border-2 bg-card px-3 text-[15px] text-ink placeholder:text-ink-3 transition-colors";

/** Persistent label + hint + error wired with aria-describedby (rule 20). */
export function Field({
  label,
  hint,
  error,
  counter,
  children,
  optional,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  counter?: string;
  optional?: boolean;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean; className: string }) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-display text-[15px] font-semibold">
          {label}
          {optional ? <span className="ml-1.5 font-sans text-[13px] font-normal text-ink-3">(optional)</span> : null}
        </label>
        {counter ? <span className="font-mono text-[12px] text-ink-3" aria-live="polite">{counter}</span> : null}
      </div>
      {hint ? <p id={hintId} className="text-[13.5px] text-ink-2">{hint}</p> : null}
      {children({
        id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
        className: cn(control, error ? "border-danger" : "border-line"),
      })}
      {error ? (
        <p id={errorId} className="flex items-center gap-1.5 text-[13.5px] font-medium text-danger">
          <AlertCircle aria-hidden className="size-4 shrink-0" /> {error}
        </p>
      ) : null}
    </div>
  );
}

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className={cn(props.className, "h-11")} />;
}

export function TextArea(props: ComponentProps<"textarea">) {
  return <textarea rows={3} {...props} className={cn(props.className, "min-h-24 py-2.5 leading-relaxed")} />;
}

/** Radio group rendered as chips/segments. Native radios = free keyboard + SR support. */
export function ChoiceGroup<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  variant = "chips",
  renderStyle,
  error,
}: {
  legend: string;
  name: string;
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (v: T) => void;
  variant?: "chips" | "segments";
  renderStyle?: (v: T) => React.CSSProperties | undefined;
  /** Shown under the group and linked to it, so screen readers hear it with the options. */
  error?: string;
}) {
  const errorId = `${name}-error`;
  return (
    <fieldset className="flex flex-col gap-2" aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined}>
      <legend className="mb-1.5 font-display text-[15px] font-semibold">{legend}</legend>
      <div
        className={cn(
          variant === "segments"
            ? "inline-flex w-full max-w-md rounded-control border-2 border-line bg-card p-1"
            : "flex flex-wrap gap-2",
        )}
      >
        {options.map((o) => {
          const checked = value === o.value;
          return (
            <label
              key={o.value}
              className={cn(
                "relative cursor-pointer text-[14px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
                variant === "segments"
                  ? cn("flex h-9 flex-1 items-center justify-center rounded-[6px]", checked ? "bg-ink text-paper" : "hover:bg-sunk")
                  : chipClass(checked, "h-9"),
              )}
              style={variant === "chips" ? renderStyle?.(o.value) : undefined}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={checked}
                onChange={() => onChange(o.value)}
                aria-describedby={error ? errorId : undefined}
                className="sr-only"
              />
              {variant === "chips" ? <ChipCheck active={checked} /> : null}
              {o.label}
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className="flex items-center gap-1.5 text-[13.5px] font-medium text-danger">
          <AlertCircle aria-hidden className="size-4 shrink-0" /> {error}
        </p>
      ) : null}
    </fieldset>
  );
}
