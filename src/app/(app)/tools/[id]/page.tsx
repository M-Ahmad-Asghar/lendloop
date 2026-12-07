import type { Metadata } from "next";
import { Suspense } from "react";
import { ToolDetail } from "./ToolDetail";
import { Skeleton } from "@/components/ui/Feedback";

// Auth-gated: UserGate renders a skeleton until Clerk + Convex confirm the user,
// so this segment is never in the prerendered tree (see Next "instant-unrendered-segment").
export const instant = false;

export const metadata: Metadata = { title: "Tool" };

export default function ToolPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] rounded-panel" />}>
      <ToolDetailLoader params={params} />
    </Suspense>
  );
}

async function ToolDetailLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ToolDetail id={id} />;
}
