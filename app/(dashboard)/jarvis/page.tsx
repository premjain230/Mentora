import type { Metadata } from "next";
import { Suspense } from "react";
import { JarvisWorkspaceView } from "@/components/jarvis/JarvisWorkspaceView";

export const metadata: Metadata = {
  title: "JARVIS",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/jarvis",
  },
};

export default function JarvisPage() {
  return (
    <Suspense fallback={null}>
      <JarvisWorkspaceView />
    </Suspense>
  );
}
