import type { Metadata } from "next";
import { Suspense } from "react";
import { UnifiedAiExperience } from "@/components/ai/UnifiedAiExperience";

export const metadata: Metadata = {
  title: "AI Chat · Jarvis Mode",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/chat?mode=jarvis",
  },
};

export default function JarvisPage() {
  return (
    <Suspense fallback={null}>
      <UnifiedAiExperience initialMode="jarvis" />
    </Suspense>
  );
}
