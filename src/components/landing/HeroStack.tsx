import type { CSSProperties } from "react";
import { ToolArt } from "@/components/ui/ToolArt";
import type { Category } from "@/lib/catalog";

type Card = { name: string; category: Category; pos: string; rot: string };

const CARDS: Card[] = [
  { name: "Cordless drill", category: "power_tools", pos: "left-0 top-6", rot: "-6deg" },
  { name: "A-frame ladder", category: "hand_tools", pos: "left-[28%] top-0", rot: "2deg" },
  { name: "Dome tent", category: "camping", pos: "left-[54%] top-10", rot: "7deg" },
];

/**
 * Decorative card stack on the landing page. Cards are dealt in on load, then
 * take turns rising to the front (a 9 s loop, one card every 3 s) with a
 * "Free to borrow" stamp. Pure CSS (globals.css, "Hero stack"); reduced motion
 * shows the still stack.
 */
export function HeroStack() {
  return (
    <div aria-hidden className="relative mx-auto h-[300px] w-full max-w-[460px] sm:h-[360px]">
      {CARDS.map((c, i) => (
        <div
          key={c.name}
          className={`hero-card absolute w-[46%] ${c.pos}`}
          style={{ "--r": c.rot, "--i": i, "--z": i + 1 } as CSSProperties}
        >
          <div className="hero-card-deal">
            <div className="relative rounded-panel border-2 border-line bg-card p-3 shadow-press">
              <p className="mb-2 font-display text-[15px] font-bold uppercase leading-tight">{c.name}</p>
              <ToolArt name={c.name} category={c.category} framed className="aspect-square w-full p-4" />
              <span className="hero-stamp absolute bottom-6 right-5 rounded-control border-2 border-line bg-accent px-2 py-1 font-mono text-[11px] font-bold uppercase tracking-wider">
                Free to borrow
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
