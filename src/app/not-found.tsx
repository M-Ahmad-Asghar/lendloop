import { ButtonLink } from "@/components/ui/Button";
import { Logo } from "@/components/app/Logo";
import { Tape } from "@/components/ui/Tape";
import { ToolArt } from "@/components/ui/ToolArt";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      <Logo />
      <ToolArt name="toolbox" category="other" className="size-28" />
      <Tape>Error 404</Tape>
      <h1 className="font-display text-[36px] font-bold tracking-tight">This shelf is empty</h1>
      <p className="max-w-md text-ink-2">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
      <div className="flex gap-3">
        <ButtonLink href="/browse">Browse tools</ButtonLink>
        <ButtonLink href="/" variant="secondary">Home</ButtonLink>
      </div>
    </main>
  );
}
