import type { Metadata } from "next";
import { Suspense } from "react";
import { UnifiedAiExperience } from "@/components/ai/UnifiedAiExperience";

export const metadata: Metadata = {
  title: "AI Chat",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/chat",
  },
};

export default function ChatPage() {
  return (
    <Suspense fallback={null}>
      <UnifiedAiExperience initialMode="chat" />
    </Suspense>
  );
}
