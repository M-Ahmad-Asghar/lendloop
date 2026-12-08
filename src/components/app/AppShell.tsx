"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import { ArrowLeftRight, Hammer, Inbox, LayoutGrid, PackageOpen, ShieldCheck, type LucideIcon } from "lucide-react";
import { api } from "@convex/_generated/api";
import { cn } from "@/lib/cn";
import { Logo } from "./Logo";
import { UserGate, useMe } from "./UserGate";
import { useToday } from "@/lib/useToday";
import { useStableQuery } from "@/lib/useStableQuery";

type NavItem = { href: string; label: string; short: string; Icon: LucideIcon; badge?: "needsAnswer" };
const NAV: NavItem[] = [
  { href: "/browse", label: "Browse", short: "Browse", Icon: LayoutGrid },
  { href: "/requests", label: "Incoming requests", short: "Requests", Icon: Inbox, badge: "needsAnswer" },
  { href: "/my-requests", label: "My requests", short: "Borrowing", Icon: PackageOpen },
  { href: "/loans", label: "Active loans", short: "Loans", Icon: ArrowLeftRight },
  { href: "/listings", label: "My listings", short: "My tools", Icon: Hammer },
];

function useActive() {
  const pathname = usePathname();
  return (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`) || (href === "/browse" && pathname.startsWith("/tools/"));
}

function Badge({ count, label }: { count: number; label: string }) {
  if (!count) return null;
  return (
    <span className="absolute right-3 top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1.5 font-mono text-[11px] font-bold text-paper lg:static lg:ml-auto">
      {count}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

function Sidebar() {
  const isActive = useActive();
  const me = useMe();
  const today = useToday();
  const counts = useStableQuery(api.loans.badgeCounts, { today }).data;
  return (
    <aside className="sticky top-0 hidden h-dvh w-[96px] shrink-0 flex-col border-r-2 border-line bg-sunk md:flex lg:w-64">
      <div className="flex justify-center px-3 pb-6 pt-6 lg:justify-start lg:px-5">
        <Logo href="/browse" wordmarkClassName="hidden lg:inline" />
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-1 px-2 lg:px-3">
        {NAV.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-16 flex-col items-center justify-center gap-1 rounded-control px-1 text-[11.5px] font-medium lg:h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-[15px]",
                active ? "border-2 border-line bg-accent font-semibold shadow-press-sm" : "border-2 border-transparent hover:bg-card",
              )}
            >
              <item.Icon aria-hidden className="size-5 lg:size-[18px]" strokeWidth={2.25} />
              <span className="lg:hidden">{item.short}</span>
              <span className="hidden lg:inline">{item.label}</span>
              {item.badge && counts ? <Badge count={counts.needsAnswer} label="waiting for your answer" /> : null}
            </Link>
          );
        })}
        {me?.role === "admin" ? (
          <>
            <div className="mx-3 my-3 border-t-2 border-dashed border-line-soft" />
            <Link
              href="/admin"
              aria-current={isActive("/admin") ? "page" : undefined}
              className={cn(
                "relative flex h-16 flex-col items-center justify-center gap-1 rounded-control px-1 text-[11.5px] font-medium lg:h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-[15px]",
                isActive("/admin") ? "border-2 border-line bg-accent font-semibold shadow-press-sm" : "border-2 border-transparent hover:bg-card",
              )}
            >
              <ShieldCheck aria-hidden className="size-5 lg:size-[18px]" strokeWidth={2.25} /> Admin
            </Link>
          </>
        ) : null}
      </nav>
      <div className="flex items-center justify-center gap-3 border-t-2 border-line px-3 py-4 lg:justify-start lg:px-5">
        <UserButton />
        <div className="hidden min-w-0 lg:block">
          <p className="truncate text-[14px] font-semibold">{me?.firstName ?? " "}</p>
          <p className="font-mono text-[11px] uppercase tracking-wide text-ink-3">{me?.role === "admin" ? "Admin" : "Neighbour"}</p>
        </div>
      </div>
    </aside>
  );
}

function MobileBars() {
  const isActive = useActive();
  const me = useMe();
  const today = useToday();
  const counts = useStableQuery(api.loans.badgeCounts, { today }).data;
  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b-2 border-line bg-paper px-4 md:hidden">
        <Logo href="/browse" />
        <div className="flex items-center gap-3">
          {me?.role === "admin" ? (
            <Link href="/admin" className="font-mono text-[12px] font-bold uppercase underline underline-offset-4">Admin</Link>
          ) : null}
          <UserButton />
        </div>
      </header>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t-2 border-line bg-paper pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {NAV.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className="flex h-16 flex-col items-center justify-center gap-1 text-[11.5px] font-medium"
            >
              <span className={cn("relative grid h-8 w-12 place-items-center rounded-full", active && "border-2 border-line bg-accent")}>
                <item.Icon aria-hidden className="size-5" strokeWidth={2.25} />
                {item.badge && counts?.needsAnswer ? (
                  <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-ink font-mono text-[10px] font-bold text-paper">
                    {counts.needsAnswer}
                    <span className="sr-only"> need an answer</span>
                  </span>
                ) : null}
              </span>
              {item.short}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-accent focus:px-4 focus:py-2 focus:font-semibold">
        Skip to content
      </a>
      <UserGate>
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileBars />
          <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-28 pt-6 outline-none md:px-10 md:pb-16 md:pt-10">
            {children}
          </main>
        </div>
      </UserGate>
    </div>
  );
}
