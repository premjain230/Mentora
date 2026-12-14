import type { Metadata } from "next";
import { Suspense } from "react";
import { FriendsView } from "@/components/workspace/FriendsView";

export const metadata: Metadata = {
  title: "Friends",
  robots: { index: false, follow: true },
};

export default function FriendsPage() {
  return (
    <Suspense fallback={null}>
      <FriendsView />
    </Suspense>
  );
}
