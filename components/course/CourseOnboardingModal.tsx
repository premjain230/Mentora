"use client";

import React, { useState } from "react";
import type { ExperienceLevel } from "@/lib/course/catalog";

export interface CourseOnboardingState {
  completed: boolean;
  knownTech: string[];
  levelByTech: Record<string, ExperienceLevel>;
  goal: string;
  skippedPathIds: string[];
  completedAt: string;
}

const TECH_OPTIONS = [
  { id: "python", label: "Python" },
  { id: "artificial-intelligence", label: "Artificial Intelligence" },
  { id: "html", label: "HTML" },
  { id: "css", label: "CSS" },
  { id: "javascript", label: "JavaScript" },
  { id: "react", label: "React" },
  { id: "java", label: "Java" },
];

const QUICK_DIAGNOSTIC: Record<string, { q: string; options: string[]; answerIdx: number }> = {
  python: {
    q: "What does a Python list comprehension `[x*2 for x in range(3)]` return?",
    options: ["[0, 2, 4]", "[2, 4, 6]", "(0, 2, 4)"],
    answerIdx: 0,
  },
  javascript: {
    q: "Which array method returns a NEW array containing only elements that pass a test?",
    options: [".forEach()", ".filter()", ".push()"],
    answerIdx: 1,
  },
  html: {
    q: "Which element best represents the primary unique content of a page?",
    options: ["<div>", "<main>", "<span>"],
    answerIdx: 1,
  },
  react: {
    q: "Which hook stores local interactive state inside a function component?",
    options: ["useState", "useStyle", "useClass"],
    answerIdx: 0,
  },
};

export const ONBOARDING_STORAGE_KEY = "la-course-onboarding-swdev-v1";

export function loadLocalOnboarding(): CourseOnboardingState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.completed) return parsed as CourseOnboardingState;
  } catch {}
  return null;
}

export function CourseOnboardingModal({
  open,
  initial,
  onSave,
  onClose,
}: {
  open: boolean;
  initial?: CourseOnboardingState | null;
  onSave: (state: CourseOnboardingState) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string[]>(initial?.knownTech || []);
  const [levels, setLevels] = useState<Record<string, ExperienceLevel>>(initial?.levelByTech || {});
  const [goal, setGoal] = useState(initial?.goal || "");
  const [diagnosticAnswers, setDiagnosticAnswers] = useState<Record<string, number>>({});
  const [showDiagnostic, setShowDiagnostic] = useState(false);

  if (!open) return null;

  const toggleTech = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      return [...prev, id];
    });
    setLevels((prev) => ({ ...prev, [id]: prev[id] || "familiar" }));
  };

  const handleFinish = () => {
    // Only mark introductory chapters skipped for tech the user declared as experienced (or passed quick check)
    const skippedPathIds = selected.filter((id) => {
      const diag = QUICK_DIAGNOSTIC[id];
      if (showDiagnostic && diag && diagnosticAnswers[id] !== undefined) {
        return diagnosticAnswers[id] === diag.answerIdx;
      }
      return levels[id] === "experienced";
    });

    const state: CourseOnboardingState = {
      completed: true,
      knownTech: selected,
      levelByTech: levels,
      goal: goal.trim(),
      skippedPathIds,
      completedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(state));
    } catch {}
    onSave(state);
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 120,
        background: "rgba(0,0,0,0.62)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="course-onboarding-title"
    >
      <div
        style={{
          width: "100%",
          maxWidth: 620,
          maxHeight: "90vh",
          overflowY: "auto",
          borderRadius: 18,
          background: "var(--bg-card)",
          border: "1px solid var(--border-strong)",
          padding: 24,
          color: "var(--text-primary)",
          boxShadow: "var(--shadow-lg)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
              Software Development · Personalization
            </div>
            <h2 id="course-onboarding-title" style={{ margin: "6px 0 4px", fontSize: "1.4rem", letterSpacing: "-0.02em" }}>
              What do you already know?
            </h2>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
              Select technologies you already have experience with. We won&apos;t force you to repeat beginner chapters — anything skipped is transparently marked as prior knowledge (never as completed coursework).
            </p>
          </div>
          <button type="button" className="ws-btn ws-btn-sm" onClick={onClose}>
            Skip
          </button>
        </div>

        <div style={{ marginTop: 18, display: "grid", gap: 8 }}>
          {TECH_OPTIONS.map((tech) => {
            const active = selected.includes(tech.id);
            const lvl = levels[tech.id] || "familiar";
            return (
              <div
                key={tech.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: `1px solid ${active ? "var(--text-primary)" : "var(--border)"}`,
                  background: active ? "var(--bg-active)" : "var(--bg-elevated)",
                }}
              >
                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13.5, fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleTech(tech.id)}
                  />
                  <span>{tech.label}</span>
                </label>
                {active ? (
                  <div style={{ display: "inline-flex", gap: 4 }}>
                    {(["beginner", "familiar", "experienced"] as ExperienceLevel[]).map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setLevels((prev) => ({ ...prev, [tech.id]: item }))}
                        style={{
                          padding: "4px 9px",
                          borderRadius: 999,
                          fontSize: 11.5,
                          cursor: "pointer",
                          border: "1px solid var(--border)",
                          background: lvl === item ? "var(--btn-primary-bg)" : "var(--bg-card)",
                          color: lvl === item ? "var(--btn-primary-fg)" : "var(--text-secondary)",
                        }}
                      >
                        {item[0].toUpperCase() + item.slice(1)}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <div style={{ marginTop: 16 }}>
          <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
            What do you want to build or learn next? (optional)
          </label>
          <input
            type="text"
            className="ws-input"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="e.g. Build a full-stack React + Python app or prepare for internships"
          />
        </div>

        {selected.some((id) => Boolean(QUICK_DIAGNOSTIC[id])) ? (
          <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--border)" }}>
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              onClick={() => setShowDiagnostic((v) => !v)}
            >
              {showDiagnostic ? "Hide optional quick check" : "Optional: Validate with a quick diagnostic check"}
            </button>
            {showDiagnostic ? (
              <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 12 }}>
                {selected
                  .filter((id) => Boolean(QUICK_DIAGNOSTIC[id]))
                  .map((id) => {
                    const q = QUICK_DIAGNOSTIC[id];
                    return (
                      <div key={id} style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-elevated)" }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 8 }}>
                          {TECH_OPTIONS.find((t) => t.id === id)?.label}: {q.q}
                        </div>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {q.options.map((opt, idx) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setDiagnosticAnswers((prev) => ({ ...prev, [id]: idx }))}
                              style={{
                                padding: "5px 10px",
                                borderRadius: 8,
                                fontSize: 12,
                                cursor: "pointer",
                                border: "1px solid var(--border-strong)",
                                background: diagnosticAnswers[id] === idx ? "var(--btn-primary-bg)" : "var(--bg-card)",
                                color: diagnosticAnswers[id] === idx ? "var(--btn-primary-fg)" : "var(--text-primary)",
                              }}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : null}
          </div>
        ) : null}

        <div style={{ marginTop: 20, display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button type="button" className="ws-btn ws-btn-sm" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" onClick={handleFinish}>
            Personalize My Courses
          </button>
        </div>
      </div>
    </div>
  );
}
