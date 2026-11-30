import type { Metadata } from "next";
import { VanillaPage } from "@/components/vanilla/VanillaPage";
import { ProfileMarkup } from "@/components/pages/profile/ProfileMarkup";
import "@/css/pages/profile.css";

export const metadata: Metadata = {
  title: "Academic Study Profile — Learning Allied Study",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/study/profile",
  },
};

export default function StudyProfilePage() {
  return (
    <VanillaPage page="profile">
      <ProfileMarkup />
    </VanillaPage>
  );
}
