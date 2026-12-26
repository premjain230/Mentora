"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

type StageTabId = "learn" | "build" | "notebook" | "practice" | "jarvis";

interface StageTab {
  id: StageTabId;
  label: string;
  url: string;
  badge: string;
  title: string;
  subtitle: string;
  href: string;
  cta: string;
}

const STAGE_TABS: StageTab[] = [
  {
    id: "learn",
    label: "Courses",
    url: "learningallied.world/course",
    badge: "Expanding Catalog",
    title: "Structured courses built for mastery",
    subtitle:
      "Start with prior-knowledge onboarding so you skip what you already know — with interactive lessons, Code Studio, and new courses added continuously.",
    href: "/course",
    cta: "Explore Courses",
  },
  {
    id: "build",
    label: "Build Studio",
    url: "learningallied.world/build",
    badge: "Plain English → Live App",
    title: "Go from idea to live app in seconds",
    subtitle:
      "Describe what you want to create and Jarvis generates a live previewable app right beside your chat — ready to iterate, export, and ship.",
    href: "/chat?mode=jarvis&build=1",
    cta: "Start Building",
  },
  {
    id: "notebook",
    label: "Notebook",
    url: "learningallied.world/notebook",
    badge: "Visual Thinking",
    title: "Map ideas, connect notes, execute plans",
    subtitle:
      "Write structured notes, build visual concept maps and flowcharts, and turn any outline into a tracked plan with one click.",
    href: "/notebook",
    cta: "Open Notebook",
  },
  {
    id: "practice",
    label: "Live Practice",
    url: "learningallied.world/crucible",
    badge: "Crucible Simulations",
    title: "Rehearse high-stakes moments live",
    subtitle:
      "Practice job interviews, technical rounds, investor pitches, vivas, and negotiations — or just tell AI Chat & Jarvis you need live practice.",
    href: "/crucible",
    cta: "Try Live Practice",
  },
  {
    id: "jarvis",
    label: "AI & Jarvis",
    url: "learningallied.world/jarvis",
    badge: "Context-Aware AI",
    title: "One AI workspace that knows your work",
    subtitle:
      "Switch between Turbo, Auto, and Request Review modes, choose Gemini, NVIDIA, or OpenAI models, and turn on neuroscience-backed Study Mode anytime.",
    href: "/chat",
    cta: "Open AI Chat",
  },
];

function StageVisual({ tab }: { tab: StageTabId }) {
  if (tab === "learn") {
    return (
      <div className="la-stage-visual">
        <svg viewBox="0 0 380 180" fill="none" className="la-stage-svg" aria-hidden="true">
          <rect x="10" y="14" width="360" height="152" rx="14" className="la-svg-card" />
          {/* Progress track */}
          <path d="M46 66 H334" className="la-svg-track" strokeWidth="4" strokeLinecap="round" />
          <path d="M46 66 H232" className="la-svg-accent-stroke" strokeWidth="4" strokeLinecap="round" />
          {/* Nodes */}
          {[
            { x: 46, label: "Basics", done: true },
            { x: 138, label: "Core", done: true },
            { x: 232, label: "Projects", done: true },
            { x: 334, label: "Mastery", done: false },
          ].map((n) => (
            <g key={n.label}>
              <circle
                cx={n.x}
                cy="66"
                r="10"
                className={n.done ? "la-svg-accent-fill" : "la-svg-node-idle"}
              />
              {n.done && (
                <path
                  d={`M${n.x - 4} 66 l2.5 2.5 5-5`}
                  stroke="#fff"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              <text x={n.x} y="92" textAnchor="middle" className="la-svg-label">
                {n.label}
              </text>
            </g>
          ))}
          {/* Course pills */}
          {["Python", "AI", "Web Dev", "React", "+ More"].map((c, i) => (
            <g key={c}>
              <rect
                x={28 + i * 66}
                y="114"
                width="58"
                height="28"
                rx="8"
                className={i === 4 ? "la-svg-pill-dashed" : "la-svg-pill"}
              />
              <text x={57 + i * 66} y="132" textAnchor="middle" className="la-svg-label-sm">
                {c}
              </text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  if (tab === "build") {
    return (
      <div className="la-stage-visual">
        <svg viewBox="0 0 380 180" fill="none" className="la-stage-svg" aria-hidden="true">
          {/* Code side */}
          <rect x="10" y="14" width="166" height="152" rx="14" className="la-svg-card" />
          <rect x="24" y="30" width="54" height="7" rx="3.5" className="la-svg-accent-fill" />
          <rect x="24" y="48" width="118" height="6" rx="3" className="la-svg-bar" />
          <rect x="36" y="62" width="96" height="6" rx="3" className="la-svg-bar-soft" />
          <rect x="36" y="76" width="112" height="6" rx="3" className="la-svg-bar-soft" />
          <rect x="24" y="96" width="82" height="6" rx="3" className="la-svg-accent-fill" opacity="0.55" />
          <rect x="36" y="110" width="104" height="6" rx="3" className="la-svg-bar" />
          <rect x="24" y="134" width="66" height="18" rx="9" className="la-svg-accent-fill" opacity="0.18" />
          <text x="57" y="146" textAnchor="middle" className="la-svg-label-accent">
            Live Build
          </text>
          {/* Arrow */}
          <path d="M180 90 h20 m-5 -5 l5 5 -5 5" className="la-svg-accent-stroke" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          {/* Preview side */}
          <rect x="204" y="14" width="166" height="152" rx="14" className="la-svg-card" />
          <rect x="218" y="28" width="138" height="44" rx="10" className="la-svg-accent-fill" opacity="0.14" />
          <rect x="230" y="42" width="76" height="7" rx="3.5" className="la-svg-accent-fill" />
          <rect x="230" y="55" width="54" height="5" rx="2.5" className="la-svg-bar" />
          <rect x="218" y="84" width="65" height="66" rx="10" className="la-svg-pill" />
          <rect x="291" y="84" width="65" height="66" rx="10" className="la-svg-pill" />
          <circle cx="250" cy="108" r="10" className="la-svg-accent-fill" opacity="0.35" />
          <circle cx="323" cy="108" r="10" className="la-svg-accent-fill" opacity="0.6" />
          <rect x="232" y="128" width="36" height="5" rx="2.5" className="la-svg-bar" />
          <rect x="305" y="128" width="36" height="5" rx="2.5" className="la-svg-bar" />
        </svg>
      </div>
    );
  }

  if (tab === "notebook") {
    return (
      <div className="la-stage-visual">
        <svg viewBox="0 0 380 180" fill="none" className="la-stage-svg" aria-hidden="true">
          <rect x="10" y="14" width="360" height="152" rx="14" className="la-svg-card" />
          {/* Edges */}
          <path d="M190 54 C140 54, 118 90, 96 112" className="la-svg-accent-stroke" strokeWidth="2" opacity="0.65" />
          <path d="M190 54 C240 54, 262 90, 284 112" className="la-svg-accent-stroke" strokeWidth="2" opacity="0.65" />
          <path d="M190 70 V116" className="la-svg-track" strokeWidth="2" strokeDasharray="4 4" />
          {/* Center node */}
          <rect x="132" y="34" width="116" height="36" rx="10" className="la-svg-accent-fill" />
          <text x="190" y="56" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="700">
            Core Idea
          </text>
          {/* Child nodes */}
          <rect x="38" y="108" width="102" height="36" rx="10" className="la-svg-pill" />
          <text x="89" y="130" textAnchor="middle" className="la-svg-label">
            Mental Model
          </text>
          <rect x="148" y="108" width="84" height="36" rx="10" className="la-svg-pill" />
          <text x="190" y="130" textAnchor="middle" className="la-svg-label">
            Notes
          </text>
          <rect x="240" y="108" width="102" height="36" rx="10" className="la-svg-pill" />
          <text x="291" y="130" textAnchor="middle" className="la-svg-label">
            Action Plan
          </text>
        </svg>
      </div>
    );
  }

  if (tab === "practice") {
    return (
      <div className="la-stage-visual">
        <svg viewBox="0 0 380 180" fill="none" className="la-stage-svg" aria-hidden="true">
          <rect x="10" y="14" width="360" height="152" rx="14" className="la-svg-card" />
          {/* Voice waveform */}
          {[24, 42, 68, 92, 54, 80, 102, 74, 46, 86, 62, 34, 52, 70, 40, 26].map((h, i) => (
            <rect
              key={i}
              x={52 + i * 18}
              y={74 - h / 2}
              width="7"
              height={h}
              rx="3.5"
              className={i >= 5 && i <= 10 ? "la-svg-accent-fill la-wave-bar" : "la-svg-bar"}
              style={{ animationDelay: `${i * 0.08}s` }}
            />
          ))}
          <text x="190" y="144" textAnchor="middle" className="la-svg-label">
            Interview · Pitch · Viva · Negotiation · Live Feedback
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className="la-stage-visual">
      <svg viewBox="0 0 380 180" fill="none" className="la-stage-svg" aria-hidden="true">
        <rect x="10" y="14" width="360" height="152" rx="14" className="la-svg-card" />
        {/* User bubble */}
        <rect x="150" y="30" width="200" height="30" rx="12" className="la-svg-accent-fill" opacity="0.16" />
        <text x="250" y="49" textAnchor="middle" className="la-svg-label-accent">
          &ldquo;Help me plan and build my project&rdquo;
        </text>
        {/* Composer bar mock */}
        <rect x="26" y="78" width="328" height="72" rx="14" className="la-svg-pill" />
        <rect x="42" y="92" width="160" height="7" rx="3.5" className="la-svg-bar" />
        {/* Bottom mode pills */}
        <rect x="42" y="114" width="54" height="22" rx="7" className="la-svg-amber-pill" />
        <text x="69" y="129" textAnchor="middle" className="la-svg-label-amber">
          Turbo
        </text>
        <rect x="102" y="114" width="48" height="22" rx="7" className="la-svg-pill-solid" />
        <text x="126" y="129" textAnchor="middle" className="la-svg-label-sm">
          Auto
        </text>
        <rect x="156" y="114" width="56" height="22" rx="7" className="la-svg-blue-pill" />
        <text x="184" y="129" textAnchor="middle" className="la-svg-label-accent">
          Review
        </text>
        <circle cx="332" cy="125" r="12" className="la-svg-accent-fill" />
        <path d="M332 130 v-10 m-4 4 4-4 4 4" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function HeroInteractiveStage() {
  const [activeId, setActiveId] = useState<StageTabId>("learn");
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActiveId((prev) => {
        const idx = STAGE_TABS.findIndex((t) => t.id === prev);
        return STAGE_TABS[(idx + 1) % STAGE_TABS.length].id;
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, [paused]);

  const active = STAGE_TABS.find((t) => t.id === activeId) || STAGE_TABS[0];

  return (
    <div
      className="sky-mock-stage"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Interactive mode switcher tabs */}
      <div className="la-stage-tabs" role="tablist" aria-label="Preview Learning Allied workspaces">
        {STAGE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === activeId}
            className={`la-stage-tab ${t.id === activeId ? "is-active" : ""}`}
            onClick={() => {
              setActiveId(t.id);
              setPaused(true);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="sky-browser">
        <div className="sky-browser-bar">
          <span className="sky-dot" style={{ background: "#ef4444" }} />
          <span className="sky-dot" style={{ background: "#f59e0b" }} />
          <span className="sky-dot" style={{ background: "#10b981" }} />
          <span className="sky-url">{active.url}</span>
        </div>
        <div className="sky-browser-body la-stage-body">
          <div className="sky-browser-side">
            {STAGE_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveId(t.id);
                  setPaused(true);
                }}
                className={`sky-side-item la-side-btn ${t.id === activeId ? "is-active" : ""}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="sky-browser-main la-stage-main" key={active.id}>
            <div className="la-stage-copy">
              <div className="sky-badge-soft la-stage-badge">{active.badge}</div>
              <h2 className="la-stage-title">{active.title}</h2>
              <p className="sky-muted-copy la-stage-sub">{active.subtitle}</p>
              <Link href={active.href} className="la-stage-cta">
                {active.cta} <span aria-hidden="true">→</span>
              </Link>
            </div>
            <StageVisual tab={active.id} />
          </div>
        </div>
      </div>

      {/* App Dock */}
      <div className="sky-dock" aria-label="Quick app shortcuts">
        <Link href="/notebook" className="sky-dock-item is-main" title="Notebook">Nb</Link>
        <Link href="/course" className="sky-dock-item" title="Courses">&lt;/&gt;</Link>
        <Link href="/chat?mode=jarvis&build=1" className="sky-dock-item" title="Build Studio">Bld</Link>
        <Link href="/chat" className="sky-dock-item" title="AI Chat & Jarvis">AI</Link>
        <Link href="/crucible" className="sky-dock-item" title="Live Practice">Pr</Link>
        <Link href="/collab" className="sky-dock-item" title="Shared Spaces">Co</Link>
      </div>
    </div>
  );
}

const LOOP_STEPS = [
  {
    num: "01",
    title: "Think",
    desc: "Sketch ideas & mental models in your visual Notebook.",
    href: "/notebook",
  },
  {
    num: "02",
    title: "Learn",
    desc: "Master structured courses — skip what you already know.",
    href: "/course",
  },
  {
    num: "03",
    title: "Practice",
    desc: "Rehearse interviews, pitches & vivas live with AI feedback.",
    href: "/crucible",
  },
  {
    num: "04",
    title: "Build",
    desc: "Turn ideas into real websites, apps & projects with Jarvis.",
    href: "/chat?mode=jarvis&build=1",
  },
  {
    num: "05",
    title: "Prove",
    desc: "Ship transparent Proof of Work & verified certificates.",
    href: "/signup",
  },
];

export function CapabilityLoopSection() {
  const [selected, setSelected] = useState(0);

  return (
    <div className="la-loop-wrap">
      <div className="la-loop-grid">
        {LOOP_STEPS.map((step, i) => (
          <Link
            key={step.num}
            href={step.href}
            className={`la-loop-card ${selected === i ? "is-active" : ""}`}
            onMouseEnter={() => setSelected(i)}
            onFocus={() => setSelected(i)}
          >
            <div className="la-loop-num">{step.num}</div>
            <div className="la-loop-title">{step.title}</div>
            <p className="la-loop-desc">{step.desc}</p>
            <span className="la-loop-arrow" aria-hidden="true">→</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
