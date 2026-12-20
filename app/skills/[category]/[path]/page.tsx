import React from "react";
import { notFound } from "next/navigation";
import {
  constructMetadata,
  createBreadcrumbsJsonLd,
  SHARED_JSONLD_GRAPH,
  SITE_URL,
} from "@/lib/seo";
import {
  findSkillPath,
  isSkillPathIndexable,
  SKILL_PATHS,
} from "@/lib/skills/catalog";
import { SkillPathViewClient } from "@/components/skills/SkillPathViewClient";

interface PathPageProps {
  params: { category: string; path: string };
}

export function generateStaticParams() {
  return SKILL_PATHS.map((p) => ({
    category: p.categoryId,
    path: p.slug,
  }));
}

export function generateMetadata({ params }: PathPageProps) {
  const found = findSkillPath(params.category, params.path);
  if (!found) {
    return constructMetadata({
      title: "Learning Path Not Found",
      description: "The requested skill learning path could not be found.",
      path: `/skills/${params.category}/${params.path}`,
      noIndex: true,
    });
  }

  const { category, path } = found;
  return constructMetadata({
    title: path.title,
    description: path.description,
    path: `/skills/${category.slug}/${path.slug}`,
    ogImage: `${SITE_URL}/skills/opengraph-image`,
    noIndex: !isSkillPathIndexable(path),
    keywords: [
      path.title.toLowerCase(),
      `learn ${path.slug} interactively`,
      category.name.toLowerCase(),
      "learning allied skills",
    ],
  });
}

export default function SkillPathPage({ params }: PathPageProps) {
  const found = findSkillPath(params.category, params.path);
  if (!found) notFound();

  const { category, path } = found;
  const basePath = `/skills/${category.slug}/${path.slug}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      SHARED_JSONLD_GRAPH.organization,
      SHARED_JSONLD_GRAPH.website,
      {
        "@type": "Course",
        "@id": `${SITE_URL}${basePath}#course`,
        name: path.title,
        description: path.description,
        url: `${SITE_URL}${basePath}`,
        isAccessibleForFree: true,
        educationalLevel: path.level,
        inLanguage: "en",
        provider: { "@id": `${SITE_URL}/#organization` },
        offers: {
          "@type": "Offer",
          category: "Free",
          price: "0",
          priceCurrency: "USD",
        },
        hasCourseInstance: {
          "@type": "CourseInstance",
          courseMode: "online",
          courseWorkload: "PT2H",
        },
        hasPart: path.lessons.map((l) => ({
          "@type": "LearningResource",
          name: l.title,
          url: `${SITE_URL}${basePath}/${l.slug}`,
        })),
      },
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}${basePath}#webpage`,
        url: `${SITE_URL}${basePath}`,
        name: path.title,
        breadcrumb: createBreadcrumbsJsonLd([
          { name: "Home", path: "/" },
          { name: "Skills", path: "/skills" },
          { name: category.name, path: `/skills/${category.slug}` },
          { name: path.title, path: basePath },
        ]),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SkillPathViewClient category={category} path={path} />
    </>
  );
}
