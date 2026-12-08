"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { RedirectToSignIn, useAuth } from "@clerk/nextjs";
import type { FunctionReturnType } from "convex/server";
import { api } from "@convex/_generated/api";
import { toFriendlyError } from "@/lib/errors";
import { Button } from "@/components/ui/Button";
import { LogoMark } from "./Logo";

type Me = NonNullable<FunctionReturnType<typeof api.users.me>>;
const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext);

const SLOW_AFTER_MS = 12_000;

/**
 * Makes sure the signed-in Clerk user has a Convex `users` row before any
 * authed query runs (authed functions throw USER_NOT_SYNCED otherwise).
 * Never spins forever: failures show a message and a Retry, and a slow
 * sign-in explains the most likely setup problem.
 */
export function UserGate({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const clerk = useAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const ensure = useMutation(api.users.ensure);
  const started = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);

  const run = useCallback(() => {
    started.current = true;
    setError(null);
    ensure().catch((err: unknown) => {
      started.current = false;
      setError(toFriendlyError(err).message);
    });
  }, [ensure]);

  useEffect(() => {
    if (isAuthenticated && !started.current) run();
  }, [isAuthenticated, run]);

  const waiting = isLoading || !isAuthenticated || !me;
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(t);
  }, [waiting]);

  // Signed out (or session expired): go to sign-in and come back here afterwards.
  if (clerk.isLoaded && !clerk.isSignedIn) return <RedirectToSignIn />;

  if (error) {
    return (
      <Centered>
        <p role="alert" className="max-w-sm text-center text-[15px] text-ink-2">
          We couldn&apos;t open your account. {error}
        </p>
        <Button onClick={run}>Try again</Button>
      </Centered>
    );
  }

  if (waiting) {
    return (
      <Centered>
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-3">
          <LogoMark className="h-8 w-14 animate-pulse motion-reduce:animate-none" />
          <p className="font-mono text-[12px] uppercase tracking-widest text-ink-3">
            {isLoading || isAuthenticated ? "Opening your shed…" : "Signing you in…"}
          </p>
          {slow ? (
            <p className="max-w-sm text-center text-[13.5px] text-ink-2">
              This is taking longer than usual. Check your connection and reload the page; some networks block
              our database, so another network may help.
              {process.env.NODE_ENV === "development" ? (
                <>
                  {" "}Running it yourself? Check the Clerk → Convex integration and{" "}
                  <code className="font-mono">CLERK_JWT_ISSUER_DOMAIN</code> (see README).
                </>
              ) : null}
            </p>
          ) : null}
        </div>
      </Centered>
    );
  }
  return <MeContext.Provider value={me}>{children}</MeContext.Provider>;
}

function Centered({ children }: { children: ReactNode }) {
  return <div className="grid min-h-dvh w-full place-items-center p-6"><div className="flex flex-col items-center gap-4">{children}</div></div>;
}
