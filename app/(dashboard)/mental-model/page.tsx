import type { Metadata } from "next";
import { Suspense } from "react";
import { MentalModelView } from "@/components/workspace/MentalModelView";

export const metadata: Metadata = {
  title: "Mental Model Builder",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/mental-model",
  },
};

export default function MentalModelPage() {
  return (
    <Suspense fallback={null}>
      <MentalModelView />
    </Suspense>
  );
}
