"use client";
import { ClerkFailed, ClerkLoaded, ClerkLoading } from "@clerk/nextjs";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/Feedback";
import { buttonClass } from "@/components/ui/Button";

/**
 * Clerk's form renders nothing until clerk-js has loaded, so without this the
 * first thing a new neighbour sees is an empty half-page. Loading shows a
 * form-shaped placeholder; if Clerk can't load at all (offline, blocked
 * script), say so and offer a retry instead of leaving a blank screen.
 */
export function AuthCard({ label, fields, children }: { label: string; fields: 1 | 2; children: ReactNode }) {
  return (
    <>
      <ClerkLoading>
        <AuthCardSkeleton label={label} fields={fields} />
      </ClerkLoading>
      <ClerkLoaded>{children}</ClerkLoaded>
      <ClerkFailed>
        <div role="alert" className="flex w-[400px] max-w-full flex-col gap-4 rounded-panel border-2 border-line bg-card p-8 text-center">
          <h2 className="font-display text-xl font-bold">The sign-in form didn&apos;t load</h2>
          <p className="text-[15px] text-ink-2">
            This is usually a dropped connection or a browser extension blocking it. Check your connection and try again.
          </p>
          <button type="button" onClick={() => window.location.reload()} className={buttonClass("primary", "md", "self-center")}>
            Try again
          </button>
        </div>
      </ClerkFailed>
    </>
  );
}

/**
 * Mirrors Clerk's card box for box (measured: 400px wide, logo, title, subtitle,
 * two social buttons, divider, N fields, primary button, footer), so the real
 * form replaces it without the page jumping.
 */
export function AuthCardSkeleton({ label, fields }: { label: string; fields: 1 | 2 }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex w-[400px] max-w-full flex-col overflow-hidden rounded-panel border-2 border-line bg-card"
    >
      <span className="sr-only">{label}</span>
      <div className="flex flex-col px-10 pt-8 pb-8">
        <Skeleton className="mx-auto h-[29px] w-12 rounded-full" />
        <Skeleton className="mx-auto mt-4 h-[31px] w-52 rounded-chip" />
        <Skeleton className="mx-auto mt-1 h-[18px] w-64 rounded-chip" />
        <div className="mt-8 grid grid-cols-2 gap-2">
          <Skeleton className="h-11 rounded-control" />
          <Skeleton className="h-11 rounded-control" />
        </div>
        <div className="mt-6 flex h-[18px] items-center gap-4">
          <span className="h-px flex-1 bg-line-soft" />
          <Skeleton className="h-3 w-4 rounded-chip" />
          <span className="h-px flex-1 bg-line-soft" />
        </div>
        {Array.from({ length: fields }, (_, i) => (
          <div key={i} className="mt-6 flex flex-col gap-2">
            <Skeleton className="h-[18px] w-24 rounded-chip" />
            <Skeleton className="h-9 rounded-control" />
          </div>
        ))}
        <Skeleton className="mt-8 h-11 rounded-control" />
      </div>
      <div className="flex h-[126px] flex-col items-center justify-center gap-6 border-t border-line-soft bg-sunk">
        <Skeleton className="h-4 w-56 rounded-chip" />
        <Skeleton className="h-4 w-28 rounded-chip" />
      </div>
    </div>
  );
}
