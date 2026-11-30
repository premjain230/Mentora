import type { Metadata } from "next";
import { PlanningWorkspaceView } from "@/components/workspace/PlanningWorkspaceView";

export const metadata: Metadata = {
  title: "Plan Workspace",
  robots: { index: false, follow: true },
};

export default function PlanningDetailPage({
  params,
}: {
  params: { id: string };
}) {
  return <PlanningWorkspaceView planId={params.id} />;
}
