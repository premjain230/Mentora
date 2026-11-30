import type { Metadata } from "next";
import Link from "next/link";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { constructMetadata, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = constructMetadata({
  title: "Learning Allied Study — Exam Prep, Arena & Socratic AI Tutor",
  description:
    "Dedicated academic education platform for JEE, NEET, and Board exams with a 24/7 Socratic AI tutor, Concept Mastery Arena, Learning Hub, and Spaced Review.",
  path: "/study-overview",
});

const STUDY_PILLARS = [
  {
    title: "Socratic AI Tutor",
    description:
      "Step-by-step guided problem solving across Physics, Chemistry, and Mathematics without giving away shortcuts too early.",
    href: "/study/tutor",
    cta: "Open AI Tutor",
  },
  {
    title: "Concept Mastery Arena",
    description:
      "Conquer chapter-by-chapter boss challenges, earn mastery XP, and pinpoint weak concepts before exam day.",
    href: "/arena",
    cta: "Enter Arena",
  },
  {
    title: "Learning Hub",
    description:
      "Structured syllabus navigator for NCERT, JEE, and NEET chapters with topic notes, formulas, and practice checkpoints.",
    href: "/learning-hub",
    cta: "Browse Syllabus",
  },
  {
    title: "Study Planner & Spaced Review",
    description:
      "Adaptive study schedules paired with FSRS-style spaced repetition reviews so high-yield concepts stay fresh.",
    href: "/planner",
    cta: "Open Study Planner",
  },
];

export default function StudyOverviewPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Learning Allied Study",
    url: `${SITE_URL}/study-overview`,
    description:
      "Dedicated structured academic preparation platform for JEE, NEET, and Board examinations.",
    isPartOf: { "@id": `${SITE_URL}/#website` },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PublicNavbar />
      <main
        style={{
          minHeight: "calc(100vh - 160px)",
          padding: "5rem 1.5rem 4rem",
          maxWidth: "1120px",
          margin: "0 auto",
        }}
      >
        <section style={{ maxWidth: "760px", marginBottom: "3rem" }}>
          <span className="ws-pill ws-pill-accent" style={{ marginBottom: "1rem" }}>
            Learning Allied Study • Dedicated Education Platform
          </span>
          <h1
            style={{
              fontFamily: "var(--font-display, var(--font-sans))",
              fontSize: "clamp(2.1rem, 4.2vw, 3.25rem)",
              lineHeight: 1.1,
              letterSpacing: "-0.025em",
              margin: "0 0 1rem",
              color: "var(--text-primary)",
            }}
          >
            Focused exam mastery for JEE, NEET & Board students
          </h1>
          <p
            style={{
              fontSize: "1.08rem",
              lineHeight: 1.65,
              color: "var(--text-secondary)",
              margin: "0 0 1.75rem",
            }}
          >
            Learning Allied Study is our specialized academic preparation environment — preserving
            your syllabus progress, Concept Mastery Arena battles, adaptive quizzes, spaced reviews,
            and Socratic AI tutoring in one distraction-free study experience.
          </p>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
            <Link href="/study" className="ws-btn ws-btn-primary">
              Launch Study Dashboard →
            </Link>
            <Link href="/signup?product=study" className="ws-btn">
              Start Free Student Account
            </Link>
            <Link href="/home" className="ws-btn ws-btn-ghost">
              Go to Universal Workspace →
            </Link>
          </div>
        </section>

        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: "1rem",
            marginBottom: "3rem",
          }}
        >
          {STUDY_PILLARS.map((item) => (
            <article key={item.title} className="ws-panel" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "1rem" }}>
              <div>
                <h2 style={{ fontSize: "1.1rem", margin: "0 0 0.5rem", color: "var(--text-primary)" }}>
                  {item.title}
                </h2>
                <p style={{ margin: 0, fontSize: "0.92rem", lineHeight: 1.6, color: "var(--text-secondary)" }}>
                  {item.description}
                </p>
              </div>
              <div>
                <Link href={item.href} className="ws-btn ws-btn-sm">
                  {item.cta} →
                </Link>
              </div>
            </article>
          ))}
        </section>

        <section
          className="ws-panel"
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "1rem",
          }}
        >
          <div style={{ maxWidth: "640px" }}>
            <h2 style={{ fontSize: "1.15rem", margin: "0 0 0.35rem", color: "var(--text-primary)" }}>
              Looking for Deep Research, Strategic Planning & Universal AI?
            </h2>
            <p style={{ margin: 0, fontSize: "0.92rem", color: "var(--text-secondary)", lineHeight: 1.55 }}>
              The main Learning Allied platform brings together project-based Research with verified
              sources, structured Planning, General AI Chat, and a central Knowledge Library.
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap" }}>
            <Link href="/login" className="ws-btn">
              Log in
            </Link>
            <Link href="/" className="ws-btn ws-btn-primary">
              Explore Learning Allied
            </Link>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
