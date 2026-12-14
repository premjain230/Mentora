import type { Metadata } from "next";
import { CollabWorkspaceView } from "@/components/workspace/CollabWorkspaceView";

export const metadata: Metadata = {
  title: "Collaborative Workspace",
  robots: { index: false, follow: false },
};

export default function CollabDetailPage({ params }: { params: { id: string } }) {
  return <CollabWorkspaceView workspaceId={params.id} />;
}
