import type { Category } from "@/lib/catalog";
import { cn } from "@/lib/cn";

/**
 * LendLoop's own illustration set (rule 6): one stroke weight (2.5), one angle,
 * flat fills from the shared illustration palette, thick ink outline.
 * Picked by tool name first, then by category, so every tool has a picture
 * without photo uploads.
 */
const S = { stroke: "var(--ink)", strokeWidth: 2.5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

const ART = {
  drill: (
    <g {...S}>
      <rect x="18" y="26" width="46" height="22" rx="6" fill="var(--ill-teal)" />
      <rect x="64" y="32" width="10" height="10" rx="2" fill="var(--ill-grey)" />
      <path d="M74 37h14" />
      <path d="M34 48h18l-4 22H38z" fill="var(--ill-teal)" />
      <rect x="30" y="68" width="26" height="12" rx="3" fill="var(--ill-orange)" />
      <path d="M26 33h12" />
      <circle cx="50" cy="37" r="3" fill="var(--ill-orange)" />
    </g>
  ),
  ladder: (
    <g {...S}>
      <path d="M30 86 46 10M66 86 50 10" />
      <path d="M46 10h4" />
      <path d="M33 74h29M36 60h23M39 46h17M42 32h12" />
      <path d="M30 86 46 10" stroke="var(--ink)" />
      <path d="M28 86h6M62 86h6" />
      <path d="M45 14 31 82" stroke="var(--ill-orange)" strokeWidth="1.5" />
    </g>
  ),
  tent: (
    <g {...S}>
      <path d="M10 78 48 18l38 60z" fill="var(--ill-green)" />
      <path d="M48 18 36 78h24z" fill="var(--ill-orange)" />
      <path d="M48 18v60" />
      <path d="M4 80h88" />
      <path d="M48 18l-4-8M48 18l4-8" />
    </g>
  ),
  saw: (
    <g {...S}>
      <rect x="14" y="70" width="68" height="10" rx="2" fill="var(--ill-grey)" />
      <path d="M40 70V58h16v12" fill="var(--ill-grey)" />
      <circle cx="48" cy="42" r="20" fill="var(--card)" />
      <circle cx="48" cy="42" r="5" fill="var(--ill-grey)" />
      <path d="M28 42a20 20 0 0 1 40 0" fill="var(--ill-red)" />
      <path d="M62 24l14-10 6 8-12 8" fill="var(--ill-red)" />
    </g>
  ),
  wheelbarrow: (
    <g {...S}>
      <path d="M14 38h52l-8 22H24z" fill="var(--ill-red)" />
      <path d="M66 38l16-10M58 60l20-8" />
      <circle cx="28" cy="70" r="10" fill="var(--ill-grey)" />
      <circle cx="28" cy="70" r="3" fill="var(--ink)" />
      <path d="M50 60l6 20M44 80h14" />
    </g>
  ),
  mixer: (
    <g {...S}>
      <path d="M20 84h56" />
      <path d="M26 84V58h14" />
      <path d="M22 30c0-10 8-16 22-16h18c10 0 16 6 16 14v6H22z" fill="var(--ill-red)" />
      <path d="M26 34v24" />
      <path d="M40 50h32l-4 26H44z" fill="var(--ill-grey)" />
      <path d="M56 34v12" />
    </g>
  ),
  washer: (
    <g {...S}>
      <rect x="16" y="40" width="34" height="34" rx="6" fill="var(--ill-teal)" />
      <circle cx="24" cy="80" r="6" fill="var(--ill-grey)" />
      <circle cx="44" cy="80" r="6" fill="var(--ill-grey)" />
      <path d="M22 40V24h22" />
      <path d="M50 56c12 0 14-8 22-8" />
      <path d="M72 48l12-22" />
      <rect x="66" y="40" width="12" height="8" rx="2" fill="var(--ill-yellow)" />
      <path d="M84 26l4-4" />
    </g>
  ),
  trimmer: (
    <g {...S}>
      <path d="M44 52 84 22" />
      <path d="M50 48l34-26" strokeDasharray="3 4" />
      <rect x="18" y="48" width="34" height="18" rx="7" fill="var(--ill-green)" transform="rotate(-36 35 57)" />
      <path d="M14 76c4-6 10-6 14-4" />
      <circle cx="22" cy="72" r="5" fill="var(--ill-orange)" />
    </g>
  ),
  spade: (
    <g {...S}>
      <path d="M48 10v44" />
      <path d="M40 10h16" />
      <path d="M36 54h24v14c0 10-6 16-12 18-6-2-12-8-12-18z" fill="var(--ill-grey)" />
      <path d="M44 10V4h8v6" fill="var(--ill-wood)" />
      <path d="M48 14v38" stroke="var(--ill-wood)" strokeWidth="4" />
    </g>
  ),
  wrench: (
    <g {...S}>
      <path d="M62 14a14 14 0 0 0-14 18L18 62a6 6 0 0 0 8 8l30-30a14 14 0 0 0 18-14l-8 8-8-2-2-8z" fill="var(--ill-grey)" />
      <path d="M58 58l20 20" />
      <rect x="60" y="56" width="10" height="28" rx="3" fill="var(--ill-orange)" transform="rotate(-45 65 70)" />
    </g>
  ),
  stove: (
    <g {...S}>
      <rect x="12" y="44" width="72" height="30" rx="4" fill="var(--ill-grey)" />
      <circle cx="32" cy="44" r="10" fill="var(--card)" />
      <circle cx="64" cy="44" r="10" fill="var(--card)" />
      <path d="M28 30c0-6 6-6 4-12M60 30c0-6 6-6 4-12" stroke="var(--ill-orange)" />
      <circle cx="30" cy="62" r="3" fill="var(--ill-red)" />
      <circle cx="66" cy="62" r="3" fill="var(--ill-red)" />
    </g>
  ),
  spray: (
    <g {...S}>
      <path d="M36 36h24l4 46H32z" fill="var(--ill-teal)" />
      <path d="M40 36V26h16v10" fill="var(--card)" />
      <path d="M40 26l-4-10h26l-6 10" fill="var(--ill-yellow)" />
      <path d="M62 18h10M74 12l6-2M74 20h6M74 26l6 2" />
      <path d="M38 50h20" />
    </g>
  ),
  toolbox: (
    <g {...S}>
      <rect x="12" y="34" width="72" height="44" rx="5" fill="var(--ill-red)" />
      <path d="M34 34v-8h28v8" />
      <path d="M12 50h72" />
      <rect x="42" y="46" width="12" height="9" rx="2" fill="var(--ill-yellow)" />
    </g>
  ),
  pasta: (
    <g {...S}>
      <rect x="20" y="36" width="44" height="32" rx="4" fill="var(--ill-grey)" />
      <circle cx="42" cy="52" r="6" fill="var(--card)" />
      <path d="M64 52h14v-14" />
      <circle cx="78" cy="34" r="4" fill="var(--ill-wood)" />
      <path d="M26 68v12M34 68v14M42 68v10M50 68v14M58 68v12" stroke="var(--ill-yellow)" />
    </g>
  ),
} satisfies Record<string, React.ReactNode>;

type ArtKey = keyof typeof ART;

const BY_NAME: [RegExp, ArtKey][] = [
  [/drill|driver/i, "drill"],
  [/ladder/i, "ladder"],
  [/tent/i, "tent"],
  [/saw/i, "saw"],
  [/barrow/i, "wheelbarrow"],
  [/mixer/i, "mixer"],
  [/washer|cleaner/i, "washer"],
  [/trimmer|hedge|strimmer/i, "trimmer"],
  [/spade|shovel|fork/i, "spade"],
  [/socket|wrench|spanner/i, "wrench"],
  [/stove|burner/i, "stove"],
  [/pasta/i, "pasta"],
];

const BY_CATEGORY: Record<Category, ArtKey> = {
  power_tools: "drill",
  hand_tools: "wrench",
  garden: "spade",
  kitchen: "mixer",
  camping: "tent",
  cleaning: "spray",
  other: "toolbox",
};

export function artFor(name: string, category: Category): ArtKey {
  return BY_NAME.find(([re]) => re.test(name))?.[1] ?? BY_CATEGORY[category];
}

export const ART_KEYS = Object.keys(ART) as ArtKey[];

export function ToolArt({
  name,
  category,
  className,
  framed = false,
}: {
  name: string;
  category: Category;
  className?: string;
  framed?: boolean;
}) {
  const svg = (
    <svg viewBox="0 0 96 96" aria-hidden focusable="false" className={cn("block", framed ? "size-full" : className)}>
      {ART[artFor(name, category)]}
    </svg>
  );
  if (!framed) return svg;
  return (
    <div className={cn("grid place-items-center rounded-control p-2", className)} style={{ background: `var(--cat-${category})` }}>
      {svg}
    </div>
  );
}
