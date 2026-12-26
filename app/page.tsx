import React from "react";
import Link from "next/link";
import { constructMetadata, SITE_URL, SHARED_JSONLD_GRAPH } from "../lib/seo";
import { PublicNavbar } from "../components/PublicNavbar";
import { PublicFooter } from "../components/PublicFooter";
import {
  HeroInteractiveStage,
  CapabilityLoopSection,
} from "../components/landing/LandingShowcase";
import "@/css/landing-sky.css";

export const metadata = constructMetadata({
  title: "Learning Allied — Learn, Think, Practice & Turn Knowledge into Capabilities",
  description:
    "Learning Allied brings together a visual thinking Notebook, structured Courses, Mental Model Builder, Live Practice, and context-aware AI — so knowledge turns into real capabilities.",
  path: "/",
});

const FEATURES = [
  {
    tag: "Visual Thinking · /notebook",
    title: "Think Visually in Your Notebook",
    desc: "Write notes, map concepts, connect flowcharts, and collaborate with context-aware AI. Turn any outline into a tracked plan with one click.",
    href: "/notebook",
    cta: "Open Notebook →",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
        <path d="M8 7h8M8 11h6" />
      </svg>
    ),
  },
  {
    tag: "Expanding Catalog · /course",
    title: "Courses Built for Real Mastery",
    desc: "Interactive courses with prior-knowledge onboarding, hands-on Code Studio, and real assignments — starting with Python, AI, and Web, with more courses added continuously.",
    href: "/course",
    cta: "Explore Courses →",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M22 10v6M2 10l10-5 10 5-10 5-10-5Z" />
        <path d="M6 12v5c3 3 9 3 12 0v-5" />
      </svg>
    ),
  },
  {
    tag: "Build Studio · /build",
    title: "Build Real Apps in Plain English",
    desc: "Turn ideas into live HTML/CSS/JS websites and apps inside Jarvis with instant live preview, iterative editing, and one-click export.",
    href: "/chat?mode=jarvis&build=1",
    cta: "Open Build Studio →",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="16 18 22 12 16 6" />
        <polyline points="8 6 2 12 8 18" />
        <line x1="14" y1="4" x2="10" y2="20" />
      </svg>
    ),
  },
  {
    tag: "AI Partner · /chat & /jarvis",
    title: "Context-Aware AI Chat & Jarvis",
    desc: "Switch between Turbo, Auto, and Request Review modes, pick Gemini, NVIDIA, or OpenAI models, and activate Study Mode, Focus Mode, or Deep Research anytime.",
    href: "/chat",
    cta: "Open AI Chat →",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
        <path d="M19 3v4M21 5h-4" />
      </svg>
    ),
  },
  {
    tag: "Practice & Models · /crucible",
    title: "Mental Models & Live Practice",
    desc: "Rehearse job interviews, technical rounds, pitches, vivas, and negotiations in Crucible — or trigger them naturally right inside Chat and Jarvis.",
    href: "/crucible",
    cta: "Start Live Practice →",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="22" />
      </svg>
    ),
  },
  {
    tag: "Proof & Peers · /profile & /collab",
    title: "Proof of Work & Shared Spaces",
    desc: "Track honest study hours, earn transparent certificates that separate prior knowledge from completed chapters, and build alongside friends in shared spaces.",
    href: "/collab",
    cta: "Explore Shared Spaces →",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
];

const COURSE_PILLS = [
  "Python",
  "Artificial Intelligence",
  "HTML",
  "CSS",
  "JavaScript",
  "React",
  "Java",
];

const INTEGRATIONS = [
  "Visual Notebook",
  "Courses",
  "Build Studio",
  "Mental Models",
  "Live Practice",
  "AI Chat & Jarvis",
  "Study Mode",
  "Proof of Work",
  "Shared Spaces",
];

const FAQ_ITEMS = [
  {
    q: "What makes Learning Allied different from a standalone chatbot?",
    a: "Learning Allied connects thinking, learning, practicing, and building in one place — your Notebook links directly to Plans, Courses feed Proof of Work certificates, Jarvis builds live previewable apps, and Live Practice lets you rehearse real scenarios.",
  },
  {
    q: "What courses are available, and are more coming?",
    a: "Yes. You can learn Python, Artificial Intelligence, HTML, CSS, JavaScript, React, and Java right now — with prior-knowledge onboarding so experienced learners skip what they already know. More courses are continuously being added across domains.",
  },
  {
    q: "How do Courses handle what I already know?",
    a: "When you enter a course track for the first time, we ask what you already know. You aren't forced to repeat beginner chapters — skipped chapters are transparently labeled as prior knowledge rather than completed coursework.",
  },
  {
    q: "Are Free and Pro limits transparent?",
    a: "Yes. Free includes $3.00/month in AI credits (300,000 tokens) and 10 MB Library storage. Pro includes $30.00/month in AI credits (3,000,000 tokens) and 50 MB Library storage. Every allowance is enforced server-side.",
  },
  {
    q: "Is Learning Allied free to start?",
    a: "Yes. Create a free account to start using Notebook, Courses, Build Studio, Study Tracking, AI Chat & Jarvis, Mental Models, and Live Practice immediately.",
  },
];

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    SHARED_JSONLD_GRAPH.organization,
    SHARED_JSONLD_GRAPH.founder,
    SHARED_JSONLD_GRAPH.website,
    SHARED_JSONLD_GRAPH.softwareApplication,
    {
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#faq`,
      mainEntity: FAQ_ITEMS.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <PublicNavbar variant="main" />

      <main id="main" className="sky-page">
        {/* ── HERO: Learn, Build, Think ─── */}
        <section className="sky-hero" aria-labelledby="hero-heading">
          <svg className="sky-cloud sky-cloud-left" viewBox="0 0 220 90" fill="none" aria-hidden="true">
            <path
              d="M35 72h150c18 0 30-11 30-26 0-14-10-25-24-26C184 8 171 2 156 2c-15 0-28 8-34 20-5-3-11-5-18-5-17 0-31 12-34 28C57 46 46 57 46 70"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth="1.8"
              strokeDasharray="5 5"
            />
          </svg>
          <svg className="sky-cloud sky-cloud-right" viewBox="0 0 240 100" fill="none" aria-hidden="true">
            <path
              d="M28 78h178c18 0 30-12 30-27 0-15-11-26-26-27C201 10 187 2 170 2c-18 0-34 10-41 24-6-3-13-5-21-5-19 0-34 13-37 30C56 52 43 64 43 78"
              stroke="rgba(255,255,255,0.85)"
              strokeWidth="1.8"
              strokeDasharray="5 5"
            />
          </svg>

          <div className="sky-wrap">
            <div className="sky-pill">
              <span className="la-live-dot" aria-hidden="true" />
              <span>Learn, Think &amp; Practice — all inside one connected workspace</span>
            </div>

            <h1 id="hero-heading" className="sky-title">
              Learn deeply.
              <br />
              Think clearly.
            </h1>

            <p className="sky-sub">
              Learning Allied brings together a visual thinking Notebook, structured courses, and
              context-aware AI — so knowledge turns into real capabilities.
            </p>

            <div className="sky-ctas">
              <Link href="/signup" className="sky-btn-primary">
                <span>Start Free →</span>
              </Link>
              <Link href="/course" className="sky-btn-secondary">
                <span>Explore Courses</span>
              </Link>
            </div>

            <div className="sky-caption">
              Free plan includes $3.00/mo AI credits &amp; 10 MB Library storage · No credit card required
            </div>

            {/* Interactive Tabbed Workspace Stage with Custom SVG Graphics */}
            <HeroInteractiveStage />
          </div>
        </section>

        {/* ── ECOSYSTEM STRIP ─────────────────────────────────────────────────── */}
        <section className="sky-strip" aria-label="Ecosystem integrations">
          <div className="sky-strip-inner">
            <div className="sky-strip-label">
              One ecosystem connecting learning, thinking &amp; real growth.
            </div>
            <div className="sky-strip-logos">
              {INTEGRATIONS.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
        </section>

        {/* ── THE SHIFT + INTERACTIVE LOOP ───────────────────────────────────── */}
        <section className="sky-shift" aria-label="The shift">
          <div className="sky-shift-wrap">
            <div className="sky-shift-eyebrow">The shift</div>
            <p className="sky-shift-headline">
              Most apps trap you in isolated tabs. Learning Allied connects the full loop.{" "}
              <span className="sky-shift-muted">
                Think in your Notebook, master Courses at your level, practice high-stakes moments
                live, build real projects with Jarvis, and prove what you can actually do.
              </span>
            </p>

            <CapabilityLoopSection />
          </div>
        </section>

        {/* ── COURSES CATALOG PREVIEW ────────────────────────────────────────── */}
        <section className="sky-section sky-section-alt" aria-label="Available courses">
          <div className="sky-wrap">
            <div className="la-course-band">
              <div className="la-course-copy">
                <div className="sky-accent-text" style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>
                  All Courses, One Place
                </div>
                <h2 style={{ fontSize: "clamp(26px, 3.6vw, 38px)", fontWeight: 800, letterSpacing: "-0.03em", margin: "0 0 10px" }}>
                  Courses that respect what you already know.
                </h2>
                <p className="sky-muted-copy" style={{ fontSize: 15.5, lineHeight: 1.6, margin: 0 }}>
                  Start right at your level with interactive lessons, hands-on practice, and real
                  projects. We&apos;re continuously adding more courses across new skills and domains.
                </p>
              </div>
              <div className="la-course-pills">
                {COURSE_PILLS.map((course) => (
                  <Link key={course} href="/course" className="la-course-pill">
                    {course}
                  </Link>
                ))}
                <Link href="/course" className="la-course-pill is-more">
                  + More courses coming soon
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ── FEATURE BENTO GRID ─────────────────────────────────────────────── */}
        <section id="workspace" className="sky-section">
          <div className="sky-wrap">
            <div style={{ maxWidth: 680 }}>
              <div className="sky-accent-text" style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>
                Everything Inside One Account
              </div>
              <h2 style={{ fontSize: "clamp(28px, 4vw, 42px)", fontWeight: 800, letterSpacing: "-0.03em", margin: "0 0 12px" }}>
                Built for deep learning, clear thinking, and steady progress.
              </h2>
              <p className="sky-muted-copy" style={{ fontSize: 16, lineHeight: 1.6, margin: 0 }}>
                From sketching mental models and taking interactive courses to practicing
                interviews, collaborating with friends, and turning ideas into real projects.
              </p>
            </div>

            <div className="sky-grid la-bento-features">
              {FEATURES.map((f) => (
                <Link key={f.title} href={f.href} className="sky-card la-feature-card">
                  <div>
                    <div className="la-feature-head">
                      <span className="la-feature-icon">{f.icon}</span>
                      <span className="sky-accent-text" style={{ fontSize: 11.5, fontWeight: 700 }}>
                        {f.tag}
                      </span>
                    </div>
                    <h3 style={{ fontSize: 18.5, fontWeight: 700, margin: "12px 0 8px" }}>
                      {f.title}
                    </h3>
                    <p className="sky-muted-copy" style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                      {f.desc}
                    </p>
                  </div>
                  <div className="sky-accent-text la-feature-cta">
                    {f.cta}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ── FAQ ────────────────────────────────────────────────────────────── */}
        <section id="faq" className="sky-section sky-section-alt">
          <div className="sky-wrap">
            <div style={{ maxWidth: 760, margin: "0 auto" }}>
              <h2 style={{ fontSize: "clamp(24px, 3vw, 34px)", fontWeight: 800, letterSpacing: "-0.02em", margin: "0 0 20px", textAlign: "center" }}>
                Frequently asked questions
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {FAQ_ITEMS.map((item) => (
                  <details
                    key={item.q}
                    className="sky-surface-card la-faq-item"
                  >
                    <summary style={{ fontWeight: 700, fontSize: 15, cursor: "pointer" }}>
                      {item.q}
                    </summary>
                    <p className="sky-muted-copy" style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.6 }}>
                      {item.a}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── FINAL CTA ──────────────────────────────────────────────────────── */}
        <section className="sky-section" style={{ textAlign: "center" }}>
          <div className="sky-wrap" style={{ maxWidth: 680 }}>
            <h2 style={{ fontSize: "clamp(30px, 4.5vw, 48px)", fontWeight: 800, letterSpacing: "-0.03em", margin: "0 0 12px" }}>
              Turn ideas and learning into real capabilities.
            </h2>
            <p className="sky-muted-copy" style={{ fontSize: 16, margin: "0 0 26px" }}>
              Start free with Notebook, Courses, Build Studio, Study Tracking, AI Chat &amp; Jarvis,
              Mental Models, and Live Practice.
            </p>
            <div className="sky-ctas">
              <Link href="/signup" className="sky-btn-primary">
                <span>Create Free Account →</span>
              </Link>
              <Link href="/course" className="sky-btn-secondary">
                <span>Browse Courses</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter variant="main" />
    </>
  );
}
