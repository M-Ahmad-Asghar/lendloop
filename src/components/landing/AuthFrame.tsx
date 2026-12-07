import { Suspense } from "react";
import { Logo } from "@/components/app/Logo";
import { AuthCard, AuthCardSkeleton } from "./AuthCard";
import { Tape } from "@/components/ui/Tape";
import { ToolArt } from "@/components/ui/ToolArt";

export function AuthFrame({
  title,
  body,
  loadingLabel,
  fields,
  children,
}: {
  title: string;
  body: string;
  loadingLabel: string;
  /** Inputs on Clerk's first screen: sign-in 1 (email), sign-up 2 (email + password). */
  fields: 1 | 2;
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-dvh md:grid-cols-[1fr_1.1fr]">
      <div className="hidden flex-col justify-between border-r-2 border-line bg-sunk p-10 md:flex">
        <Logo />
        <div className="flex flex-col gap-4">
          <Tape>LendLoop</Tape>
          <h1 className="font-display text-[44px] font-bold leading-none tracking-tight">{title}</h1>
          <p className="max-w-sm text-[17px] text-ink-2">{body}</p>
        </div>
        <div aria-hidden className="flex gap-3">
          {(["drill", "ladder", "tent", "mixer"] as const).map((n, i) => (
            <ToolArt key={n} name={n} category={(["power_tools", "hand_tools", "camping", "kitchen"] as const)[i]} framed className="size-20 border-2 border-line" />
          ))}
        </div>
      </div>
      <main id="main" className="flex flex-col items-center justify-center gap-6 p-6">
        <div className="md:hidden"><Logo /></div>
        <Suspense fallback={<AuthCardSkeleton label={loadingLabel} fields={fields} />}>
          <AuthCard label={loadingLabel} fields={fields}>{children}</AuthCard>
        </Suspense>
      </main>
    </div>
  );
}
