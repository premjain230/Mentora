import React from "react";
import Link from "next/link";
import { constructStudyMetadata, createFaqJsonLd, STUDY_SITE_URL } from "../../lib/seo";
import { PublicNavbar } from "../../components/PublicNavbar";
import { PublicFooter } from "../../components/PublicFooter";
import { CrossOriginLink } from "../../components/CrossOriginLink";
import { FaqAccordion } from "../../components/FaqAccordion";

export const metadata = constructStudyMetadata({
  title: "Maharashtra State Board (SSC & HSC)",
  description:
    "Free Maharashtra State Board (MSBSHSE) study hub for Class 10 SSC & Class 12 HSC. Balbharati-aligned notes, practice quizzes, solutions & AI tutor.",
  path: "/maharashtra-board",
  keywords: [
    "maharashtra state board",
    "maharashtra ssc board",
    "maha ssc",
    "maharashtra hsc board",
    "msbshse",
    "balbharati solutions",
    "maharashtra state board books solutions",
  ],
});

const FAQ_ITEMS = [
  {
    q: "Does Learning Allied follow the Maharashtra State Board (MSBSHSE) Balbharati syllabus?",
    a: "Yes. All concepts, definitions, numericals, and practice quizzes for Class 10 SSC and Class 12 HSC are aligned with official Maharashtra State Board (MSBSHSE) Balbharati textbooks and marking schemes.",
  },
  {
    q: "Which subjects are covered for Maharashtra SSC Board (Class 10)?",
    a: "Learning Allied covers Science & Technology Part 1 and Part 2, Mathematics Part 1 (Algebra), Mathematics Part 2 (Geometry), and Social Sciences with step-by-step Socratic AI explanations.",
  },
  {
    q: "Can Class 12 HSC students use this for MHT-CET preparation as well?",
    a: "Yes. Class 12 HSC Physics, Chemistry, Mathematics & Statistics, and Biology chapters include both descriptive board-pattern practice and objective MCQ drills tailored for MHT-CET.",
  },
  {
    q: "Is the Maharashtra State Board study hub free?",
    a: "Yes. You can start free with chapter roadmaps, diagnostic quizzes, and Socratic AI tutoring without a credit card.",
  },
];

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "name": "Maharashtra State Board (SSC & HSC) — Learning Allied Study",
      "description":
        "Free Maharashtra State Board (MSBSHSE) study resources, Balbharati-aligned practice quizzes, and AI tutoring for Class 10 SSC and Class 12 HSC.",
      "url": `${STUDY_SITE_URL}/maharashtra-board`,
      "breadcrumb": {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": `${STUDY_SITE_URL}/` },
          { "@type": "ListItem", "position": 2, "name": "Maharashtra Board", "item": `${STUDY_SITE_URL}/maharashtra-board` },
        ],
      },
    },
    {
      "@type": "Course",
      "name": "Maharashtra State Board (MSBSHSE) SSC & HSC",
      "description":
        "Free Maharashtra State Board of Secondary and Higher Secondary Education study resources, practice quizzes and AI tutoring for Classes 9–12 across Science, Mathematics, Physics, Chemistry and Biology streams.",
      "provider": { "@type": "Organization", "name": "Learning Allied", "url": `${STUDY_SITE_URL}/` },
      "audience": { "@type": "EducationalAudience", "educationalLevel": "Secondary" },
      "educationalLevel": "Class 9 to Class 12",
      "courseCode": "MSBSHSE",
      "url": `${STUDY_SITE_URL}/maharashtra-board`,
      "offers": { "@type": "Offer", "category": "Free", "price": "0", "priceCurrency": "INR" },
      "hasCourseInstance": { "@type": "CourseInstance", "courseMode": "online", "courseWorkload": "PT2H" },
    },
    createFaqJsonLd(FAQ_ITEMS),
  ],
};

const PROGRAMS = [
  {
    grade: "Class 10 SSC",
    title: "SSC State Board Examination",
    desc: "Science & Technology Part 1 & 2, Mathematics Part 1 (Algebra) & Part 2 (Geometry), and Social Sciences with Balbharati question patterns.",
  },
  {
    grade: "Class 12 HSC",
    title: "HSC Senior Secondary Science",
    desc: "Physics, Chemistry, Mathematics & Statistics, and Biology strictly adhering to Maharashtra State Board textbooks and board evaluation schemes.",
  },
  {
    grade: "MHT-CET Bridge",
    title: "Objective Entrance Practice",
    desc: "Master multiple-choice applications of state board theorems that frequently appear in MHT-CET engineering and pharmacy entrance exams.",
  },
];

export default function MaharashtraBoardPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <PublicNavbar variant="study" />

      <main id="main" className="editorial-page">
        {/* Hero */}
        <section className="page-hero">
          <div className="wrap">
            <p className="ui-eyebrow">State Board Track</p>
            <h1 className="ui-display page-hero-title">
              Maharashtra State Board (SSC &amp; HSC)
            </h1>
            <p className="ui-lede page-hero-lede">
              Balbharati textbook-aligned learning for Class 10 (SSC) and Class 12 (HSC) state board exams. Clarify numericals, definitions, theorems, and end-of-chapter exercises with patient AI assistance.
            </p>
            <div className="page-hero-actions">
              <CrossOriginLink product="main" path="/signup" className="btn btn-primary btn-lg">
                Start state board prep free
              </CrossOriginLink>
              <CrossOriginLink product="main" path="/login" className="btn btn-secondary btn-lg">
                Student login
              </CrossOriginLink>
            </div>
          </div>
        </section>

        {/* Programs */}
        <section className="ui-section">
          <div className="wrap">
            <div className="ui-section-head">
              <p className="ui-eyebrow">Curricula</p>
              <h2 className="ui-display ui-section-title">
                Targeting Class 10 SSC &amp; Class 12 HSC
              </h2>
              <p className="ui-lede ui-section-lede">
                Tailored for the exact format, terminology, and marking schemes of the Maharashtra State Board.
              </p>
            </div>

            <div className="curriculum-highlights-grid">
              {PROGRAMS.map((c, i) => (
                <div key={i} className="curriculum-highlight-card">
                  <span className="syllabus-badge">{c.grade}</span>
                  <h3>{c.title}</h3>
                  <p>{c.desc}</p>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 28, display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Link href="/curriculum/in/in_maharashtra" className="btn btn-secondary">
                Explore Full MSBSHSE Curriculum
              </Link>
              <Link href="/study-tools-maharashtra-board" className="btn btn-secondary">
                Maharashtra Board Study Tools
              </Link>
              <Link href="/ai-study-tools-india" className="btn btn-secondary">
                AI Study Tools for India
              </Link>
            </div>
          </div>
        </section>

        {/* Subject Coverage */}
        <section className="ui-section editorial-divider">
          <div className="wrap">
            <div className="ui-section-head">
              <p className="ui-eyebrow">Balbharati Syllabus Coverage</p>
              <h2 className="ui-display ui-section-title">
                SSC (Class 10) &amp; HSC (Class 12) Subjects Covered
              </h2>
              <p className="ui-lede ui-section-lede">
                Every chapter roadmap follows official Maharashtra State Board of Secondary &amp; Higher Secondary Education (MSBSHSE) textbooks, definitions, and board paper patterns.
              </p>
            </div>

            <div className="curriculum-highlights-grid">
              <div className="curriculum-highlight-card">
                <span className="syllabus-badge">Maha SSC · Class 10</span>
                <h3>Science &amp; Technology (Part 1 &amp; 2)</h3>
                <p>Gravitation, Periodic Classification, Chemical Reactions, Refraction, Life Processes, and Heredity with step-by-step Balbharati exercise practice.</p>
              </div>
              <div className="curriculum-highlight-card">
                <span className="syllabus-badge">Maha SSC · Class 10</span>
                <h3>Mathematics (Algebra &amp; Geometry)</h3>
                <p>Linear Equations, Quadratic Equations, Arithmetic Progression, Similarity, Pythagoras Theorem, and Trigonometry with Socratic hint-based solving.</p>
              </div>
              <div className="curriculum-highlight-card">
                <span className="syllabus-badge">Maha HSC · Class 12</span>
                <h3>HSC Physics, Chemistry, Math &amp; Biology</h3>
                <p>Rotational Dynamics, Thermodynamics, Electrochemistry, Calculus, and Genetics aligned for both HSC board scoring and MHT-CET MCQs.</p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="ui-section">
          <div className="wrap">
            <div className="ui-section-head">
              <p className="ui-eyebrow">FAQ</p>
              <h2 className="ui-display ui-section-title">
                Maharashtra State Board Questions
              </h2>
            </div>
            <FaqAccordion items={FAQ_ITEMS} />
          </div>
        </section>

        {/* CTA */}
        <section className="ui-section">
          <div className="wrap">
            <div className="ui-panel home-cta">
              <h2>Study Maharashtra Board with AI</h2>
              <p>
                Begin testing your recall with Balbharati-aligned quizzes and Socratic tutor explanations.
              </p>
              <div className="hero-actions">
                <CrossOriginLink product="main" path="/signup" className="btn btn-primary btn-lg">
                  Get started free
                </CrossOriginLink>
                <CrossOriginLink product="main" path="/login" className="btn btn-secondary btn-lg">
                  Student login
                </CrossOriginLink>
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter variant="study" />
    </>
  );
}
