import type { Metadata } from "next";
import { Suspense } from "react";
import { ResearchListView } from "@/components/workspace/ResearchListView";

export const metadata: Metadata = {
  title: "Research",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/research",
  },
};

export default function ResearchPage() {
  return (
    <Suspense fallback={null}>
      <ResearchListView />
    </Suspense>
  );
}
