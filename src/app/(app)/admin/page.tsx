import type { Metadata } from "next";
import { AdminView } from "./AdminView";

// Auth-gated: UserGate renders a skeleton until Clerk + Convex confirm the user,
// so this segment is never in the prerendered tree (see Next "instant-unrendered-segment").
export const instant = false;

export const metadata: Metadata = { title: "Admin" };

export default function AdminPage() {
  return <AdminView />;
}
