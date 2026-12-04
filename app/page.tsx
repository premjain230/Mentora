import React from "react";
import Link from "next/link";
import { constructMetadata, SITE_URL, SHARED_JSONLD_GRAPH } from "../lib/seo";
import { CrossOriginLink } from "../components/CrossOriginLink";
import { PublicNavbar } from "../components/PublicNavbar";
import { PublicFooter } from "../components/PublicFooter";
import { WorkspaceShowcase } from "../components/landing/WorkspaceShowcase";

export const metadata = constructMetadata({
  title: "Learning Allied — Universal AI Learning, Research & Productivity Workspace",
  description:
    "A universal AI workspace for project-based deep research, structured planning, general AI chat, and personal knowledge management — for researchers, founders, professionals, creators, and lifelong learners.",
  path: "/",
});

const AUDIENCES = [
  {
    tag: "01 · Researchers & Analysts",
    title: "Deep Research With Grounded Sources",
    desc: "Define custom project instructions, search academic papers and open references, organize notes, and draft cited reports without losing track of where claims came from.",
    href: "/research",
  },
  {
    tag: "02 · Founders & Business Owners",
    title: "Strategy, Roadmaps & Execution Plans",
    desc: "Turn strategy discussions into structured phases, milestones, and tasks — and review AI-suggested revisions before any schedule changes take effect.",
    href: "/planning",
  },
  {
    tag: "03 · Professionals & Creators",
    title: "Think, Draft & Connect Your Knowledge",
    desc: "Use General Chat to work through complex decisions or documents, store reference files once in your Library, and promote threads into full projects.",
    href: "/chat",
  },
  {
    tag: "04 · Builders & Skill Learners",
    title: "Practice Real Skills & Build Projects",
    desc: "Write and execute HTML, CSS, JavaScript, and Python directly in your browser across 11 skill tracks with an AI Socratic coding mentor.",
    href: "/skills",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Start from a question, goal, or document",
    desc: "Begin directly in Research, Planning, or an open Chat thread with your own files or topic prompt.",
  },
  {
    step: "02",
    title: "Gather verified context & take notes",
    desc: "Search real sources, pin key evidence, and link documents from your central Knowledge Library without re-uploading duplicates.",
  },
  {
    step: "03",
    title: "Synthesize reports & reviewable action plans",
    desc: "Generate cited Markdown reports or break strategies into milestones and tasks where you approve or discard AI edits.",
  },
  {
    step: "04",
    title: "Resume anywhere with persistent memory",
    desc: "Return to your Dashboard to continue active projects, recent conversations, and evolving plans seamlessly.",
  },
];

const TRUST_GUARANTEES = [
  {
    title: "Citation accountability in Research",
    desc: "Generated research responses validate citations against retrieved sources so unverified references are flagged rather than invented.",
  },
  {
    title: "Human approval on Planning updates",
    desc: "AI planning suggestions appear as explicit diffs — add, edit, or reorder tasks only after you approve.",
  },
  {
    title: "Private, user-scoped workspaces",
    desc: "Your research projects, uploaded documents, plans, and conversations are isolated to your account and never sold.",
  },
  {
    title: "Multi-provider AI continuity",
    desc: "Built-in provider resilience keeps your research and chat workflows responsive even if a primary model endpoint fails.",
  },
];

const FAQ_ITEMS = [
  {
    q: "Who is Learning Allied built for?",
    a: "Learning Allied (learningallied.world) is built for anyone doing serious thinking, research, learning, or execution — including researchers, founders, analysts, professionals, creators, and lifelong learners.",
  },
  {
    q: "How is Learning Allied different from a standard AI chat app?",
    a: "Standard chat tools bury context in isolated threads. Learning Allied connects dedicated Research workspaces (sources, notes, custom instructions, cited reports), structured Planning (roadmaps, schedules, strategies, tasks), General Chat, and a central Knowledge Library.",
  },
  {
    q: "What is Learning Allied Study (study.learningallied.world)?",
    a: "Learning Allied Study is our separate dedicated education platform built specifically for students — featuring Learning Hub, Concept Mastery Arena, Socratic AI Tutor, Study Planner, and Spaced Review on study.learningallied.world.",
  },
  {
    q: "Is Learning Allied free to start?",
    a: "Yes. You can create a free account with no credit card required to explore Research, Planning, Chat, and Library.",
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
      "@type": "WebPage",
      "@id": `${SITE_URL}/#webpage`,
      url: `${SITE_URL}/`,
      name: "Learning Allied — Universal AI Learning, Research & Productivity Workspace",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
      inLanguage: "en",
    },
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

function ArrowIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="land-btn-icon" aria-hidden="true">
      <path
        d="M3.5 8h9M8.8 4.3 12.5 8l-3.7 3.7"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <PublicNavbar variant="main" />

      <main id="main" className="landing-root">
        {/* ── UNIVERSAL HERO ─────────────────────────────────────────────────────── */}
        <section className="land-hero" aria-labelledby="hero-heading">
          <div className="landing-wrap">
            <div className="land-hero-header">
              <div className="land-eyebrow" style={{ marginBottom: 16 }}>
                Universal AI Workspace · learningallied.world
              </div>
              <h1 id="hero-heading" className="land-hero-title">
                Research deeper. Plan smarter.
                <br />
                Think without limits.
              </h1>
            </div>

            <div className="land-hero-sub-wrap" style={{ marginTop: 22 }}>
              <p className="land-hero-lede">
                A professional AI learning, research, and productivity workspace for researchers,
                founders, professionals, and independent learners — uniting project-based Research,
                structured Planning, General AI Chat, and your Knowledge Library.
              </p>

              <div className="land-hero-actions">
                <Link href="/skills" className="land-btn land-btn-primary">
                  <span>Explore Interactive Skills</span>
                  <ArrowIcon />
                </Link>
                <Link href="/signup" className="land-btn land-btn-secondary">
                  <span>Start Free Workspace</span>
                </Link>
                <a href="#workspace" className="land-btn land-btn-secondary">
                  <span>See Workspace</span>
                </a>
              </div>

              <div className="land-hero-meta">
                <span>Skills · Research · Planning · Chat · Library</span>
                <i className="dot-sep" aria-hidden="true" />
                <span>Live Python &amp; Web Code Studio</span>
                <i className="dot-sep" aria-hidden="true" />
                <span>Free to start · No card required</span>
              </div>
            </div>
          </div>
        </section>

        {/* ── INTERACTIVE UNIVERSAL WORKSPACE SHOWCASE ───────────────────────────── */}
        <WorkspaceShowcase />

        {/* ── BUILT FOR EVERYONE (NOT STUDENT-ONLY) ──────────────────────────────── */}
        <section id="audiences" className="land-section" aria-labelledby="audiences-heading">
          <div className="landing-wrap">
            <div className="land-section-head">
              <div className="land-eyebrow">Built For Serious Work</div>
              <h2 id="audiences-heading" className="land-heading">
                Designed for how real projects evolve.
              </h2>
              <p className="land-lede">
                Whether you are investigating scientific literature, planning a product launch, or
                synthesizing complex documents, Learning Allied adapts to your workflow.
              </p>
            </div>

            <div className="curr-grid">
              {AUDIENCES.map((item) => (
                <Link key={item.title} href={item.href} className="curr-card">
                  <div>
                    <span className="curr-region">{item.tag}</span>
                    <h3 className="curr-title">{item.title}</h3>
                    <p className="curr-desc">{item.desc}</p>
                  </div>
                  <span className="curr-link-row">
                    <span>Open workspace</span>
                    <ArrowIcon />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ── CONNECTED WORKFLOW ─────────────────────────────────────────────────── */}
        <section id="workflow" className="land-section" aria-labelledby="workflow-heading">
          <div className="landing-wrap">
            <div className="land-section-head">
              <div className="land-eyebrow">Connected System</div>
              <h2 id="workflow-heading" className="land-heading">
                From initial curiosity to structured execution.
              </h2>
              <p className="land-lede">
                Instead of scattering prompts across disconnected tabs, move smoothly from open
                inquiry into cited research and actionable plans.
              </p>
            </div>

            <div className="ws-workflow-grid">
              {WORKFLOW_STEPS.map((item) => (
                <article key={item.step} className="ws-workflow-card">
                  <span className="ws-workflow-step">{item.step}</span>
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── TRUST & ENGINEERING GUARANTEES ─────────────────────────────────────── */}
        <section id="trust" className="land-section" aria-labelledby="trust-heading">
          <div className="landing-wrap">
            <div className="land-section-head">
              <div className="land-eyebrow">Reliability &amp; Control</div>
              <h2 id="trust-heading" className="land-heading">
                Engineered for rigor, privacy, and human oversight.
              </h2>
            </div>

            <div className="ws-trust-grid">
              {TRUST_GUARANTEES.map((item) => (
                <div key={item.title} className="trust-panel">
                  <h3 className="trust-panel-head">{item.title}</h3>
                  <p style={{ margin: 0, color: "var(--land-muted)", lineHeight: 1.6, fontSize: 14.5 }}>
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>

            {/* Dedicated Companion Education Product Callout */}
            <div className="ws-companion-band">
              <div>
                <div className="land-eyebrow" style={{ marginBottom: 8 }}>
                  Dedicated Education Product
                </div>
                <h3 style={{ margin: "0 0 8px", fontSize: "clamp(20px, 2.2vw, 26px)" }}>
                  Looking for Learning Allied Study?
                </h3>
                <p style={{ margin: 0, color: "var(--land-muted)", maxWidth: 620, lineHeight: 1.6, fontSize: 14.5 }}>
                  Students preparing for school boards and competitive exams can access our dedicated
                  education experience — Learning Hub, Concept Mastery Arena, Socratic AI Tutor,
                  Study Planner, and Spaced Review — at its own home:{" "}
                  <strong>study.learningallied.world</strong>.
                </p>
              </div>
              <CrossOriginLink product="study" path="/" className="land-btn land-btn-secondary">
                <span>Visit study.learningallied.world ↗</span>
              </CrossOriginLink>
            </div>
          </div>
        </section>

        {/* ── FAQ ────────────────────────────────────────────────────────────────── */}
        <section id="faq" className="land-section" aria-labelledby="faq-heading">
          <div className="landing-wrap">
            <div className="land-section-head">
              <div className="land-eyebrow">FAQ</div>
              <h2 id="faq-heading" className="land-heading">
                Frequently asked questions.
              </h2>
            </div>

            <div className="land-faq-box">
              {FAQ_ITEMS.map((item) => (
                <details key={item.q} className="land-faq-item">
                  <summary className="land-faq-summary">
                    <span>{item.q}</span>
                    <span className="land-faq-plus" aria-hidden="true">+</span>
                  </summary>
                  <p className="land-faq-answer">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ── FINAL CTA ──────────────────────────────────────────────────────────── */}
        <section className="land-section" aria-labelledby="cta-heading">
          <div className="landing-wrap">
            <div className="land-final-cta">
              <div className="land-eyebrow">Get Started</div>
              <h2 id="cta-heading" className="land-final-title">
                Bring your research, plans, and knowledge into one place.
              </h2>
              <p className="land-final-lede">
                Create a free workspace account in seconds and start building your first project.
              </p>

              <div className="land-final-actions">
                <Link href="/signup" className="land-btn land-btn-primary">
                  <span>Start Free Workspace</span>
                  <ArrowIcon />
                </Link>
                <Link href="/login" className="land-btn land-btn-secondary">
                  <span>Log in</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter variant="main" />
    </>
  );
}
