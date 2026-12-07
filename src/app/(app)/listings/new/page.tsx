import type { Metadata } from "next";
import { PageHeader } from "@/components/app/PageHeader";
import { ToolForm } from "@/components/app/ToolForm";

// Auth-gated: UserGate renders a skeleton until Clerk + Convex confirm the user,
// so this segment is never in the prerendered tree (see Next "instant-unrendered-segment").
export const instant = false;

export const metadata: Metadata = { title: "List a tool" };

export default function NewListingPage() {
  return (
    <>
      <PageHeader tape="List a tool" title="Share something from your shed" />
      <ToolForm />
    </>
  );
}
