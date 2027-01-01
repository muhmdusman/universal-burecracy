import type { Metadata } from "next";
import { PlanWorkspace } from "@/components/plan/plan-workspace";

export const metadata: Metadata = { title: "Plan workspace", description: "Your full ClearPath plan: constellation, timeline, pre-flight, costs, contradictions and action kit." };

export default function PlanPage() {
  return <PlanWorkspace />;
}
