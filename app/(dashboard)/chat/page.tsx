import type { Metadata } from "next";
import { Suspense } from "react";
import { GeneralChatView } from "@/components/workspace/GeneralChatView";

export const metadata: Metadata = {
  title: "Chat",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/chat",
  },
};

export default function ChatPage() {
  return (
    <Suspense fallback={null}>
      <GeneralChatView />
    </Suspense>
  );
}
