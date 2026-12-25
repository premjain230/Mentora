import React from "react";
import Link from "next/link";
import { constructMetadata, SITE_URL, SHARED_JSONLD_GRAPH } from "../lib/seo";
import { CrossOriginLink } from "../components/CrossOriginLink";
import { PublicNavbar } from "../components/PublicNavbar";
import { PublicFooter } from "../components/PublicFooter";
import { LandingChristmasTree } from "../components/SeasonalAtmosphere";
import "@/css/landing-sky.css";

export const metadata = constructMetadata({
  title: "Learning Allied — Learn, Think, Practice & Build Real Capabilities",
  description:
    "A connected learning and productivity ecosystem uniting Creative Notebook, structured Software Development Courses, Mental Model Builder, Live Practice, AI Chat & Jarvis, Plans, and Proof of Work.",
  path: "/",
});

const FEATURES = [
  {
    tag: "Creative Thinking · /notebook",
    title: "Think Visually in Your Notebook",
    desc: "Write notes, map concepts, connect flowcharts, and collaborate with context-aware AI. Turn outlines into tracked plans with one click.",
    href: "/notebook",
    cta: "Open Notebook →",
  },
  {
    tag: "Software Development · /course",
    title: "Structured Interactive Courses",
    desc: "Learn Python, AI, HTML, CSS, JavaScript, React, and Java with prior-knowledge onboarding, interactive Code Studio, and real-world assignments.",
    href: "/course",
    cta: "Explore Courses →",
  },
  {
    tag: "Mastery & Practice · /home",
    title: "Study Tracking, Mental Models & Practice",
    desc: "Track genuine study hours across courses, plans, and practice — paired with Mental Model Builder and Crucible live simulations.",
    href: "/home",
    cta: "Open Dashboard →",
  },
  {
    tag: "AI Thinking Partner · /chat & /jarvis",
    title: "Integrated AI Chat, Jarvis & Focus Mode",
    desc: "One distraction-free conversation space with integrated Notebook, Focus Mode timers, Mental Models, and source-grounded web research.",
    href: "/chat",
    cta: "Open AI Chat →",
  },
  {
    tag: "Verified Capabilities · /profile",
    title: "Proof of Work & Transparent Certificates",
    desc: "Showcase real completed projects, assignments, and course certificates that clearly distinguish completed chapters from prior knowledge.",
    href: "/signup",
    cta: "Create your account →",
  },
  {
    tag: "Collaboration · /collab & /friends",
    title: "Friends & Shared Learning Spaces",
    desc: "Work alongside peers in shared spaces with plans, notes, messages, and honest activity tracking.",
    href: "/collab",
    cta: "Open Shared Spaces →",
  },
];

const INTEGRATIONS = [
  "Notebook Canvas",
  "Courses",
  "Code Studio",
  "Mental Models",
  "Live Practice",
  "AI Chat & Jarvis",
  "Focus Mode",
  "Proof of Work",
  "Shared Spaces",
];

const FAQ_ITEMS = [
  {
    q: "What makes Learning Allied different from a standalone chatbot?",
    a: "Learning Allied connects thinking, structured learning, practice, and execution in one place — your Notebook links directly to Plans, Courses feed Proof of Work certificates, and AI Chat and Jarvis include Focus Mode, Notebook, Mental Models, and Live Practice.",
  },
  {
    q: "How do Courses handle what I already know?",
    a: "When you enter Software Development for the first time, we ask what you already know. Experienced learners aren't forced to repeat beginner chapters — skipped chapters are transparently labeled as prior knowledge rather than completed coursework.",
  },
  {
    q: "Are Free and Pro limits transparent?",
    a: "Yes. Free includes $3.00/month in AI credits (300,000 tokens) and 10 MB Library storage. Pro includes $30.00/month in AI credits (3,000,000 tokens) and 50 MB Library storage. Pro is not unlimited — every allowance is enforced server-side.",
  },
  {
    q: "Is Learning Allied free to start?",
    a: "Yes. Create a free account to start using Notebook, Courses, Study Tracking, AI Chat, Mental Model Builder, and Live Practice immediately.",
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
        {/* ── AIRY SKY-BLUE HERO (Inspired by clean natural-language design) ─── */}
        <section className="sky-hero" aria-labelledby="hero-heading">
          {/* Subtle dashed cloud silhouettes */}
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
              <span style={{ whiteSpace: "nowrap" }}>Winter Edition</span>
              <span aria-hidden="true">·</span>
              <span>Notebook, Courses, Practice &amp; Focus — all connected</span>
            </div>

            <h1 id="hero-heading" className="sky-title">
              Learn deeply.
              <br />
              Think clearly.
            </h1>

            <p className="sky-sub">
              Learning Allied brings together a visual thinking Notebook, structured Software Development
              Courses, Mental Model Builder, Live Practice, study tracking, and context-aware AI — so
              knowledge turns into real capabilities.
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
              Free plan includes $3.00/mo AI credits &amp; 10 MB Library storage · Clear, transparent quotas
            </div>

            {/* Floating Browser Preview Mockup */}
            <div className="sky-mock-stage">
              <div className="sky-browser">
                <div className="sky-browser-bar">
                  <span className="sky-dot" style={{ background: "#ef4444" }} />
                  <span className="sky-dot" style={{ background: "#f59e0b" }} />
                  <span className="sky-dot" style={{ background: "#10b981" }} />
                  <span className="sky-url">learningallied.world/home</span>
                </div>
                <div className="sky-browser-body">
                  <div className="sky-browser-side">
                    <div className="sky-side-item is-active">Home &amp; Tracking</div>
                    <div className="sky-side-item">Notebook</div>
                    <div className="sky-side-item">Courses</div>
                    <div className="sky-side-item">Live Practice</div>
                    <div className="sky-side-item">AI Chat &amp; Jarvis</div>
                  </div>
                  <div className="sky-browser-main">
                    <div className="sky-badge-soft" style={{ display: "inline-block", fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 999, marginBottom: 10 }}>
                      Connected Learning Ecosystem
                    </div>
                    <h2 style={{ margin: "0 0 8px", fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em" }}>
                      From idea to real capability
                    </h2>
                    <div className="sky-muted-copy" style={{ display: "flex", flexWrap: "wrap", gap: "4px 8px", fontSize: 12, marginBottom: 16 }}>
                      <span style={{ whiteSpace: "nowrap" }}>Software Development</span>
                      <span aria-hidden="true">·</span>
                      <span style={{ whiteSpace: "nowrap" }}>Visual Notebook</span>
                      <span aria-hidden="true">·</span>
                      <span style={{ whiteSpace: "nowrap" }}>Verified Proof of Work</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13.5 }}>
                      <div>Map concepts in Notebook and convert outlines to /plan</div>
                      <div>Learn Python, AI, HTML, CSS, JavaScript, React &amp; Java</div>
                      <div>Track real study sessions alongside Focus Mode &amp; Live Practice</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Floating Ecosystem Note */}
              <div className="sky-float-bubble">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontSize: 11, fontWeight: 700 }}>One connected workspace</span>
                  <span className="sky-badge-soft" style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 999 }}>
                    Synced
                  </span>
                </div>
                <p className="sky-muted-copy" style={{ margin: 0, fontSize: 12, lineHeight: 1.5 }}>
                  Think in <strong>/notebook</strong>, learn in <strong>/course</strong>, and track
                  real progress from <strong>/home</strong> — all connected with AI Chat and Jarvis.
                </p>
              </div>

              {/* App Dock */}
              <div className="sky-dock" aria-label="Quick app shortcuts">
                <Link href="/notebook" className="sky-dock-item is-main" title="Notebook">Nb</Link>
                <Link href="/course" className="sky-dock-item" title="Courses">&lt;/&gt;</Link>
                <Link href="/chat" className="sky-dock-item" title="AI Chat">AI</Link>
                <Link href="/crucible" className="sky-dock-item" title="Live Practice">Pr</Link>
                <Link href="/collab" className="sky-dock-item" title="Shared Spaces">Co</Link>
              </div>

              {/* Seasonal architectural tree (feature-flagged via SEASONAL_CONFIG) */}
              <LandingChristmasTree />
            </div>
          </div>
        </section>

        {/* ── WORKS WITH STRIP ───────────────────────────────────────────────── */}
        <section className="sky-strip" aria-label="Ecosystem integrations">
          <div className="sky-strip-inner">
            <div className="sky-strip-label">
              One workspace connecting natural language, real code &amp; global growth.
            </div>
            <div className="sky-strip-logos">
              {INTEGRATIONS.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
        </section>

        {/* ── DEEP BLUE "THE SHIFT" STATEMENT BAND ───────────────────────────── */}
        <section className="sky-shift" aria-label="The shift">
          <div className="sky-shift-wrap">
            <div className="sky-shift-eyebrow">The shift</div>
            <p className="sky-shift-headline">
              Most tools trap you in isolated tabs. Learning Allied brings everything together.{" "}
              <span className="sky-shift-muted">
                Capture ideas in your Notebook, build lasting mastery through structured Courses,
                rehearse real scenarios in Live Practice, track honest study progress, and share
                verified Proof of Work — all under one roof.
              </span>
            </p>
          </div>
        </section>

        {/* ── FEATURE GRID ───────────────────────────────────────────────────── */}
        <section id="workspace" className="sky-section">
          <div className="sky-wrap">
            <div style={{ maxWidth: 680 }}>
              <div className="sky-accent-text" style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>
                Everything Inside One Account
              </div>
              <h2 style={{ fontSize: "clamp(28px, 4vw, 42px)", fontWeight: 800, letterSpacing: "-0.03em", margin: "0 0 12px" }}>
                Built for real learning, clear thinking, and steady progress.
              </h2>
              <p className="sky-muted-copy" style={{ fontSize: 16, lineHeight: 1.6, margin: 0 }}>
                From sketching mental models and finishing Software Development assignments to
                collaborating with friends and tracking transparent AI usage.
              </p>
            </div>

            <div className="sky-grid">
              {FEATURES.map((f) => (
                <Link key={f.title} href={f.href} className="sky-card">
                  <div>
                    <div className="sky-accent-text" style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 8 }}>
                      {f.tag}
                    </div>
                    <h3 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 8px" }}>
                      {f.title}
                    </h3>
                    <p className="sky-muted-copy" style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                      {f.desc}
                    </p>
                  </div>
                  <div className="sky-accent-text" style={{ fontSize: 13.5, fontWeight: 700, marginTop: 8 }}>
                    {f.cta}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ── COMPANION STUDY PRODUCT + FAQ ──────────────────────────────────── */}
        <section id="faq" className="sky-section sky-section-alt">
          <div className="sky-wrap">
            <div
              className="sky-surface-card"
              style={{
                borderRadius: 20,
                padding: "24px 28px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 16,
                flexWrap: "wrap",
                marginBottom: 48,
              }}
            >
              <div style={{ maxWidth: 620 }}>
                <div className="sky-accent-text" style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>
                  Dedicated Student Platform
                </div>
                <h3 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 800 }}>
                  Looking for Learning Allied Study?
                </h3>
                <p className="sky-muted-copy" style={{ margin: 0, fontSize: 14.5, lineHeight: 1.55 }}>
                  Students preparing for school boards and competitive exams can access Learning Hub,
                  Concept Mastery Arena, Socratic AI Tutor, and Spaced Review at{" "}
                  <strong>study.learningallied.world</strong>.
                </p>
              </div>
              <CrossOriginLink product="study" path="/" className="sky-btn-secondary">
                <span>Visit Study ↗</span>
              </CrossOriginLink>
            </div>

            <div style={{ maxWidth: 760, margin: "0 auto" }}>
              <h2 style={{ fontSize: "clamp(24px, 3vw, 34px)", fontWeight: 800, letterSpacing: "-0.02em", margin: "0 0 20px", textAlign: "center" }}>
                Frequently asked questions
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {FAQ_ITEMS.map((item) => (
                  <details
                    key={item.q}
                    className="sky-surface-card"
                    style={{
                      borderRadius: 14,
                      padding: "14px 18px",
                    }}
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
              Turn ideas and study time into lasting capabilities.
            </h2>
            <p className="sky-muted-copy" style={{ fontSize: 16, margin: "0 0 26px" }}>
              Start free with Notebook, Software Development Courses, Study Tracking, AI Chat,
              Jarvis, Focus Mode, and Live Practice.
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
