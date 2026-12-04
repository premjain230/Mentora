import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  constructStudyMetadata,
  createBreadcrumbsJsonLd,
  createCourseJsonLd,
  SHARED_JSONLD_GRAPH,
  STUDY_JSONLD_GRAPH,
  STUDY_SITE_URL,
} from "@/lib/seo";
import {
  findSubject,
  getAllTracks,
  isSubjectIndexable,
} from "@/lib/learning/curriculum/catalog-utils";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";

interface SubjectPageProps {
  params: {
    country: string;
    track: string;
    subject: string;
  };
}

export function generateStaticParams() {
  const params: { country: string; track: string; subject: string }[] = [];
  for (const track of getAllTracks()) {
    if (!track.countryCode || !track.id) continue;
    for (const sub of track.subjects || []) {
      if (sub.id) {
        params.push({
          country: track.countryCode.toLowerCase(),
          track: track.id.toLowerCase(),
          subject: sub.id.toLowerCase(),
        });
      }
    }
  }
  return params;
}

export function generateMetadata({ params }: SubjectPageProps) {
  const match = findSubject(params.country, params.track, params.subject);
  if (!match) {
    return constructStudyMetadata({
      title: "Subject Syllabus Not Found",
      description: "The requested curriculum subject syllabus was not found.",
      path: `/curriculum/${params.country}/${params.track}/${params.subject}`,
      noIndex: true,
    });
  }

  const { country, track, subject } = match;
  const path = `/curriculum/${country.code.toLowerCase()}/${track.id.toLowerCase()}/${subject.id.toLowerCase()}`;
  const indexable = isSubjectIndexable(track, subject);
  const chapterCount = subject.chapters?.length || 0;

  return constructStudyMetadata({
    title: `${subject.name} (${track.shortName || track.name}) Syllabus & Topics${
      subject.gradeLevel ? ` — ${subject.gradeLevel}` : ""
    }`,
    description:
      subject.description ||
      `Explore ${chapterCount} structured ${subject.name} chapters and topics for ${track.name} (${country.name}) with Socratic AI tutoring and active recall quizzes.`,
    path,
    noIndex: !indexable,
    keywords: [
      `${subject.name} ${track.shortName || track.name} syllabus`,
      `${track.name} ${subject.name} chapters`,
      `${country.name} ${subject.name} study guide`,
      "learning allied study",
    ],
  });
}

export default function CurriculumSubjectPage({ params }: SubjectPageProps) {
  const match = findSubject(params.country, params.track, params.subject);
  if (!match) notFound();

  const { country, track, subject } = match;
  const countryPath = `/curriculum/${country.code.toLowerCase()}`;
  const trackPath = `${countryPath}/${track.id.toLowerCase()}`;
  const path = `${trackPath}/${subject.id.toLowerCase()}`;

  const gradesMap = new Map(
    (track.grades || []).map((g) => [g.id, g.shortLabel || g.label])
  );
  const chapters = subject.chapters || [];

  // Group chapters cleanly by grade if gradeIds exist, preserving curriculum order
  const gradeBuckets: { gradeLabel: string; items: typeof chapters }[] = [];
  const gradeGroups = new Map<string, typeof chapters>();
  for (const ch of chapters) {
    const key =
      ch.gradeIds && ch.gradeIds.length > 0
        ? ch.gradeIds.map((gid) => gradesMap.get(gid) || `Level ${gid}`).join(" · ")
        : subject.gradeLevel || "Core Syllabus Units";
    if (!gradeGroups.has(key)) gradeGroups.set(key, []);
    gradeGroups.get(key)!.push(ch);
  }
  gradeGroups.forEach((items, gradeLabel) => {
    gradeBuckets.push({ gradeLabel, items });
  });

  const siblingSubjects = (track.subjects || []).filter(
    (s) => s.id.toLowerCase() !== subject.id.toLowerCase()
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      SHARED_JSONLD_GRAPH.organization,
      STUDY_JSONLD_GRAPH.website,
      createBreadcrumbsJsonLd(
        [
          { name: "Home", path: "/" },
          { name: "Curricula", path: "/curriculum" },
          { name: country.name, path: countryPath },
          { name: track.shortName || track.name, path: trackPath },
          { name: subject.name, path },
        ],
        STUDY_SITE_URL
      ),
      createCourseJsonLd({
        name: `${subject.name} — ${track.name}`,
        description:
          subject.description ||
          `${subject.name} chapters and concepts for ${track.name} in ${country.name}.`,
        path,
        provider: track.name,
        educationalCredentialAwarded: subject.gradeLevel || track.shortName || track.name,
        academicYear: track.academicYear || "2026-2027",
      }),
      {
        "@type": "LearningResource",
        "@id": `${STUDY_SITE_URL}${path}#resource`,
        name: `${subject.name} Chapters & Topics (${track.shortName || track.name})`,
        description: subject.description || `Full topic breakdown for ${subject.name}.`,
        educationalLevel: subject.gradeLevel || "Secondary & High School",
        learningResourceType: "Syllabus & Study Guide",
        url: `${STUDY_SITE_URL}${path}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PublicNavbar variant="study" />

      <main id="main" className="how-it-works-page">
        <div className="seo-breadcrumb-bar">
          <div className="wrap">
            <nav aria-label="Breadcrumb">
              <ol className="seo-breadcrumbs">
                <li>
                  <Link href="/">Study Home</Link>
                </li>
                <li aria-hidden="true">/</li>
                <li>
                  <Link href="/curriculum">Curricula</Link>
                </li>
                <li aria-hidden="true">/</li>
                <li>
                  <Link href={countryPath}>{country.name}</Link>
                </li>
                <li aria-hidden="true">/</li>
                <li>
                  <Link href={trackPath}>{track.shortName || track.name}</Link>
                </li>
                <li aria-hidden="true">/</li>
                <li aria-current="page">{subject.name}</li>
              </ol>
            </nav>
          </div>
        </div>

        <section className="ui-section how-hero">
          <div className="wrap">
            <div style={{ maxWidth: "860px", margin: "0 auto", textAlign: "center" }}>
              <p className="ui-eyebrow">
                {country.flagEmoji} {country.name} · {track.name}
              </p>
              <h1 className="how-title" style={{ fontSize: "2.35rem", lineHeight: 1.2, margin: "0 0 14px" }}>
                {subject.name} Syllabus, Classes &amp; Topics
              </h1>
              <p
                className="how-subtitle"
                style={{ fontSize: "1.06rem", color: "var(--text-secondary)", lineHeight: 1.65 }}
              >
                {subject.description ||
                  `Verified ${subject.name} syllabus for ${track.name} (${
                    track.academicYear || "2026-2027"
                  }).`}
              </p>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "10px",
                  justifyContent: "center",
                  marginTop: "18px",
                }}
              >
                {subject.gradeLevel && (
                  <span
                    style={{
                      fontSize: "0.84rem",
                      padding: "5px 12px",
                      borderRadius: "8px",
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {track.hierarchyTerminology?.gradeLabel || "Class / Level"}: {subject.gradeLevel}
                  </span>
                )}
                <span
                  style={{
                    fontSize: "0.84rem",
                    padding: "5px 12px",
                    borderRadius: "8px",
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border)",
                    color: "var(--text-primary)",
                  }}
                >
                  {chapters.length} {track.hierarchyTerminology?.chapterLabel || "Chapters"} &amp; Topics
                </span>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: "12px",
                  justifyContent: "center",
                  flexWrap: "wrap",
                  marginTop: "24px",
                }}
              >
                <Link href="/signup" className="btn btn-primary btn-lg">
                  Start Learning {subject.name} Free →
                </Link>
                <Link href={trackPath} className="btn btn-secondary btn-lg">
                  Back to {track.shortName || track.name}
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="ui-section" style={{ padding: "28px 0 60px" }}>
          <div className="wrap" style={{ maxWidth: "880px" }}>
            <h2 style={{ fontSize: "1.75rem", color: "var(--text-primary)", marginBottom: "20px" }}>
              {subject.name} {track.hierarchyTerminology?.chapterLabel || "Chapters"} by{" "}
              {track.hierarchyTerminology?.gradeLabel || "Grade / Level"}
            </h2>

            <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
              {gradeBuckets.map((bucket) => (
                <section
                  key={bucket.gradeLabel}
                  style={{
                    padding: "24px",
                    borderRadius: "16px",
                    background: "var(--bg-card)",
                    border: "1px solid var(--border)",
                  }}
                >
                  <h3 style={{ margin: "0 0 14px", fontSize: "1.25rem", color: "var(--text-primary)" }}>
                    {bucket.gradeLabel} ({bucket.items.length} topics)
                  </h3>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
                      gap: "10px",
                    }}
                  >
                    {bucket.items.map((ch, idx) => (
                      <div
                        key={ch.id}
                        id={ch.id}
                        style={{
                          padding: "12px 14px",
                          borderRadius: "10px",
                          background: "var(--bg-elevated)",
                          border: "1px solid var(--border)",
                        }}
                      >
                        <div
                          style={{
                            fontSize: "0.74rem",
                            color: "var(--text-secondary)",
                            fontWeight: 600,
                            marginBottom: "4px",
                          }}
                        >
                          Topic {String(idx + 1).padStart(2, "0")}
                        </div>
                        <div style={{ fontSize: "0.94rem", fontWeight: 600, color: "var(--text-primary)" }}>
                          {ch.title}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>

            {siblingSubjects.length > 0 && (
              <div style={{ marginTop: "36px" }}>
                <h2 style={{ fontSize: "1.35rem", color: "var(--text-primary)", marginBottom: "14px" }}>
                  More Subjects in {track.name}
                </h2>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                  {siblingSubjects.map((sib) => (
                    <Link
                      key={sib.id}
                      href={`${trackPath}/${sib.id.toLowerCase()}`}
                      style={{
                        padding: "8px 14px",
                        borderRadius: "10px",
                        background: "var(--bg-card)",
                        border: "1px solid var(--border)",
                        color: "var(--text-primary)",
                        textDecoration: "none",
                        fontSize: "0.9rem",
                      }}
                    >
                      {sib.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div
              style={{
                marginTop: "36px",
                padding: "22px 24px",
                borderRadius: "16px",
                background: "var(--bg-card)",
                border: "1px solid var(--border)",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "16px",
              }}
            >
              <div>
                <div style={{ fontSize: "0.78rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--accent)", marginBottom: 6 }}>
                  Hands-On Practice · Learning Allied Skills
                </div>
                <h2 style={{ fontSize: "1.2rem", margin: "0 0 6px", color: "var(--text-primary)" }}>
                  Turn {subject.name} theory into practical coding &amp; AI skills
                </h2>
                <p style={{ margin: 0, fontSize: "0.92rem", color: "var(--text-secondary)", maxWidth: 560 }}>
                  Explore interactive Python, Web Development, Data Science, and AI labs with a Socratic AI mentor on learningallied.world/skills.
                </p>
              </div>
              <a
                href="https://www.learningallied.world/skills"
                className="btn btn-secondary"
              >
                Explore Practical Skills ↗
              </a>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter variant="study" />
    </>
  );
}
