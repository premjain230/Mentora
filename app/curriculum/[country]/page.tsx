import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  constructStudyMetadata,
  createBreadcrumbsJsonLd,
  SHARED_JSONLD_GRAPH,
  STUDY_JSONLD_GRAPH,
  STUDY_SITE_URL,
} from "@/lib/seo";
import {
  findCountry,
  getIndexableCountryCodes,
  getTracksForCountry,
  isTrackIndexable,
} from "@/lib/learning/curriculum/catalog-utils";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";

interface CountryPageProps {
  params: { country: string };
}

export function generateStaticParams() {
  return getIndexableCountryCodes().map((country) => ({ country }));
}

export function generateMetadata({ params }: CountryPageProps) {
  const country = findCountry(params.country);
  if (!country) {
    return constructStudyMetadata({
      title: "Country Curriculum Not Found",
      description: "The requested country curriculum directory was not found.",
      path: `/curriculum/${params.country}`,
      noIndex: true,
    });
  }

  const tracks = getTracksForCountry(country.code).filter(isTrackIndexable);
  const path = `/curriculum/${country.code.toLowerCase()}`;

  return constructStudyMetadata({
    title: `${country.name} Curricula, Boards & Exam Syllabi (${tracks.length} Tracks)`,
    description: `Browse verified boards, grade levels, subjects, and chapter syllabi in ${country.name} including ${tracks
      .slice(0, 4)
      .map((t) => t.shortName || t.name)
      .join(", ")} on Learning Allied Study.`,
    path,
    noIndex: tracks.length === 0,
    keywords: [
      `${country.name} curriculum syllabus`,
      ...tracks.map((t) => `${t.name} syllabus`),
      "learning allied study",
    ],
  });
}

export default function CountryCurriculumPage({ params }: CountryPageProps) {
  const country = findCountry(params.country);
  if (!country) notFound();

  const tracks = getTracksForCountry(country.code).filter(isTrackIndexable);
  if (tracks.length === 0) notFound();

  const path = `/curriculum/${country.code.toLowerCase()}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      SHARED_JSONLD_GRAPH.organization,
      STUDY_JSONLD_GRAPH.website,
      {
        "@type": "CollectionPage",
        "@id": `${STUDY_SITE_URL}${path}#webpage`,
        url: `${STUDY_SITE_URL}${path}`,
        name: `${country.name} Curricula & Syllabi — Learning Allied Study`,
        description: `Verified boards, grade levels, and subjects in ${country.name}.`,
        isPartOf: { "@id": `${STUDY_SITE_URL}/#website` },
        breadcrumb: createBreadcrumbsJsonLd(
          [
            { name: "Home", path: "/" },
            { name: "Curricula", path: "/curriculum" },
            { name: country.name, path },
          ],
          STUDY_SITE_URL
        ),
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
                <li aria-current="page">{country.name}</li>
              </ol>
            </nav>
          </div>
        </div>

        <section className="ui-section how-hero">
          <div className="wrap">
            <div style={{ maxWidth: "860px", margin: "0 auto", textAlign: "center" }}>
              <p className="ui-eyebrow">
                {country.flagEmoji} {country.region} · Official Curriculum Directory
              </p>
              <h1 className="how-title" style={{ fontSize: "2.35rem", lineHeight: 1.2, margin: "0 0 14px" }}>
                {country.name} Boards, Classes &amp; Exam Pathways
              </h1>
              <p
                className="how-subtitle"
                style={{ fontSize: "1.05rem", color: "var(--text-secondary)", lineHeight: 1.65 }}
              >
                Explore {tracks.length} verified curriculum tracks, grade levels, and complete
                subject-by-subject chapter breakdowns tailored to {country.name}.
              </p>
            </div>
          </div>
        </section>

        <section className="ui-section" style={{ padding: "24px 0 64px" }}>
          <div className="wrap" style={{ maxWidth: "960px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
              {tracks.map((track) => {
                const trackHref = `/curriculum/${country.code.toLowerCase()}/${track.id.toLowerCase()}`;
                return (
                  <article
                    key={track.id}
                    style={{
                      padding: "24px",
                      borderRadius: "16px",
                      background: "var(--bg-card)",
                      border: "1px solid var(--border)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        flexWrap: "wrap",
                        gap: "12px",
                        marginBottom: "10px",
                      }}
                    >
                      <div>
                        <span
                          style={{
                            fontSize: "0.78rem",
                            color: "var(--text-secondary)",
                            textTransform: "uppercase",
                            fontWeight: 600,
                          }}
                        >
                          {track.authorityType?.replace(/_/g, " ") || "curriculum track"} ·{" "}
                          {track.academicYear || "2026-2027"}
                        </span>
                        <h2 style={{ margin: "4px 0 0", fontSize: "1.4rem", color: "var(--text-primary)" }}>
                          <Link href={trackHref} style={{ color: "inherit", textDecoration: "none" }}>
                            {track.name}
                          </Link>
                        </h2>
                      </div>
                      <Link href={trackHref} className="btn btn-primary">
                        Inspect Full Syllabus →
                      </Link>
                    </div>

                    {track.description && (
                      <p style={{ margin: "0 0 14px", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                        {track.description}
                      </p>
                    )}

                    {(track.subjects || []).length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                        {(track.subjects || []).map((sub) => (
                          <Link
                            key={sub.id}
                            href={`${trackHref}/${sub.id.toLowerCase()}`}
                            style={{
                              fontSize: "0.84rem",
                              padding: "6px 12px",
                              borderRadius: "8px",
                              background: "var(--bg-elevated)",
                              border: "1px solid var(--border)",
                              color: "var(--text-primary)",
                              textDecoration: "none",
                            }}
                          >
                            {sub.name}
                            {sub.gradeLevel ? ` (${sub.gradeLevel})` : ""}
                          </Link>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <PublicFooter variant="study" />
    </>
  );
}
