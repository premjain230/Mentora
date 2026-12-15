import React from "react";
import Link from "next/link";
import { constructMetadata, SITE_URL, SHARED_JSONLD_GRAPH } from "../../lib/seo";
import { PublicNavbar } from "../../components/PublicNavbar";
import { PublicFooter } from "../../components/PublicFooter";
import { CrossOriginLink } from "../../components/CrossOriginLink";

export const metadata = constructMetadata({
  title: "About Learning Allied — Universal AI Workspace",
  description:
    "Learn about Learning Allied, a universal AI workspace founded by Prem Jain uniting Deep Research, human-approved Planning, Live Practice, Mental Models, Knowledge Library, and interactive Skills.",
  path: "/about",
});

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    SHARED_JSONLD_GRAPH.organization,
    SHARED_JSONLD_GRAPH.founder,
    {
      "@type": "AboutPage",
      "@id": `${SITE_URL}/about#webpage`,
      url: `${SITE_URL}/about`,
      name: "About Learning Allied | Universal AI Workspace",
      description:
        "Learn about Learning Allied, a universal AI workspace founded by Prem Jain uniting Deep Research, human-approved Planning, Live Practice, Mental Models, Knowledge Library, and interactive Skills.",
      about: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

const PRINCIPLES = [
  {
    index: "01",
    title: "Connected Context Over Isolated Threads",
    desc: "Standard AI chat apps bury your best thinking inside endless, disconnected threads. Learning Allied links your Research projects, structured Plans, Knowledge Library, and Chat together so context compounds instead of disappearing.",
  },
  {
    index: "02",
    title: "Evidence & Citation Accountability",
    desc: "In Research, generated reports and synthesis are grounded in retrieved external, academic, and uploaded sources—validating citations against real evidence rather than inventing plausible-sounding references.",
  },
  {
    index: "03",
    title: "Human-in-the-Loop Control",
    desc: "AI should amplify your judgment, never silently overwrite your work. In Planning, AI suggestions appear as explicit diffs so you review, approve, or discard every milestone and task change.",
  },
  {
    index: "04",
    title: "Active Mastery Over Passive Consumption",
    desc: "Whether you are rehearsing an investor pitch in Live Practice, mapping a system in Mental Model Builder, or writing Python and SQL in Skills Studio, Learning Allied is built around doing, testing, and understanding.",
  },
];

const ECOSYSTEM = [
  {
    tag: "01 · Research & Knowledge",
    title: "Deep Research, Action Digest & Library",
    desc: "Run source-backed investigations with custom project instructions, extract key findings in Action Digest, and store PDFs, docs, and notes once in your central Knowledge Library.",
  },
  {
    tag: "02 · Strategy & Execution",
    title: "Structured Planning & Collab",
    desc: "Turn ideas into Roadmaps, Schedules, Strategies, and Task Plans with human-approved AI updates—or work together with teammates in shared Collaborative Workspaces.",
  },
  {
    tag: "03 · Practice & Understanding",
    title: "Live Practice & Mental Models",
    desc: "Rehearse high-stakes interviews, pitches, and negotiations in Live Practice, and turn dense papers, code, or business plans into interactive diagrams and What-If explorations.",
  },
  {
    tag: "04 · Hands-On Building",
    title: "Interactive Skills & Code Studios",
    desc: "Learn and build across 11 practical skill tracks—from Python, JavaScript, and SQL to AI Engineering, UI/UX, and Prompt Engineering—with live browser execution and an AI Mentor.",
  },
];

export default function AboutPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <PublicNavbar variant="main" />

      <main id="main" className="editorial-page">
        {/* Editorial Hero */}
        <section className="page-hero">
          <div className="wrap">
            <p className="ui-eyebrow">About Learning Allied</p>
            <h1 id="about-heading" className="ui-display page-hero-title">
              One focused AI workspace for serious thinking, research, and execution.
            </h1>
            <p className="ui-lede page-hero-lede">
              Learning Allied (learningallied.world) brings project-based Deep Research,
              human-approved Planning, Live Practice simulations, Mental Model diagrams, a central
              Knowledge Library, and interactive Skills into one connected system.
            </p>
            <div className="page-hero-actions">
              <Link href="/signup" className="btn btn-primary btn-lg">
                Start free workspace
              </Link>
              <Link href="/how-it-works" className="btn btn-secondary btn-lg">
                See how it works
              </Link>
            </div>
            <p className="page-hero-byline">
              Founded by <Link href="/founder">Prem Jain</Link> · Independent &amp; user-first
            </p>
          </div>
        </section>

        {/* Mission Statement */}
        <section className="ui-section">
          <div className="wrap">
            <div className="editorial-grid">
              <div className="editorial-label">
                <span className="ui-kicker">Why We Exist</span>
              </div>
              <div className="editorial-prose">
                <h2 className="editorial-headline">
                  Moving beyond scattered tabs and disposable chat prompts
                </h2>
                <p>
                  Most AI tools are designed as stateless answer machines: you paste a prompt, get a
                  wall of text, and lose track of your sources, decisions, and next steps two days
                  later. Real work—whether you are researching a market, designing a software
                  architecture, preparing for a high-stakes interview, or learning a new technical
                  skill—does not happen in a single prompt.
                </p>
                <p>
                  Learning Allied was built to give researchers, founders, builders, analysts, and
                  lifelong learners a persistent workspace where inquiry turns into verified
                  knowledge, knowledge turns into structured plans, and plans turn into real-world
                  skill and readiness.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Four Architectural Pillars */}
        <section className="ui-section editorial-divider">
          <div className="wrap">
            <div className="ui-section-head">
              <p className="ui-eyebrow">Our Philosophy</p>
              <h2 className="ui-display ui-section-title">
                Four principles behind every workspace
              </h2>
              <p className="ui-lede ui-section-lede">
                Every environment in Learning Allied is engineered for rigor, clarity, and human
                ownership.
              </p>
            </div>

            <div className="pillars-grid">
              {PRINCIPLES.map((p) => (
                <div key={p.index} className="pillar-card">
                  <span className="pillar-index">{p.index}</span>
                  <h3 className="pillar-title">{p.title}</h3>
                  <p className="pillar-desc">{p.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* The Whole Platform */}
        <section className="ui-section editorial-divider">
          <div className="wrap">
            <div className="ui-section-head">
              <p className="ui-eyebrow">The Platform</p>
              <h2 className="ui-display ui-section-title">
                Everything inside Learning Allied
              </h2>
              <p className="ui-lede ui-section-lede">
                From open-ended exploration to hands-on execution, each tool connects into the rest
                of your workspace.
              </p>
            </div>

            <div className="pillars-grid">
              {ECOSYSTEM.map((item) => (
                <div key={item.tag} className="pillar-card">
                  <span className="pillar-index">{item.tag}</span>
                  <h3 className="pillar-title">{item.title}</h3>
                  <p className="pillar-desc">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Dedicated Companion Education Product */}
        <section className="ui-section editorial-divider">
          <div className="wrap">
            <div className="ws-companion-band">
              <div>
                <div className="land-eyebrow" style={{ marginBottom: 8 }}>
                  Companion Education Platform
                </div>
                <h2 style={{ margin: "0 0 8px", fontSize: "clamp(20px, 2.2vw, 26px)" }}>
                  Looking for Learning Allied Study?
                </h2>
                <p style={{ margin: 0, color: "var(--land-muted)", maxWidth: 640, lineHeight: 1.6, fontSize: 15 }}>
                  School and university students preparing for curricula and competitive exams have a
                  dedicated home at <strong>study.learningallied.world</strong>—featuring Learning
                  Hub, Concept Mastery Arena, Socratic AI Tutor, Study Planner, and Spaced Review.
                </p>
              </div>
              <CrossOriginLink product="study" path="/" className="btn btn-secondary">
                Visit study.learningallied.world ↗
              </CrossOriginLink>
            </div>
          </div>
        </section>

        {/* Founder Story Strip */}
        <section className="ui-section editorial-divider">
          <div className="wrap">
            <div className="ui-panel founder-feature-panel">
              <div className="founder-feature-copy">
                <p className="ui-eyebrow">The Builder</p>
                <h2>Independent, bootstrapped, and built for depth</h2>
                <p>
                  Learning Allied is founded and engineered by Prem Jain. What began as an effort to
                  replace passive answer-copying with genuine understanding has grown into a
                  complete AI workspace for research, planning, simulation, and practical skills.
                </p>
                <div className="founder-feature-links">
                  <Link href="/founder" className="btn btn-secondary">
                    Read Prem&apos;s story →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="ui-section">
          <div className="wrap">
            <div className="ui-panel home-cta">
              <h2>Bring your research, plans, and skills into one place</h2>
              <p>
                Create a free workspace account in seconds and start your first project, plan, or
                interactive skill track.
              </p>
              <div className="hero-actions">
                <Link href="/signup" className="btn btn-primary btn-lg">
                  Start free workspace
                </Link>
                <Link href="/login" className="btn btn-secondary btn-lg">
                  Log in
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
