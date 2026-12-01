import type { Metadata } from "next";
import { VanillaPage } from "@/components/vanilla/VanillaPage";
import { ProfileMarkup } from "@/components/pages/profile/ProfileMarkup";
import { STUDY_SITE_URL } from "@/lib/seo";
import "@/css/pages/profile.css";

export const metadata: Metadata = {
  title: "Academic Study Profile",
  robots: { index: false, follow: true },
  alternates: {
    canonical: `${STUDY_SITE_URL}/profile`,
  },
};

export default function StudyHostProfilePage() {
  return (
    <VanillaPage page="profile">
      <ProfileMarkup />
    </VanillaPage>
  );
}
