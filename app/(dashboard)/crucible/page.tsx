import type { Metadata } from "next";
import { Suspense } from "react";
import { CrucibleView } from "@/components/workspace/CrucibleView";

export const metadata: Metadata = {
  title: "Live Practice",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/crucible",
  },
};

export default function CruciblePage() {
  return (
    <Suspense fallback={null}>
      <CrucibleView />
    </Suspense>
  );
}
