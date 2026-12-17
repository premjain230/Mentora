import type { Metadata } from "next";
import { Suspense } from "react";
import { PlanHubView } from "@/components/workspace/PlanHubView";

export const metadata: Metadata = {
  title: "My Plans",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/plan",
  },
};

export default function PlanPage() {
  return (
    <Suspense fallback={null}>
      <PlanHubView />
    </Suspense>
  );
}
