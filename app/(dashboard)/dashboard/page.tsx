import type { Metadata } from "next";
import { DashboardView } from "@/components/workspace/DashboardView";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/dashboard",
  },
};

export default function DashboardPage() {
  return <DashboardView />;
}
