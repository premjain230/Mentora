import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionDigestView } from "@/components/workspace/ActionDigestView";

export const metadata: Metadata = {
  title: "Action Digest",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/action-digest",
  },
};

export default function ActionDigestPage() {
  return (
    <Suspense fallback={null}>
      <ActionDigestView />
    </Suspense>
  );
}
