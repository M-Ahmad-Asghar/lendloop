import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Logo } from "@/components/app/Logo";
import { Tape } from "@/components/ui/Tape";
import { AuthNav, HeroCta } from "@/components/landing/AuthNav";
import { PublicCatalogue } from "@/components/landing/PublicCatalogue";
import { HeroStack } from "@/components/landing/HeroStack";

/** Public page: static shell (fast LCP) + a live public catalogue that exposes only safe fields. */
export default function HomePage() {
  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-accent focus:px-4 focus:py-2 focus:font-semibold">
        Skip to content
      </a>
      <header className="mx-auto flex h-20 max-w-[1200px] items-center justify-between px-4 md:px-10">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-2 sm:gap-6">
          <Link href="#catalogue" className="hidden text-[15px] font-medium hover:underline sm:inline">Browse tools</Link>
          <Link href="#how" className="hidden text-[15px] font-medium hover:underline sm:inline">How it works</Link>
          <AuthNav />
        </nav>
      </header>

      <main id="main">
        <section className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 pb-16 pt-8 md:grid-cols-[1.15fr_1fr] md:px-10 md:pt-14">
          <div className="flex flex-col items-start gap-5">
            <Tape>Neighbourhood tool library</Tape>
            <h1 className="font-display text-[44px] font-bold leading-[0.98] tracking-tight sm:text-[60px] lg:text-[72px]">
              Borrow what you need. Lend what sits in your shed.
            </h1>
            <div aria-hidden className="h-1 w-24 bg-ink" />
            <p className="max-w-lg text-[18px] text-ink-2">
              LendLoop is a shared shelf for your street: drills, ladders, tents and mixers that people already own,
              lent for a few days at a time. No money changes hands.
            </p>
            <HeroCta />
          </div>
          <HeroStack />
        </section>

        <section id="catalogue" aria-labelledby="catalogue-h" className="border-y-2 border-line bg-sunk">
          <div className="mx-auto max-w-[1200px] px-4 py-14 md:px-10">
            <div className="mb-6 flex flex-col gap-2">
              <p className="font-mono text-[13px] font-bold uppercase tracking-widest text-ink-2">01 · On the shelf</p>
              <h2 id="catalogue-h" className="font-display text-[32px] font-bold tracking-tight md:text-[40px]">In the shed right now</h2>
              <p className="text-[15px] text-ink-2">The real catalogue, live. Sign in to see dates and send a request.</p>
            </div>
            <PublicCatalogue />
          </div>
        </section>

        <section id="how" aria-labelledby="how-h" className="mx-auto max-w-[1200px] px-4 py-16 md:px-10">
          <p className="font-mono text-[13px] font-bold uppercase tracking-widest text-ink-2">02 · How it works</p>
          <h2 id="how-h" className="mb-8 mt-2 font-display text-[32px] font-bold tracking-tight md:text-[40px]">Three steps, no fuss</h2>
          <ol className="grid gap-5 md:grid-cols-3">
            {[
              { n: "01", t: "Find a tool", b: "Search the shelf or filter by category. Every tool shows which days are free." },
              { n: "02", t: "Pick your dates", b: "Up to two weeks. The owner gets a notification and says yes or not this time." },
              { n: "03", t: "Borrow and bring back", b: "Collect it, use it, return it. We send a friendly nudge if it's late." },
            ].map((s) => (
              <li key={s.n} className="rounded-panel border-2 border-line bg-card p-6">
                <Tape as="span">{s.n}</Tape>
                <h3 className="mt-4 font-display text-[22px] font-bold">{s.t}</h3>
                <p className="mt-2 text-[15px] text-ink-2">{s.b}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t-2 border-line">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-4 py-8 text-[14px] text-ink-2 sm:flex-row sm:items-center sm:justify-between md:px-10">
          <p>LendLoop · a demo neighbourhood tool library</p>
          <Link href="/browse" className="inline-flex items-center gap-1 font-semibold text-ink hover:underline">
            Open the app <ArrowUpRight aria-hidden className="size-4" />
          </Link>
        </div>
      </footer>
    </div>
  );
}
