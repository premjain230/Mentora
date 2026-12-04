import React from "react";
import {
  constructMetadata,
  createBreadcrumbsJsonLd,
  createSkillItemListJsonLd,
  SHARED_JSONLD_GRAPH,
  SITE_URL,
} from "@/lib/seo";
import {
  getAllCategories,
  getAllPillars,
  SKILL_PATHS,
} from "@/lib/skills/catalog";
import {
  FEATURED_SKILL_PROJECTS,
  getRecentlyAddedLessons,
} from "@/lib/skills/highlights";
import { SkillsDiscoveryClient } from "@/components/skills/SkillsDiscoveryClient";

export const metadata = constructMetadata({
  title: "Skills — Interactive Learning Paths & Code Studio",
  description:
    "Explore 11 skill categories, follow structured learning paths, and write and run HTML, CSS, JavaScript, and Python in your browser with an AI Mentor.",
  path: "/skills",
  ogImage: `${SITE_URL}/skills/opengraph-image`,
  keywords: [
    "interactive coding platform",
    "learn python online interactively",
    "html css javascript live sandbox",
    "ai coding mentor",
    "practical skills learning platform",
    "learning allied skills",
  ],
});

export default function SkillsHubPage() {
  const pillars = getAllPillars();
  const categories = getAllCategories();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      SHARED_JSONLD_GRAPH.organization,
      SHARED_JSONLD_GRAPH.website,
      {
        "@type": "CollectionPage",
        "@id": `${SITE_URL}/skills#webpage`,
        url: `${SITE_URL}/skills`,
        name: "Learning Allied Skills — Interactive Learning & Building",
        description:
          "Discover 11 skill categories and practice programming, web development, and Python with live browser execution and an AI mentor.",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        inLanguage: "en",
        breadcrumb: createBreadcrumbsJsonLd([
          { name: "Home", path: "/" },
          { name: "Skills", path: "/skills" },
        ]),
      },
      createSkillItemListJsonLd({
        name: "Learning Allied Skill Categories",
        path: "/skills",
        items: categories.map((c) => ({
          name: c.name,
          description: c.description,
          path: `/skills/${c.slug}`,
        })),
      }),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SkillsDiscoveryClient
        pillars={pillars}
        categories={categories}
        paths={SKILL_PATHS}
        featuredProjects={FEATURED_SKILL_PROJECTS}
        recentLessons={getRecentlyAddedLessons(6)}
      />
    </>
  );
}
