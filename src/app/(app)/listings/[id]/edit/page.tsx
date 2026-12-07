import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/PageHeader";
import { Skeleton } from "@/components/ui/Feedback";
import { EditTool } from "./EditTool";

// Auth-gated: UserGate renders a skeleton until Clerk + Convex confirm the user,
// so this segment is never in the prerendered tree (see Next "instant-unrendered-segment").
export const instant = false;

export const metadata: Metadata = { title: "Edit tool" };

export default function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <PageHeader tape="Edit tool" title="Update your listing" />
      <Suspense fallback={<Skeleton className="h-[520px] rounded-panel" />}>
        <Loader params={params} />
      </Suspense>
    </>
  );
}

async function Loader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditTool id={id} />;
}
