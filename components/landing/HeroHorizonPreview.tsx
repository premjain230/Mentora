"use client";

import React, { useState } from "react";
import Link from "next/link";

type PreviewTab = "overview" | "practice" | "research" | "planning" | "skills";

const PREVIEW_TABS: {
  id: PreviewTab;
  label: string;
  title: string;
  subtitle: string;
  href: string;
  cta: string;
  cards: { title: string; tag: string; detail: string; href: string }[];
}[] = [
  {
    id: "overview",
    label: "Overview",
    title: "Connected AI Workspace",
    subtitle: "Research, structured plans, live practice, and knowledge in one place.",
    href: "/dashboard",
    cta: "Open Dashboard",
    cards: [
      {
        title: "Live Practice",
        tag: "Roleplay + Rating",
        detail: "Rehearse interviews, investor pitches, and vivas with per-turn AI feedback.",
        href: "/crucible",
      },
      {
        title: "Deep Research & Chat",
        tag: "Cited Sources",
        detail: "Run source-backed investigations and promote threads into action plans.",
        href: "/chat?mode=research",
      },
    ],
  },
  {
    id: "practice",
    label: "Live Practice",
    title: "High-Stakes Conversation Simulator",
    subtitle: "Text or voice simulations with automatic per-turn scoring and debriefs.",
    href: "/crucible",
    cta: "Start Live Practice",
    cards: [
      {
        title: "Investor Pitch · Adversarial",
        tag: "Unit Economics",
        detail: "Defend LTV/CAC, retention cohorts, and moat under skeptical questioning.",
        href: "/crucible?category=investor_pitch",
      },
      {
        title: "Technical Interview · Realistic",
        tag: "Architecture",
        detail: "Walk through system tradeoffs, failure modes, and scaling bottlenecks.",
        href: "/crucible?category=technical_interview",
      },
    ],
  },
  {
    id: "research",
    label: "Deep Research",
    title: "Citation-Accountable Synthesis",
    subtitle: "Validate claims against retrieved sources and save notes to your Library.",
    href: "/chat?mode=research",
    cta: "Launch Research",
    cards: [
      {
        title: "Verified Source Lookup",
        tag: "Crossref + Web",
        detail: "Pin evidence directly to your project without losing source provenance.",
        href: "/research",
      },
      {
        title: "Knowledge Library",
        tag: "Central Vault",
        detail: "Upload PDFs, notes, and reports once and link across every project.",
        href: "/library",
      },
    ],
  },
  {
    id: "planning",
    label: "Planning",
    title: "Human-Approved Roadmaps & Tasks",
    subtitle: "Review AI-proposed plan diffs before any milestone or task changes.",
    href: "/planning",
    cta: "Open Planning",
    cards: [
      {
        title: "Roadmaps & Milestones",
        tag: "6 Templates",
        detail: "Structure phases, dependencies, and schedules with progress tracking.",
        href: "/planning",
      },
      {
        title: "Mental Model Builder",
        tag: "Visual + Socratic",
        detail: "Turn complex plans or code into interactive diagrams and What-If checks.",
        href: "/mental-model",
      },
    ],
  },
  {
    id: "skills",
    label: "Skill Studio",
    title: "Interactive Code & Skill Mastery",
    subtitle: "Write and run HTML, CSS, JavaScript, Python, and SQL right in the browser.",
    href: "/skills",
    cta: "Explore Skills",
    cards: [
      {
        title: "11 Guided Skill Tracks",
        tag: "Live Execution",
        detail: "Practice with real code runners and an embedded AI coding mentor.",
        href: "/skills",
      },
      {
        title: "Skill Portfolio",
        tag: "Track Mastery",
        detail: "Measure completed lessons, active studios, and project builds.",
        href: "/skills/portfolio",
      },
    ],
  },
];

const HORIZON_PILLARS = [
  { label: "Live Practice", href: "/crucible" },
  { label: "Deep Research", href: "/chat?mode=research" },
  { label: "Structured Plans", href: "/planning" },
  { label: "Mental Models", href: "/mental-model" },
  { label: "Code Studio", href: "/skills" },
];

export function HeroHorizonPreview() {
  const [activeTab, setActiveTab] = useState<PreviewTab>("overview");
  const current = PREVIEW_TABS.find((t) => t.id === activeTab) || PREVIEW_TABS[0];

  return (
    <div className="la-horizon-stage">
      {/* Sweeping Layered SVG Horizon Backdrop */}
      <div className="la-horizon-backdrop" aria-hidden="true">
        <div className="la-horizon-sky" />
        <svg
          className="la-horizon-hills"
          viewBox="0 0 1440 420"
          preserveAspectRatio="none"
          fill="none"
        >
          <defs>
            <linearGradient id="laHillBack" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--la-accent)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--la-surface-2)" stopOpacity="0.85" />
            </linearGradient>
            <linearGradient id="laHillMid" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--la-accent)" stopOpacity="0.34" />
              <stop offset="100%" stopColor="var(--la-surface-3)" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="laHillFront" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--la-surface-2)" stopOpacity="0.96" />
              <stop offset="100%" stopColor="var(--la-bg)" stopOpacity="1" />
            </linearGradient>
          </defs>
          {/* Distant ridge */}
          <path
            d="M0 175 C 240 110, 480 220, 740 165 C 980 115, 1210 190, 1440 135 L1440 420 L0 420 Z"
            fill="url(#laHillBack)"
          />
          {/* Mid rolling hill */}
          <path
            d="M0 220 C 310 155, 580 295, 920 215 C 1150 160, 1300 200, 1440 175 L1440 420 L0 420 Z"
            fill="url(#laHillMid)"
          />
          {/* Foreground sweep */}
          <path
            d="M0 280 C 380 235, 760 335, 1140 265 C 1290 238, 1380 250, 1440 242 L1440 420 L0 420 Z"
            fill="url(#laHillFront)"
          />
        </svg>
      </div>

      {/* Centered Elevated App Window Frame */}
      <div className="landing-wrap la-horizon-inner">
        <div className="la-horizon-window" role="region" aria-label="Interactive workspace preview">
          {/* Window Chrome */}
          <div className="la-win-bar">
            <div className="la-win-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="la-win-url">learningallied.world</div>
            <Link href={current.href} className="la-win-cta">
              {current.cta} →
            </Link>
          </div>

          {/* Window Body: Sidebar + Main Content */}
          <div className="la-win-body">
            <aside className="la-win-sidebar" aria-label="Workspace modules">
              <div className="la-win-brand">Learning Allied</div>
              <div className="la-win-nav">
                {PREVIEW_TABS.map((tab) => {
                  const isSel = tab.id === activeTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      className={`la-win-nav-item ${isSel ? "is-active" : ""}`}
                      onClick={() => setActiveTab(tab.id)}
                    >
                      <span className="la-win-nav-dot" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </aside>

            <div className="la-win-main">
              <div className="la-win-head">
                <div>
                  <h2 className="la-win-title">{current.title}</h2>
                  <p className="la-win-sub">{current.subtitle}</p>
                </div>
                <Link href="/signup" className="land-btn land-btn-primary la-win-start">
                  Start Free
                </Link>
              </div>

              {/* Clean SVG Sparkline / Metric Bar */}
              <div className="la-win-metrics">
                <div className="la-win-metric-pill">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="M2.5 11.5L6 8l2.5 2.5L13.5 5" stroke="var(--la-accent)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>Workspace Momentum</span>
                </div>
                <div className="la-win-metric-pill">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <circle cx="8" cy="8" r="5.5" stroke="var(--la-ok)" strokeWidth="1.5" />
                    <path d="M5.75 8.25L7.25 9.75 10.5 6.5" stroke="var(--la-ok)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>Citation &amp; Diff Verified</span>
                </div>
                <div className="la-win-metric-pill">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <rect x="2.5" y="3.5" width="11" height="9" rx="2" stroke="currentColor" strokeWidth="1.4" />
                    <path d="M5.5 7h5M5.5 9.5h3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                  <span>Private User Scope</span>
                </div>
              </div>

              {/* Two Real Interactive Cards */}
              <div className="la-win-cards">
                {current.cards.map((c) => (
                  <Link key={c.title} href={c.href} className="la-win-card">
                    <div className="la-win-card-top">
                      <strong>{c.title}</strong>
                      <span className="la-win-card-tag">{c.tag}</span>
                    </div>
                    <p>{c.detail}</p>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom 5-Item Capability Strip (Real Learning Allied Modules) */}
        <nav className="la-horizon-strip" aria-label="Core workspace capabilities">
          {HORIZON_PILLARS.map((item) => (
            <Link key={item.label} href={item.href} className="la-horizon-strip-item">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="8" cy="8" r="3" fill="var(--la-accent)" />
                <circle cx="8" cy="8" r="6.5" stroke="var(--la-accent)" strokeOpacity="0.4" />
              </svg>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
