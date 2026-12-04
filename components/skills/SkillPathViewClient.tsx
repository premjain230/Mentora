"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { initFirebase } from "@/lib/firebase";
import { fetchSkillPathProgress } from "@/lib/skills/client";
import type { SkillCategory, SkillPath, SkillPathProgress } from "@/lib/skills/types";
import { WorkspaceTopbar } from "@/components/workspace/UiPrimitives";

export function SkillPathViewClient({
  category,
  path,
}: {
  category: SkillCategory;
  path: SkillPath;
}) {
  const [progress, setProgress] = useState<SkillPathProgress | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let mounted = true;
    let unsub: (() => void) | undefined;

    const load = async (hasUser: boolean) => {
      if (!hasUser) {
        if (mounted) setProgress(null);
        return;
      }
      try {
        const data = await fetchSkillPathProgress(path.id);
        if (mounted) setProgress(data);
      } catch {
        // Non-blocking
      }
    };

    initFirebase()
      .then(({ auth }) => {
        if (!auth) return;
        const ok = Boolean(auth.currentUser);
        if (mounted) setSignedIn(ok);
        load(ok);
        unsub = auth.onAuthStateChanged((u) => {
          if (mounted) setSignedIn(Boolean(u));
          load(Boolean(u));
        });
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (unsub) unsub();
    };
  }, [path.id]);

  const completedIds = progress?.completedLessonIds || [];
  const totalCount = path.lessons.length;
  const completedCount = completedIds.length;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const nextLesson =
    path.lessons.find((l) => !completedIds.includes(l.id)) || path.lessons[0];
  const basePath = `/skills/${category.slug}/${path.slug}`;

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Dashboard", href: "/home" },
          { label: "Skills", href: "/skills" },
          { label: category.shortName, href: `/skills/${category.slug}` },
          { label: path.title.split(":")[0] },
        ]}
        actions={
          <div style={{ display: "flex", gap: 8 }}>
            {category.slug === "programming" && (
              <Link href="/skills/studio" className="ws-btn ws-btn-sm">
                Code Studio
              </Link>
            )}
            {nextLesson && (
              <Link href={`${basePath}/${nextLesson.slug}`} className="ws-btn ws-btn-primary ws-btn-sm">
                {completedCount > 0 ? "Continue Lesson →" : "Start Lesson 1 →"}
              </Link>
            )}
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div className="ws-page-head" style={{ marginBottom: 0 }}>
            <div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                <span className="ws-pill ws-pill-ok">Beginner Friendly</span>
                <span className="ws-pill">{totalCount} Quick Steps</span>
                <span className="ws-pill">~{Math.max(15, Math.round((path.lessons.reduce((s, l) => s + l.estimatedMinutes, 0))))} min total</span>
              </div>
              <h1 className="ws-h1">{path.title}</h1>
              <p className="ws-subtitle">{path.subtitle}</p>
            </div>
          </div>

          {/* Simple Progress Bar + Quick Start Panel */}
          <div
            className="ws-panel"
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
            }}
          >
            <div style={{ flex: "1 1 280px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, marginBottom: 8 }}>
                <strong style={{ color: "var(--text-primary)" }}>
                  {signedIn
                    ? `${completedCount} of ${totalCount} steps done (${pct}%)`
                    : `Step-by-step track · ~${path.lessons[0]?.estimatedMinutes || 8} min first step`}
                </strong>
                <div style={{ display: "flex", gap: 8 }}>
                  {progress?.streakDays ? (
                    <span className="ws-pill">{progress.streakDays}d streak 🔥</span>
                  ) : null}
                  {progress?.xp ? (
                    <span className="ws-pill ws-pill-accent">{progress.xp} XP</span>
                  ) : null}
                </div>
              </div>
              <div className="ws-progress-track">
                <div className="ws-progress-fill" style={{ width: `${Math.max(4, pct)}%` }} />
              </div>
            </div>

            {nextLesson && (
              <Link href={`${basePath}/${nextLesson.slug}`} className="ws-btn ws-btn-primary">
                {completedCount > 0 ? "Continue Next Step →" : "Start Easy Step 1 →"}
              </Link>
            )}
          </div>

          {/* Modules & Interactive Steps — Right at the top so learners can start immediately */}
          <section aria-label="Curriculum steps">
            <div className="ws-section-head">
              <h2 className="ws-section-title">Interactive Steps</h2>
              <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Pick any step to practice — zero setup needed
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {path.modules.map((mod, mIdx) => {
                const modLessons = path.lessons.filter((l) => mod.lessonSlugs.includes(l.slug));
                return (
                  <section key={mod.id} className="ws-panel">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 4 }}>
                      <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "var(--text-primary)" }}>
                        {mIdx + 1}. {mod.title.replace(/^Module \d+:\s*/i, "")}
                      </h3>
                      <span className="ws-pill" style={{ textTransform: "capitalize" }}>
                        {mod.level}
                      </span>
                    </div>
                    <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)" }}>
                      {mod.description}
                    </p>

                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {modLessons.map((lesson, lIdx) => {
                        const isDone = completedIds.includes(lesson.id);
                        const globalIndex = path.lessons.findIndex((x) => x.id === lesson.id) + 1;
                        return (
                          <Link
                            key={lesson.id}
                            href={`${basePath}/${lesson.slug}`}
                            className="skills-lesson-row"
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                              <span
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: "50%",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  fontSize: 12.5,
                                  fontWeight: 700,
                                  flexShrink: 0,
                                  background: isDone ? "rgba(16, 185, 129, 0.16)" : "var(--accent-soft)",
                                  color: isDone ? "var(--green, #10b981)" : "var(--accent)",
                                }}
                              >
                                {isDone ? "✓" : globalIndex || lIdx + 1}
                              </span>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2, flexWrap: "wrap" }}>
                                  <span style={{ fontWeight: 600, fontSize: 14, color: "var(--text-primary)" }}>
                                    {lesson.title}
                                  </span>
                                  <span className="ws-pill">{lesson.estimatedMinutes} min</span>
                                  {globalIndex === 1 && !isDone && (
                                    <span className="ws-pill ws-pill-ok">Easy Start</span>
                                  )}
                                </div>
                                <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                                  {lesson.summary}
                                </div>
                              </div>
                            </div>
                            <span style={{ color: "var(--accent)", fontSize: 12.5, fontWeight: 600, flexShrink: 0 }}>
                              {isDone ? "Review →" : "Try Now →"}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </section>

          {/* Compact Track Details at Bottom */}
          <details className="ws-panel" style={{ cursor: "pointer" }}>
            <summary style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text-primary)" }}>
              Track overview &amp; what you will learn ({path.objectives.length} goals)
            </summary>
            <div className="ws-grid-2" style={{ marginTop: 12, cursor: "default" }}>
              <div>
                <h2 style={{ fontSize: 13.5, margin: "0 0 8px", color: "var(--text-primary)" }}>
                  What you will learn
                </h2>
                <ul style={{ margin: 0, paddingLeft: 18, color: "var(--text-secondary)", fontSize: 13, lineHeight: 1.7 }}>
                  {path.objectives.map((obj) => (
                    <li key={obj}>{obj}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 style={{ fontSize: 13.5, margin: "0 0 8px", color: "var(--text-primary)" }}>
                  Good to know
                </h2>
                <ul style={{ margin: "0 0 10px", paddingLeft: 18, color: "var(--text-secondary)", fontSize: 13, lineHeight: 1.7 }}>
                  {path.prerequisites.map((pre) => (
                    <li key={pre}>{pre}</li>
                  ))}
                </ul>
                <div style={{ fontSize: 12.5, color: "var(--accent)", fontWeight: 500 }}>
                  {path.runtimeType === "web"
                    ? "Runs interactively right in your browser"
                    : "Runs interactive Python right in your browser — nothing to install"}
                </div>
              </div>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
