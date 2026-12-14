import type { Metadata } from "next";
import { CollabListView } from "@/components/workspace/CollabListView";

export const metadata: Metadata = {
  title: "Shared Learning Spaces",
  robots: { index: false, follow: true },
};

export default function CollabPage() {
  return <CollabListView />;
}
