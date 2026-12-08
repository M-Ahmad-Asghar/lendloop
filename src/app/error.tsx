"use client";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Feedback";
import { ToolArt } from "@/components/ui/ToolArt";

/** Public pages (landing): keep the header and footer, offer a retry. */
export default function PublicError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16" role="alert">
      <EmptyState
        art={<ToolArt name="toolbox" category="other" className="size-20" />}
        title="The shed didn't open"
        body="We couldn't load this page. Check your connection and try again."
        action={<Button onClick={() => retry()} icon={<RefreshCw aria-hidden className="size-4" />}>Try again</Button>}
      />
    </main>
  );
}
