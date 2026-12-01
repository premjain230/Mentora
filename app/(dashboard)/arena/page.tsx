import type { Metadata } from "next";
import { VanillaPage } from "@/components/vanilla/VanillaPage";
import { ArenaMarkup } from "@/components/pages/arena/ArenaMarkup";
import { constructStudyMetadata, STUDY_SITE_URL } from "@/lib/seo";
import "@/css/pages/arena.css";

export const metadata: Metadata = constructStudyMetadata({
  title: "Arena — Syllabus Battles & Adaptive Quiz Arena",
  description:
    "Test your recall, conquer chapters, and battle through syllabus challenges tailored to your selected curriculum in the Learning Allied Study Arena.",
  path: "/arena",
  noIndex: true,
});

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      name: "Arena — Learning Allied Study",
      description:
        "Turn your syllabus into a battlefield. Defeat chapters, conquer subjects, and test your mastery in timed quiz battles.",
      url: `${STUDY_SITE_URL}/arena`,
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": `${STUDY_SITE_URL}/` },
          { "@type": "ListItem", "position": 2, "name": "Arena", "item": `${STUDY_SITE_URL}/arena` },
        ],
      },
    },
    {
      "@type": "LearningResource",
      name: "Learning Allied Study Quiz Arena",
      description:
        "Gamified syllabus mastery platform featuring chapter battles, speed challenges, and adaptive quizzes across global curricula.",
      educationalLevel: ["Secondary", "High School", "University Prep"],
      learningResourceType: "Quiz / Assessment",
      provider: { "@type": "Organization", "name": "Learning Allied Study", "url": `${STUDY_SITE_URL}/` },
      url: `${STUDY_SITE_URL}/arena`,
    },
  ],
};

export default function ArenaPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <VanillaPage page="arena">
        <ArenaMarkup />
      </VanillaPage>
    </>
  );
}
