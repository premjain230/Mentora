import type { Metadata } from "next";
import { Suspense } from "react";
import { PlanningListView } from "@/components/workspace/PlanningListView";

export const metadata: Metadata = {
  title: "Planning",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/planning",
  },
};

export default function PlanningPage() {
  return (
    <Suspense fallback={null}>
      <PlanningListView />
    </Suspense>
  );
}
