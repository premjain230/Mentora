import type { Metadata } from "next";
import { ResearchWorkspaceView } from "@/components/workspace/ResearchWorkspaceView";

export const metadata: Metadata = {
  title: "Research Workspace",
  robots: { index: false, follow: true },
};

export default function ResearchDetailPage({
  params,
}: {
  params: { id: string };
}) {
  return <ResearchWorkspaceView projectId={params.id} />;
}
