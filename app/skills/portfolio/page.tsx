import React from "react";
import { constructMetadata } from "@/lib/seo";
import { PortfolioViewClient } from "@/components/skills/PortfolioViewClient";

export const metadata = constructMetadata({
  title: "Skills Portfolio & Competencies",
  description:
    "Review demonstrated competencies, completed exercises, and private or opt-in projects built in Learning Allied Skills.",
  path: "/skills/portfolio",
  noIndex: true,
});

export default function SkillsPortfolioPage() {
  return <PortfolioViewClient />;
}
