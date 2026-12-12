import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  constructMetadata,
  createBreadcrumbsJsonLd,
  createLearningResourceJsonLd,
  createSkillItemListJsonLd,
  SHARED_JSONLD_GRAPH,
  SITE_URL,
  STUDY_SITE_URL,
} from "@/lib/seo";
import {
  findSkillCategory,
  getAllCategories,
  getPathsForCategory,
  isSkillCategoryIndexable,
} from "@/lib/skills/catalog";
import { WorkspaceTopbar } from "@/components/workspace/UiPrimitives";
import { DomainInteractiveLab } from "@/components/skills/DomainInteractiveLab";

interface CategoryPageProps {
  params: { category: string };
}

export function generateStaticParams() {
  return getAllCategories().map((cat) => ({ category: cat.slug }));
}

export function generateMetadata({ params }: CategoryPageProps) {
  const category = findSkillCategory(params.category);
  if (!category) {
    return constructMetadata({
      title: "Skill Category Not Found",
      description: "The requested skill category could not be found.",
      path: `/skills/${params.category}`,
      noIndex: true,
    });
  }

  return constructMetadata({
    title: `${category.shortName} Skills & Practice`,
    description: category.description,
    path: `/skills/${category.slug}`,
    ogImage: `${SITE_URL}/skills/opengraph-image`,
    noIndex: !isSkillCategoryIndexable(category),
    keywords: [
      category.name.toLowerCase(),
      `learn ${category.shortName.toLowerCase()}`,
      ...category.coreSkills.map((s) => s.toLowerCase()),
      "learning allied skills",
    ],
  });
}

export default function SkillCategoryPage({ params }: CategoryPageProps) {
  const category = findSkillCategory(params.category);
  if (!category) notFound();

  const paths = getPathsForCategory(category.slug);
  const related = category.relatedCategories
    .map((slug) => findSkillCategory(slug))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const pathUrl = `/skills/${category.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      SHARED_JSONLD_GRAPH.organization,
      SHARED_JSONLD_GRAPH.website,
      {
        "@type": "CollectionPage",
        "@id": `${SITE_URL}${pathUrl}#webpage`,
        url: `${SITE_URL}${pathUrl}`,
        name: `${category.name} — Learning Allied Skills`,
        description: category.description,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        breadcrumb: createBreadcrumbsJsonLd([
          { name: "Home", path: "/" },
          { name: "Skills", path: "/skills" },
          { name: category.name, path: pathUrl },
        ]),
      },
      ...createLearningResourceJsonLd({
        name: `${category.name} Curriculum & Practice Guide`,
        description: category.description,
        path: pathUrl,
        learningResourceType: "Skill Track Overview",
        teaches: category.coreSkills.join(", "),
        aboutNames: category.coreSkills,
      }),
      ...(paths.length > 0
        ? [
            createSkillItemListJsonLd({
              name: `${category.name} Learning Paths`,
              path: pathUrl,
              items: paths.map((p) => ({
                name: p.title,
                description: p.description,
                path: `${pathUrl}/${p.slug}`,
              })),
            }),
          ]
        : []),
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
            { label: "Dashboard", href: "/home" },
            { label: "Skills", href: "/skills" },
            { label: category.shortName },
          ]}
          actions={
            <div style={{ display: "flex", gap: 8 }}>
              <Link href="/skills" className="ws-btn ws-btn-sm">
                ← All Categories
              </Link>
              {category.slug === "programming" && (
                <Link href="/skills/studio" className="ws-btn ws-btn-primary ws-btn-sm">
                  Code Studio
                </Link>
              )}
            </div>
          }
        />

        <div className="ws-scroll">
          <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div className="ws-page-head" style={{ marginBottom: 0 }}>
              <div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" }}>
                  <span className="ws-pill ws-pill-ok">Live Interactive</span>
                  <span className="ws-pill">{category.studioName}</span>
                </div>
                <h1 className="ws-h1">{category.name}</h1>
                <p className="ws-subtitle">{category.description}</p>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {paths.length > 0 && (
                  <Link
                    href={`/skills/${category.slug}/${paths[0].slug}`}
                    className="ws-btn ws-btn-primary"
                  >
                    Start Learning Path →
                  </Link>
                )}
                {category.slug === "programming" ? (
                  <Link href="/skills/studio" className="ws-btn ws-btn-accent">
                    Open Code Studio →
                  </Link>
                ) : (
                  <>
                    <a href="#domain-lab" className="ws-btn ws-btn-accent">
                      Launch {category.shortName} Lab ↓
                    </a>
                    {category.slug === "data-science" && (
                      <Link href="/skills/studio?template=sql" className="ws-btn">
                        Open SQL Studio →
                      </Link>
                    )}
                  </>
                )}
              </div>
            </div>

            {category.slug !== "programming" && (
              <DomainInteractiveLab
                categorySlug={category.slug}
                categoryName={category.shortName}
              />
            )}

            {/* Learning Paths in this Category */}
            <section aria-label="Learning paths">
              <div className="ws-section-head">
                <h2 className="ws-section-title">Learning Paths</h2>
              </div>

              {paths.length > 0 ? (
                <div className="ws-grid-2">
                  {paths.map((p) => (
                    <div key={p.id} className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span className="ws-pill ws-pill-ok">Live Path</span>
                        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                          {p.lessons.length} lessons · ~{p.estimatedHours}h
                        </span>
                      </div>
                      <div>
                        <h3 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 600, color: "var(--text-primary)" }}>
                          {p.title}
                        </h3>
                        <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                          {p.description}
                        </p>
                      </div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: "auto" }}>
                        {p.lessons[0] && (
                          <Link
                            href={`/skills/${category.slug}/${p.slug}/${p.lessons[0].slug}`}
                            className="ws-btn ws-btn-primary ws-btn-sm"
                          >
                            Start Lesson 1 →
                          </Link>
                        )}
                        <Link
                          href={`/skills/${category.slug}/${p.slug}`}
                          className="ws-btn ws-btn-sm"
                        >
                          View Full Syllabus
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <strong style={{ fontSize: 14, color: "var(--text-primary)" }}>
                      {category.studioName}
                    </strong>
                    <span className="ws-pill">{category.runtimeSummary}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                    Launch {category.studioName} directly in Code Studio with preloaded interactive exercises for {category.name}.
                  </p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Link
                      href={
                        category.slug === "data-science"
                          ? "/skills/studio?template=sql"
                          : category.slug === "programming"
                          ? "/skills/studio?template=python"
                          : "/skills/studio"
                      }
                      className="ws-btn ws-btn-primary ws-btn-sm"
                    >
                      Open Interactive Studio →
                    </Link>
                  </div>
                </div>
              )}
            </section>

            {/* Overview & Competencies */}
            <section aria-label="Curriculum overview and competencies">
              <div className="ws-grid-2">
                <div className="ws-panel">
                  <h2 style={{ fontSize: 14.5, margin: "0 0 10px", color: "var(--text-primary)" }}>
                    Practice Approach
                  </h2>
                  {category.overviewParagraphs.map((para, i) => (
                    <p key={i} style={{ fontSize: 13, lineHeight: 1.6, color: "var(--text-secondary)", margin: "0 0 10px" }}>
                      {para}
                    </p>
                  ))}
                  <div style={{ fontSize: 12.5, color: "var(--accent)", fontWeight: 500 }}>
                    Environment: {category.runtimeSummary}
                  </div>
                </div>

                <div className="ws-panel">
                  <h2 style={{ fontSize: 14.5, margin: "0 0 10px", color: "var(--text-primary)" }}>
                    Core Skills &amp; Roles
                  </h2>
                  <ul style={{ margin: "0 0 14px", paddingLeft: 18, color: "var(--text-secondary)", fontSize: 13, lineHeight: 1.7 }}>
                    {category.coreSkills.map((skill) => (
                      <li key={skill}>{skill}</li>
                    ))}
                  </ul>
                  <div className="skills-tag-row">
                    {category.targetRoles.map((role) => (
                      <span key={role} className="ws-pill">
                        {role}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Related Tracks */}
            {(related.length > 0 || category.studyCrossLinks.length > 0) && (
              <section aria-label="Related skills and academic foundations">
                <div className="ws-section-head">
                  <h2 className="ws-section-title">Related Tracks</h2>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {related.map((rel) => (
                    <Link key={rel.slug} href={`/skills/${rel.slug}`} className="ws-btn ws-btn-sm">
                      {rel.name} →
                    </Link>
                  ))}
                  {category.studyCrossLinks.map((link) => (
                    <a
                      key={link.label}
                      href={`${STUDY_SITE_URL}${link.path}`}
                      className="ws-btn ws-btn-sm"
                    >
                      {link.label} (Study ↗)
                    </a>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
