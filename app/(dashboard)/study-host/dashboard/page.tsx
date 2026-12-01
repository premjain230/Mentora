import type { Metadata } from "next";
import "@/css/pages/home.css";
import { VanillaPage } from "@/components/vanilla/VanillaPage";
import { HomeMarkup } from "@/components/pages/home/HomeMarkup";
import { STUDY_SITE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Study Home",
  robots: { index: false, follow: true },
  alternates: {
    canonical: `${STUDY_SITE_URL}/home`,
  },
};

export default function StudyHostDashboardPage() {
  return (
    <VanillaPage page="home">
      <HomeMarkup />
    </VanillaPage>
  );
}
