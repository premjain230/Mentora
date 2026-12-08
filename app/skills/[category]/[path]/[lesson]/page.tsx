import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  constructMetadata,
  createBreadcrumbsJsonLd,
  createLearningResourceJsonLd,
  SHARED_JSONLD_GRAPH,
  SITE_URL,
} from "@/lib/seo";
import {
  findSkillLesson,
  isSkillLessonIndexable,
  SKILL_PATHS,
} from "@/lib/skills/catalog";
import { WorkspaceTopbar } from "@/components/workspace/UiPrimitives";
import { LessonWorkspaceEmbed } from "@/components/skills/LessonWorkspaceEmbed";

interface LessonPageProps {
  params: { category: string; path: string; lesson: string };
}

export function generateStaticParams() {
  const params: { category: string; path: string; lesson: string }[] = [];
  for (const p of SKILL_PATHS) {
    for (const l of p.lessons) {
      params.push({
        category: p.categoryId,
        path: p.slug,
        lesson: l.slug,
      });
    }
  }
  return params;
}

export function generateMetadata({ params }: LessonPageProps) {
  const found = findSkillLesson(params.category, params.path, params.lesson);
  if (!found) {
    return constructMetadata({
      title: "Skill Lesson Not Found",
      description: "The requested interactive lesson could not be found.",
      path: `/skills/${params.category}/${params.path}/${params.lesson}`,
      noIndex: true,
    });
  }

  const { category, path, lesson } = found;
  return constructMetadata({
    title: `${lesson.title} — ${path.title}`,
    description: lesson.summary,
    path: `/skills/${category.slug}/${path.slug}/${lesson.slug}`,
    ogImage: `${SITE_URL}/skills/opengraph-image`,
    noIndex: !isSkillLessonIndexable(lesson),
    type: "article",
    keywords: [
      lesson.title.toLowerCase(),
      path.slug,
      category.shortName.toLowerCase(),
      "interactive coding tutorial",
      "learning allied skills",
    ],
  });
}

export default function SkillLessonPage({ params }: LessonPageProps) {
  const found = findSkillLesson(params.category, params.path, params.lesson);
  if (!found) notFound();

  const { category, path, lesson, index } = found;
  const lessonUrl = `/skills/${category.slug}/${path.slug}/${lesson.slug}`;
  const prevLesson = index > 0 ? path.lessons[index - 1] : null;
  const nextLesson = index < path.lessons.length - 1 ? path.lessons[index + 1] : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      SHARED_JSONLD_GRAPH.organization,
      SHARED_JSONLD_GRAPH.website,
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}${lessonUrl}#webpage`,
        url: `${SITE_URL}${lessonUrl}`,
        name: lesson.title,
        description: lesson.summary,
        breadcrumb: createBreadcrumbsJsonLd([
          { name: "Home", path: "/" },
          { name: "Skills", path: "/skills" },
          { name: category.shortName, path: `/skills/${category.slug}` },
          { name: path.title, path: `/skills/${category.slug}/${path.slug}` },
          { name: lesson.title, path: lessonUrl },
        ]),
      },
      ...createLearningResourceJsonLd({
        name: lesson.title,
        description: lesson.summary,
        path: lessonUrl,
        educationalLevel:
          lesson.level.charAt(0).toUpperCase() + lesson.level.slice(1),
        learningResourceType: "Interactive Tutorial",
        ...(category.slug === "programming"
          ? {
              programmingLanguage:
                lesson.runtimeType === "python" ? "Python" : "HTML, CSS, JavaScript",
            }
          : {}),
        teaches: lesson.objectives.join("; "),
        aboutNames: [category.name, path.title, lesson.title],
      }),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="ws-shell">
        <WorkspaceTopbar
          breadcrumbs={[
            { label: "Skills", href: "/skills" },
            { label: category.shortName, href: `/skills/${category.slug}` },
            { label: path.slug, href: `/skills/${category.slug}/${path.slug}` },
            { label: lesson.title },
          ]}
          actions={
            <div style={{ display: "flex", gap: 8 }}>
              <Link href={`/skills/${category.slug}/${path.slug}`} className="ws-btn ws-btn-sm">
                Syllabus
              </Link>
              {category.slug === "programming" && (
                <Link href="/skills/studio" className="ws-btn ws-btn-sm">
                  Code Studio
                </Link>
              )}
            </div>
          }
        />

        <div className="ws-scroll" style={{ padding: "16px 20px 36px" }}>
          <LessonWorkspaceEmbed
            categoryId={category.slug}
            pathId={path.id}
            lesson={lesson}
            prevLessonSlug={prevLesson?.slug || null}
            nextLessonSlug={nextLesson?.slug || null}
            lessonNumber={index + 1}
            totalLessons={path.lessons.length}
          />
        </div>
      </div>
    </>
  );
}
