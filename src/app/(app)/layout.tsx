import { Suspense } from "react";
import { AppShell } from "@/components/app/AppShell";
import { LogoMark } from "@/components/app/Logo";

/** The shell reads the URL (active nav) at runtime, so it streams in behind a static fallback. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-dvh place-items-center">
          <LogoMark className="h-8 w-14 animate-pulse" />
        </div>
      }
    >
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
