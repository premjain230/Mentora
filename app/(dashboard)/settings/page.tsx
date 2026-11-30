import type { Metadata } from "next";
import { SettingsView } from "@/components/workspace/SettingsView";

export const metadata: Metadata = {
  title: "Settings — Learning Allied",
  robots: { index: false, follow: true },
  alternates: {
    canonical: "https://www.learningallied.world/settings",
  },
};

export default function SettingsPage() {
  return <SettingsView />;
}
