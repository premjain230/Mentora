import type { Metadata } from "next";
import { VanillaPage } from "@/components/vanilla/VanillaPage";
import { LearningHubMarkup } from "@/components/pages/learning-hub/LearningHubMarkup";
import { constructStudyMetadata, STUDY_SITE_URL } from "@/lib/seo";
import "@/css/learning-hub.css";

export const metadata: Metadata = constructStudyMetadata({
  title: "AI Learning Hub — Adaptive Curriculum Intelligence",
  description:
    "Master concepts across 15+ global curricula with the Learning Allied Study AI Learning Hub. Interactive concept roadmaps, step-by-step Socratic breakdowns, and adaptive practice.",
  path: "/learning-hub",
  noIndex: true,
});

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      name: "AI Learning Hub — Learning Allied Study",
      description:
        "Adaptive curriculum intelligence, chapter roadmaps, and Socratic learning sessions tailored to your country and curriculum.",
      url: `${STUDY_SITE_URL}/learning-hub`,
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": `${STUDY_SITE_URL}/` },
          { "@type": "ListItem", "position": 2, "name": "Learning Hub", "item": `${STUDY_SITE_URL}/learning-hub` },
        ],
      },
    },
    {
      "@type": "LearningResource",
      name: "Learning Allied Study AI Learning Hub",
      description:
        "Comprehensive chapter-wise concept roadmaps, AI diagnostics, and mastery tracking across global school and competitive curricula.",
      educationalLevel: ["Secondary", "High School", "University Prep"],
      learningResourceType: "Interactive Resource",
      provider: { "@type": "Organization", "name": "Learning Allied Study", "url": `${STUDY_SITE_URL}/` },
      url: `${STUDY_SITE_URL}/learning-hub`,
    },
  ],
};

export default function LearningHubPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <VanillaPage page="learning-hub">
        <LearningHubMarkup />
      </VanillaPage>
    </>
  );
}
