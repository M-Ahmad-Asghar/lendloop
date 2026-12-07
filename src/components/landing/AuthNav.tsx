"use client";
import { useAuth } from "@clerk/nextjs";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";

export function AuthNav() {
  const { isLoaded, isSignedIn } = useAuth();
  if (isLoaded && isSignedIn) return <ButtonLink href="/browse" size="sm">Open LendLoop</ButtonLink>;
  return (
    <>
      <ButtonLink href="/sign-in" variant="secondary" size="sm">Sign in</ButtonLink>
      <ButtonLink href="/sign-up" size="sm" className="hidden sm:inline-flex">Start lending</ButtonLink>
    </>
  );
}

export function HeroCta() {
  const { isLoaded, isSignedIn } = useAuth();
  return (
    <div className="flex flex-wrap gap-3 pt-2">
      <ButtonLink href={isLoaded && isSignedIn ? "/browse" : "/sign-up"} size="lg" icon={<ArrowRight aria-hidden className="size-5" />}>
        {isLoaded && isSignedIn ? "Browse tools" : "Sign in to lend or borrow"}
      </ButtonLink>
      <ButtonLink href="#catalogue" size="lg" variant="secondary">See what&apos;s on the shelf</ButtonLink>
    </div>
  );
}
