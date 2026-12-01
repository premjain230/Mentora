import React from "react";
import Link from "next/link";
import {
  constructStudyMetadata,
  SHARED_JSONLD_GRAPH,
  STUDY_JSONLD_GRAPH,
  STUDY_SITE_URL,
} from "@/lib/seo";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { CrossOriginLink } from "@/components/CrossOriginLink";
import {
  StudyCurriculumExplorer,
  StudyHeroInteractive,
} from "@/components/study/StudyLandingInteractive";
import { ProductShowcase } from "@/components/landing/ProductShowcase";

export const metadata = constructStudyMetadata({
  title: "Learning Allied Study — AI-Powered Personal Learning Platform",
  description:
    "An AI-powered personal learning platform that helps students understand, practise, improve, and master what they study through Learning Hub, Arena, Socratic AI Tutor, Study Planner, and Spaced Review.",
  path: "/",
});

const STUDY_ENVIRONMENTS = [
  {
    id: "learning-hub",
    badge: "01 · Understand",
    title: "Learning Hub",
    headline: "Navigate your syllabus chapter by chapter.",
    description:
      "Browse concepts mapped directly to your curriculum, read clear explanations, explore interactive visual models, and see prerequisite links before tackling harder chapters.",
    bullets: [
      "Chapter-wise roadmaps tailored to your selected grade and board",
      "Visual concept explanations alongside guided practice checkpoints",
      "Built-in prerequisite mapping when a foundation concept needs review",
    ],
    href: "/learning-hub",
    cta: "Open Learning Hub",
  },
  {
    id: "arena",
    badge: "02 · Practise",
    title: "Concept Mastery Arena & Quizzes",
    headline: "Test understanding under realistic challenge conditions.",
    description:
      "Conquer chapters through structured Arena battles or launch an Adaptive Quiz. Answers are graded server-side without revealing answer keys prematurely, separating careless slips from conceptual gaps.",
    bullets: [
      "Chapter battles, timed retrieval drills, and mastery progression",
      "Server-verified assessments with immediate explanation feedback",
      "Standard curriculum bank or AI-adaptive difficulty modes",
    ],
    href: "/arena",
    cta: "Enter Arena",
  },
  {
    id: "ai-tutor",
    badge: "03 · Improve",
    title: "24/7 Socratic AI Tutor",
    headline: "Guided step-by-step tutoring — never shallow answer dumps.",
    description:
      "Ask a doubt in Physics, Chemistry, Biology, Mathematics, or your board subjects. Your AI Tutor checks what you already know, prompts your reasoning, and adapts to your chosen tutor style.",
    bullets: [
      "First-principles Socratic hints that strengthen exam independence",
      "Five selectable tutoring styles: Mentor, Companion, Motivator, Deep Thinker, Coach",
      "LaTeX math formatting with persistent conversation history",
    ],
    href: "/tutor",
    cta: "Open AI Tutor",
  },
];

const PROGRESS_TOOLS = [
  {
    tag: "Study Dashboard",
    title: "Daily Learning Overview",
    desc: "See Arena mastery, focus volume, subject balance, score trends, and prioritized next steps in one dedicated student dashboard.",
    href: "/home",
    cta: "Open Study Home",
  },
  {
    tag: "Study Planner",
    title: "Adaptive Exam Countdown Schedule",
    desc: "Pace chapters toward upcoming exam dates with automatic catch-up rebalancing whenever your routine shifts.",
    href: "/planner",
    cta: "Open Study Planner",
  },
  {
    tag: "Spaced Review",
    title: "Retention & Memory Queue",
    desc: "Revisit fading concepts at calibrated intervals right before they slip from memory instead of re-reading entire textbooks.",
    href: "/review",
    cta: "Open Review Queue",
  },
  {
    tag: "Study Session",
    title: "Focused Study Timer & Tracking",
    desc: "Run structured study sessions tracked to your subjects so effort and mastery stay measurable over time.",
    href: "/study-session",
    cta: "Start Study Session",
  },
];

const LEARNING_STEPS = [
  {
    num: "01",
    title: "Choose your country, curriculum & subjects",
    desc: "Set up your academic pathway (CBSE, JEE, NEET, Maharashtra Board, AP, SAT, GCSE, A-Levels, IB, Singapore MOE, and more) in under a minute.",
  },
  {
    num: "02",
    title: "Build clarity in Learning Hub & AI Tutor",
    desc: "Learn tough concepts visually and ask questions step-by-step so you genuinely understand why formulas work.",
  },
  {
    num: "03",
    title: "Practise in Arena & diagnose misconceptions",
    desc: "Challenge yourself chapter by chapter in the Arena or Adaptive Quiz to catch hidden gaps early.",
  },
  {
    num: "04",
    title: "Lock in retention with Planner & Review",
    desc: "Follow adaptive daily schedules and Spaced Review prompts so key material stays ready for exam day.",
  },
];

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    SHARED_JSONLD_GRAPH.organization,
    SHARED_JSONLD_GRAPH.founder,
    STUDY_JSONLD_GRAPH.website,
    STUDY_JSONLD_GRAPH.softwareApplication,
    {
      "@type": "WebPage",
      "@id": `${STUDY_SITE_URL}/#webpage`,
      url: `${STUDY_SITE_URL}/`,
      name: "Learning Allied Study — AI-Powered Personal Learning Platform",
      description:
        "An AI-powered personal learning platform that helps students understand, practise, improve, and master what they study.",
      isPartOf: { "@id": `${STUDY_SITE_URL}/#website` },
      inLanguage: "en",
    },
  ],
};

export default function StudyLandingPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <PublicNavbar variant="study" />

      <main id="main" className="landing-root study-landing-root">
        {/* ── ASYMMETRIC SPLIT EDUCATION HERO ────────────────────────────────────── */}
        <section className="study-hero" aria-labelledby="study-hero-heading">
          <div className="landing-wrap">
            <div className="study-hero-grid">
              <div className="study-hero-copy">
                <span className="study-eyebrow-pill">
                  Learning Allied Study · Dedicated Personal Education Platform
                </span>
                <h1 id="study-hero-heading" className="study-hero-title">
                  Understand deeply.
                  <br />
                  Practise intentionally.
                  <br />
                  Master what you study.
                </h1>
                <p className="study-hero-lede">
                  An AI-powered personal learning platform that helps students understand
                  concepts from first principles, practise through Arena challenges, improve
                  weak foundations, and retain knowledge for exam day.
                </p>

                <div className="study-hero-actions">
                  <Link href="/signup" className="land-btn land-btn-primary">
                    <span>Start Learning Free →</span>
                  </Link>
                  <a href="#curricula" className="land-btn land-btn-secondary">
                    <span>Explore Curricula</span>
                  </a>
                  <Link href="/login" className="land-btn land-btn-secondary">
                    <span>Log in</span>
                  </Link>
                </div>

                <div className="study-hero-points">
                  <span>15 Countries &amp; 38 Curricula</span>
                  <i className="dot-sep" aria-hidden="true" />
                  <span>Socratic Guidance, Zero Answer Dumps</span>
                  <i className="dot-sep" aria-hidden="true" />
                  <span>Private &amp; Ad-Free</span>
                </div>
              </div>

              <StudyHeroInteractive />
            </div>
          </div>
        </section>

        {/* ── CORE STUDY ENVIRONMENTS (HUB, ARENA, AI TUTOR) ─────────────────────── */}
        <section className="land-section" aria-labelledby="environments-heading">
          <div className="landing-wrap">
            <div className="land-section-head">
              <div className="land-eyebrow">Dedicated Study Experience</div>
              <h2 id="environments-heading" className="land-heading">
                Everything students need to go from confusion to mastery.
              </h2>
              <p className="land-lede">
                Each module inside Learning Allied Study reinforces the others — connecting concept
                explanation, guided tutoring, interactive practice, and memory retention.
              </p>
            </div>

            <div className="study-env-stack">
              {STUDY_ENVIRONMENTS.map((env) => (
                <article key={env.id} id={env.id} className="study-env-card">
                  <div className="study-env-left">
                    <span className="study-env-badge">{env.badge}</span>
                    <h3 className="study-env-title">{env.title}</h3>
                    <p className="study-env-headline">{env.headline}</p>
                    <p className="study-env-desc">{env.description}</p>
                  </div>
                  <div className="study-env-right">
                    <ul className="study-env-list">
                      {env.bullets.map((b) => (
                        <li key={b}>
                          <span aria-hidden="true">✓</span>
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                    <div style={{ marginTop: 18 }}>
                      <Link href={env.href} className="land-btn land-btn-primary">
                        <span>{env.cta} →</span>
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── INTERACTIVE LEARNING LAB (TUTOR + VISUALS + ARENA + PLANNER + REVIEW) */}
        <ProductShowcase />

        {/* ── CURRICULUM & SUBJECT DISCOVERY ─────────────────────────────────────── */}
        <section id="curricula" className="land-section" aria-labelledby="study-curricula-heading">
          <div className="landing-wrap">
            <div className="land-section-head">
              <div className="land-eyebrow">Curriculum &amp; Subject Discovery</div>
              <h2 id="study-curricula-heading" className="land-heading">
                Grounded in your syllabus, conventions, and exam pattern.
              </h2>
              <p className="land-lede">
                Browse official tracks across India, the US, the UK, Singapore, Canada, Australia,
                New Zealand, Ireland, and international boards.
              </p>
            </div>

            <StudyCurriculumExplorer />

            <div style={{ marginTop: 24, display: "flex", justifyContent: "center" }}>
              <Link href="/curriculum" className="land-btn land-btn-secondary">
                <span>Browse All 15+ Countries &amp; 38 Curricula →</span>
              </Link>
            </div>
          </div>
        </section>

        {/* ── PERSONALIZED LEARNING & PROGRESS ───────────────────────────────────── */}
        <section id="progress" className="land-section" aria-labelledby="progress-heading">
          <div className="landing-wrap">
            <div className="land-section-head">
              <div className="land-eyebrow">Personalized Learning &amp; Progress</div>
              <h2 id="progress-heading" className="land-heading">
                Track mastery, schedule revision, and stay ahead of forgetting.
              </h2>
              <p className="land-lede">
                Real study signals — quiz accuracy trends, retention timelines, focus session logs,
                and syllabus progress — organized in one calm student workspace.
              </p>
            </div>

            <div className="study-progress-grid">
              {PROGRESS_TOOLS.map((tool) => (
                <Link key={tool.title} href={tool.href} className="curr-card">
                  <div>
                    <span className="curr-region">{tool.tag}</span>
                    <h3 className="curr-title">{tool.title}</h3>
                    <p className="curr-desc">{tool.desc}</p>
                  </div>
                  <span className="curr-link-row">
                    <span>{tool.cta} →</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ── HOW THE LEARNING EXPERIENCE WORKS ──────────────────────────────────── */}
        <section id="how-it-works" className="land-section" aria-labelledby="study-how-heading">
          <div className="landing-wrap">
            <div className="land-section-head">
              <div className="land-eyebrow">How It Works</div>
              <h2 id="study-how-heading" className="land-heading">
                A clear learning cycle designed around cognitive science.
              </h2>
            </div>

            <div className="ws-workflow-grid">
              {LEARNING_STEPS.map((step) => (
                <article key={step.num} className="ws-workflow-card">
                  <span className="ws-workflow-step">{step.num}</span>
                  <h3>{step.title}</h3>
                  <p>{step.desc}</p>
                </article>
              ))}
            </div>

            <div className="trust-split" style={{ marginTop: 32 }}>
              <div className="trust-panel">
                <h3 className="trust-panel-head">Built for honest understanding</h3>
                <ul className="trust-panel-list">
                  <li>
                    <strong>Active reasoning first</strong> — Prompts guide your next step instead of handing over copy-paste answers.
                  </li>
                  <li>
                    <strong>Prerequisite gap checks</strong> — Detects foundational weak spots before advanced chapters compound errors.
                  </li>
                  <li>
                    <strong>Ad-free &amp; private</strong> — Zero ad networks and zero selling of student profiles or mistakes.
                  </li>
                </ul>
              </div>
              <div className="trust-panel boundaries">
                <h3 className="trust-panel-head">Clear boundaries</h3>
                <ul className="trust-panel-list">
                  <li>
                    <strong>Supports teachers &amp; schools</strong> — Designed as a self-study companion alongside your classes and textbooks.
                  </li>
                  <li>
                    <strong>Verify official exam notices</strong> — Always confirm board exam dates and prescribed syllabus circulars with official portals.
                  </li>
                  <li>
                    <strong>Works cleanly on desktop &amp; mobile</strong> — Switch seamlessly between light and dark study themes.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── FINAL STUDY CTA ────────────────────────────────────────────────────── */}
        <section className="land-section" aria-labelledby="study-final-cta">
          <div className="landing-wrap">
            <div className="land-final-cta">
              <div className="land-eyebrow">Begin Studying</div>
              <h2 id="study-final-cta" className="land-final-title">
                Build understanding you can rely on when it matters.
              </h2>
              <p className="land-final-lede">
                Create your free Study account, choose your curriculum, and start your first guided
                session in Learning Hub, Arena, or AI Tutor.
              </p>

              <div className="land-final-actions">
                <Link href="/signup" className="land-btn land-btn-primary">
                  <span>Start Learning Free →</span>
                </Link>
                <Link href="/learning-hub" className="land-btn land-btn-secondary">
                  <span>Browse Learning Hub</span>
                </Link>
                <Link href="/arena" className="land-btn land-btn-secondary">
                  <span>Try Arena</span>
                </Link>
              </div>

              <div className="land-final-note">
                Free to start · No credit card · Also explore{" "}
                <CrossOriginLink product="main" path="/">
                  Learning Allied Universal Workspace (learningallied.world) ↗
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
