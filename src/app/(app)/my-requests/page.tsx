import type { Metadata } from "next";
import { MyRequestsView } from "./MyRequestsView";

// Auth-gated: UserGate renders a skeleton until Clerk + Convex confirm the user,
// so this segment is never in the prerendered tree (see Next "instant-unrendered-segment").
export const instant = false;

export const metadata: Metadata = { title: "My requests" };

export default function MyRequestsPage() {
  return <MyRequestsView />;
}
