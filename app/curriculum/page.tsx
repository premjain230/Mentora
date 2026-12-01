import React from "react";
import Link from "next/link";
import {
  constructStudyMetadata,
  createBreadcrumbsJsonLd,
  SHARED_JSONLD_GRAPH,
  STUDY_JSONLD_GRAPH,
  STUDY_SITE_URL,
} from "@/lib/seo";
import {
  getAllCountries,
  getTracksForCountry,
  isTrackIndexable,
} from "@/lib/learning/curriculum/catalog-utils";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";

export const metadata = constructStudyMetadata({
  title: "Global Curricula, Boards & Syllabi Directory",
  description:
    "Explore verified school boards, national curricula, competitive exams, classes, and subject syllabi across 15 countries and international programs on Learning Allied Study.",
  path: "/curriculum",
  keywords: [
    "global curricula directory",
    "cbse jee neet syllabus",
    "ap sat gcse a levels syllabus",
    "country curriculum boards",
    "learning allied study curriculum",
  ],
});

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    SHARED_JSONLD_GRAPH.organization,
    STUDY_JSONLD_GRAPH.website,
    {
      "@type": "CollectionPage",
      "@id": `${STUDY_SITE_URL}/curriculum#webpage`,
      url: `${STUDY_SITE_URL}/curriculum`,
      name: "Global Curricula, Boards & Syllabi Directory — Learning Allied Study",
      description:
        "Browse verified national curricula, state boards, competitive exam tracks, grade levels, subjects, and chapter syllabi.",
      isPartOf: { "@id": `${STUDY_SITE_URL}/#website` },
      inLanguage: "en",
      breadcrumb: createBreadcrumbsJsonLd(
        [
          { name: "Home", path: "/" },
          { name: "Curriculum Directory", path: "/curriculum" },
        ],
        STUDY_SITE_URL
      ),
    },
  ],
};

export default function CurriculumDirectoryPage() {
  const countries = getAllCountries()
    .map((country) => {
      const tracks = getTracksForCountry(country.code).filter(isTrackIndexable);
      return { country, tracks };
    })
    .filter((entry) => entry.tracks.length > 0);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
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
                <li aria-current="page">Curricula</li>
              </ol>
            </nav>
          </div>
        </div>

        <section className="ui-section how-hero">
          <div className="wrap">
            <div style={{ maxWidth: "860px", margin: "0 auto", textAlign: "center" }}>
              <p className="ui-eyebrow">Global Syllabus Directory</p>
              <h1 className="how-title" style={{ fontSize: "2.4rem", lineHeight: 1.2, margin: "0 0 16px" }}>
                Verified Curricula Across 15+ Countries &amp; International Boards
              </h1>
              <p
                className="how-subtitle"
                style={{ fontSize: "1.08rem", color: "var(--text-secondary)", lineHeight: 1.65 }}
              >
                Select your country, examination board, class level, and subject to inspect
                structured chapters and launch Socratic practice on Learning Allied Study.
              </p>
            </div>
          </div>
        </section>

        <section className="ui-section" style={{ padding: "24px 0 64px" }}>
          <div className="wrap" style={{ maxWidth: "1020px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "28px" }}>
              {countries.map(({ country, tracks }) => (
                <section
                  key={country.code}
                  aria-labelledby={`country-${country.code.toLowerCase()}`}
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
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "12px",
                      marginBottom: "16px",
                    }}
                  >
                    <div>
                      <span
                        style={{
                          fontSize: "0.78rem",
                          color: "var(--text-secondary)",
                          textTransform: "uppercase",
                          letterSpacing: "0.06em",
                          fontWeight: 600,
                        }}
                      >
                        {country.region}
                      </span>
                      <h2
                        id={`country-${country.code.toLowerCase()}`}
                        style={{ margin: "4px 0 0", fontSize: "1.45rem", color: "var(--text-primary)" }}
                      >
                        <Link
                          href={`/curriculum/${country.code.toLowerCase()}`}
                          style={{ color: "inherit", textDecoration: "none" }}
                        >
                          {country.flagEmoji} {country.name}
                        </Link>
                      </h2>
                    </div>

                    <Link
                      href={`/curriculum/${country.code.toLowerCase()}`}
                      className="btn btn-secondary"
                    >
                      View {country.name} Curricula →
                    </Link>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
                      gap: "12px",
                    }}
                  >
                    {tracks.map((track) => {
                      const trackPath = `/curriculum/${country.code.toLowerCase()}/${track.id.toLowerCase()}`;
                      return (
                        <Link
                          key={track.id}
                          href={trackPath}
                          style={{
                            display: "block",
                            padding: "14px 16px",
                            borderRadius: "12px",
                            background: "var(--bg-elevated)",
                            border: "1px solid var(--border)",
                            textDecoration: "none",
                          }}
                        >
                          <div
                            style={{
                              fontSize: "0.98rem",
                              fontWeight: 700,
                              color: "var(--text-primary)",
                              marginBottom: "6px",
                            }}
                          >
                            {track.name}
                          </div>
                          <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                            {(track.grades || []).length} grade levels · {(track.subjects || []).length} subjects
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </section>
      </main>

      <PublicFooter variant="study" />
    </>
  );
}
