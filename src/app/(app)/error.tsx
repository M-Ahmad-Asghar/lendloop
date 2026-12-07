"use client";
import { useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { toFriendlyError } from "@/lib/errors";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Feedback";
import { ToolArt } from "@/components/ui/ToolArt";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  const friendly = toFriendlyError(error);
  useEffect(() => {
    console.error(error);
  }, [error]);
  const recoverable = !["FORBIDDEN", "NOT_FOUND"].includes(friendly.code);
  return (
    <div role="alert">
      <EmptyState
        art={<ToolArt name="toolbox" category="other" className="size-20" />}
        title={friendly.code === "UNAUTHENTICATED" ? "Please sign in again" : "That didn't load"}
        body={friendly.message}
        action={
          friendly.code === "UNAUTHENTICATED" ? (
            <ButtonLink href="/sign-in">Sign in</ButtonLink>
          ) : recoverable ? (
            <Button onClick={() => retry()} icon={<RefreshCw aria-hidden className="size-4" />}>Try again</Button>
          ) : (
            <ButtonLink href="/browse">Back to browse</ButtonLink>
          )
        }
      />
    </div>
  );
}
