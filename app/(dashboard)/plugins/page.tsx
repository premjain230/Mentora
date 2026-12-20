import type { Metadata } from "next";
import { PluginsView } from "@/components/workspace/PluginsView";

export const metadata: Metadata = {
  title: "Plugins & Integrations · Learning Allied",
  robots: { index: false, follow: true },
};

export default function PluginsPage() {
  return <PluginsView />;
}
