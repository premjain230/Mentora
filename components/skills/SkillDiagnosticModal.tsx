"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

type GoalChoice = "code" | "data-ai" | "design" | "growth";
type LevelChoice = "starter" | "intermediate";

interface Recommendation {
  title: string;
  reason: string;
  pathHref: string;
  firstLessonHref: string;
  runtimeLabel: string;
}

function computeRecommendation(goal: GoalChoice, level: LevelChoice): Recommendation {
  if (goal === "code") {
    if (level === "starter") {
      return {
        title: "Web Development Foundations: HTML, CSS & JavaScript",
        reason: "Visual, immediate feedback in the live browser preview—ideal for building your first interactive project.",
        pathHref: "/skills/programming/web-development",
        firstLessonHref: "/skills/programming/web-development/html-document-structure",
        runtimeLabel: "HTML · CSS · JS Live Preview",
      };
    }
    return {
      title: "JavaScript Problem Solving & Data Logic",
      reason: "Sharpen pure functions, array pipelines, and immutable state logic with instant unit assertions.",
      pathHref: "/skills/programming/javascript-algorithms",
      firstLessonHref: "/skills/programming/javascript-algorithms/functions-and-scope",
      runtimeLabel: "JavaScript Sandbox",
    };
  }
  if (goal === "data-ai") {
    if (level === "starter") {
      return {
        title: "Python Programming Fundamentals",
        reason: "Python is the backbone of AI and data work. Master variables, loops, functions, and dictionaries interactively.",
        pathHref: "/skills/programming/python",
        firstLessonHref: "/skills/programming/python/variables-and-data-types",
        runtimeLabel: "Python 3 WebAssembly",
      };
    }
    return {
      title: "SQL & Relational Data Querying",
      reason: "Query live relational tables using real in-browser SQLite—from filtering and GROUP BY to multi-table JOINs.",
      pathHref: "/skills/data-science/sql-foundations",
      firstLessonHref: "/skills/data-science/sql-foundations/select-and-where-filtering",
      runtimeLabel: "SQLite SQL Engine",
    };
  }
  if (goal === "design") {
    return {
      title: "UI/UX Design Systems & Accessibility",
      reason: "Calibrate spacing tokens, WCAG contrast ratios, and responsive layouts with real-time component previews.",
      pathHref: "/skills/ui-ux-design/ui-ux-design-systems",
      firstLessonHref: "/skills/ui-ux-design/ui-ux-design-systems/design-tokens-spacing-scale",
      runtimeLabel: "Interactive Design Workbench",
    };
  }
  return {
    title: "Structured Prompt Engineering & Verification",
    reason: "Design reliable Role/Context/Constraint prompts, strict JSON schemas, and hallucination checks.",
    pathHref: "/skills/ai-productivity/prompt-engineering-lab",
    firstLessonHref: "/skills/ai-productivity/prompt-engineering-lab/role-context-constraints-builder",
    runtimeLabel: "Prompt Lab & Code Sandbox",
  };
}

export function SkillDiagnosticModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [goal, setGoal] = useState<GoalChoice | null>(null);
  const [level, setLevel] = useState<LevelChoice | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const rec = goal && level ? computeRecommendation(goal, level) : null;

  return (
    <div
      className="ws-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Find your starting skill path"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ws-modal">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--accent)" }}>
              Skill Diagnostic
            </div>
            <h2 style={{ margin: "2px 0 0", fontSize: 18, color: "var(--text-primary)" }}>
              Find your best starting path
            </h2>
          </div>
          <button type="button" className="ws-btn ws-btn-ghost ws-btn-sm" onClick={onClose} aria-label="Close modal">
            ✕
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 8 }}>
              1. What do you want to build or master first?
            </div>
            <div className="ws-grid-2" style={{ gap: 8 }}>
              {(
                [
                  { id: "code", title: "Software & Web Apps", sub: "HTML, CSS, JavaScript & logic" },
                  { id: "data-ai", title: "Python, SQL & AI", sub: "Data querying, Python & ML" },
                  { id: "design", title: "UI/UX & Visual Design", sub: "Design tokens, contrast & SVG" },
                  { id: "growth", title: "AI Workflows & Growth", sub: "Prompting, SEO & strategy" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setGoal(item.id)}
                  className={`skills-diag-choice ${goal === item.id ? "active" : ""}`}
                >
                  <strong>{item.title}</strong>
                  <span>{item.sub}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", marginBottom: 8 }}>
              2. Where are you starting from?
            </div>
            <div className="ws-grid-2" style={{ gap: 8 }}>
              <button
                type="button"
                onClick={() => setLevel("starter")}
                className={`skills-diag-choice ${level === "starter" ? "active" : ""}`}
              >
                <strong>Starting Fresh</strong>
                <span>Guide me step by step from the fundamentals</span>
              </button>
              <button
                type="button"
                onClick={() => setLevel("intermediate")}
                className={`skills-diag-choice ${level === "intermediate" ? "active" : ""}`}
              >
                <strong>Know the Basics</strong>
                <span>Take me straight to applied challenges &amp; logic</span>
              </button>
            </div>
          </div>

          {rec && (
            <div className="skills-goal-box" style={{ marginBottom: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
                <span className="skills-goal-eyebrow" style={{ margin: 0 }}>
                  Recommended Track
                </span>
                <span className="ws-pill">{rec.runtimeLabel}</span>
              </div>
              <div style={{ fontSize: 15, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>
                {rec.title}
              </div>
              <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                {rec.reason}
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Link href={rec.firstLessonHref} className="ws-btn ws-btn-primary ws-btn-sm" onClick={onClose}>
                  Launch Step 1 →
                </Link>
                <Link href={rec.pathHref} className="ws-btn ws-btn-sm" onClick={onClose}>
                  View Syllabus
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
