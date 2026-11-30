"use client";

import "@/css/pages/home.css";
import { VanillaPage } from "@/components/vanilla/VanillaPage";
import { HomeMarkup } from "@/components/pages/home/HomeMarkup";

export default function StudyDashboardPage() {
  return (
    <VanillaPage page="home">
      <HomeMarkup />
    </VanillaPage>
  );
}
