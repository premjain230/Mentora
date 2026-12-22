import type { Metadata } from "next";
import { BuildStudioView } from "@/components/build/BuildStudioView";

export const metadata: Metadata = {
  title: "Build Studio — Code Apps in Plain English | Learning Allied",
  description:
    "Write apps and websites in plain English (or any language) or real HTML/CSS/JS with live preview, custom domain preview, and GitHub export.",
};

export default function BuildStudioPage() {
  return <BuildStudioView />;
}
