import type { Metadata } from "next";
import { Suspense } from "react";
import { PlanDetailView } from "@/components/workspace/PlanDetailView";

export const metadata: Metadata = {
  title: "Plan Details",
  robots: { index: false, follow: true },
};

export default function PlanDetailPage({
  params,
}: {
  params: { id: string };
}) {
  return (
    <Suspense fallback={null}>
      <PlanDetailView planId={params.id} />
    </Suspense>
  );
}
