import type { ReactNode } from "react";
import { Tape } from "@/components/ui/Tape";

export function PageHeader({ tape, title, intro, actions }: { tape: string; title: string; intro?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-3">
        <Tape>{tape}</Tape>
        <h1 id="page-title" tabIndex={-1} className="scroll-mt-24 outline-none font-display text-[32px] font-bold leading-[1.05] tracking-tight md:text-[42px]">{title}</h1>
        {intro ? <p className="max-w-xl text-[16px] text-ink-2">{intro}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-3">{actions}</div> : null}
    </header>
  );
}
