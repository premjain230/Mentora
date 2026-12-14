import type { Metadata } from "next";
import { Suspense } from "react";
import { MessagesView } from "@/components/workspace/MessagesView";

export const metadata: Metadata = {
  title: "Messages",
  robots: { index: false, follow: true },
};

export default function MessagesPage() {
  return (
    <Suspense fallback={null}>
      <MessagesView />
    </Suspense>
  );
}
