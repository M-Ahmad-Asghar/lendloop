import { cn } from "@/lib/cn";

/** Label-maker tape: the app's signature page label. Decorative tilt is tiny and static. */
export function Tape({ children, className, as: As = "p" }: { children: React.ReactNode; className?: string; as?: "p" | "span" | "h2" }) {
  return (
    <As
      className={cn(
        "inline-block -rotate-[0.6deg] bg-ink px-2.5 py-1 font-mono text-[12px] font-bold uppercase leading-none tracking-[0.12em] text-paper",
        "[clip-path:polygon(0_6%,3%_0,97%_4%,100%_0,99%_50%,100%_100%,96%_95%,4%_100%,0_94%,1%_50%)]",
        className,
      )}
    >
      {children}
    </As>
  );
}
