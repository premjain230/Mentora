import type { Metadata } from "next";
import { ProfileView } from "@/components/workspace/ProfileView";

export const metadata: Metadata = {
  title: "Profile — Learning Allied",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/profile",
  },
};

export default function ProfilePage() {
  return <ProfileView />;
}
