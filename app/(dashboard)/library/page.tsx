import type { Metadata } from "next";
import { Suspense } from "react";
import { LibraryView } from "@/components/workspace/LibraryView";

export const metadata: Metadata = {
  title: "Library",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/library",
  },
};

export default function LibraryPage() {
  return (
    <Suspense fallback={null}>
      <LibraryView />
    </Suspense>
  );
}
