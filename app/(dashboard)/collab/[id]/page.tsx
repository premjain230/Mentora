import type { Metadata } from "next";
import { Suspense } from "react";
import { CollabWorkspaceView } from "@/components/workspace/CollabWorkspaceView";

export const metadata: Metadata = {
  title: "Shared Space",
  robots: { index: false, follow: false },
};

export default function CollabDetailPage({ params }: { params: { id: string } }) {
  return (
    <Suspense fallback={null}>
      <CollabWorkspaceView workspaceId={params.id} />
    </Suspense>
  );
}
