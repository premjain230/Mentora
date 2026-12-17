"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { initFirebase } from "@/lib/firebase";
import { fetchSkillPathProgress } from "@/lib/skills/client";
import { loadLocalMomentum } from "@/lib/skills/engagement";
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
  const [localDoneIds, setLocalDoneIds] = useState<string[]>([]);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    setLocalDoneIds(loadLocalMomentum().completedIds);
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

  const completedSet = useMemo(() => {
    const s = new Set<string>(localDoneIds);
    for (const id of progress?.completedLessonIds || []) s.add(id);
    return s;
  }, [localDoneIds, progress]);

  const totalCount = path.lessons.length;
  const completedCount = path.lessons.filter((l) => completedSet.has(l.id)).length;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const nextLesson =
    path.lessons.find((l) => !completedSet.has(l.id)) || path.lessons[0];
  const basePath = `/skills/${category.slug}/${path.slug}`;
  const isCodeWorkspace =
    category.slug === "programming" || path.runtimeType === "sql" || path.runtimeType === "javascript";

  const studioHref =
    path.runtimeType === "sql"
      ? "/skills/studio?template=sql"
      : path.runtimeType === "javascript"
      ? "/skills/studio?template=javascript"
      : path.runtimeType === "web"
      ? "/skills/studio?template=web"
      : "/skills/studio";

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
            {isCodeWorkspace && (
              <Link href={studioHref} className="ws-btn ws-btn-sm" aria-label="Code Studio" title="Code Studio">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />
                </svg>
                <span className="ws-btn-label">Code Studio</span>
              </Link>
            )}
            {nextLesson && (
              <Link
                href={`${basePath}/${nextLesson.slug}`}
                className="ws-btn ws-btn-primary ws-btn-sm"
                aria-label={completedCount > 0 ? "Continue lesson" : "Start Step 1"}
                title={completedCount > 0 ? "Continue lesson" : "Start Step 1"}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="6 3 20 12 6 21 6 3" />
                </svg>
                <span className="ws-btn-label">{completedCount > 0 ? "Continue →" : "Start Step 1 →"}</span>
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
                <span className="ws-pill ws-pill-accent">
                  {path.runtimeType === "sql"
                    ? "SQLite SQL"
                    : path.runtimeType === "javascript"
                    ? "JavaScript"
                    : path.runtimeType === "python"
                    ? "Python 3"
                    : "HTML · CSS · JS"}
                </span>
                <span className="ws-pill">{path.level}</span>
                <span className="ws-pill">{totalCount} Steps</span>
                <span className="ws-pill">
                  ~{Math.max(15, path.lessons.reduce((s, l) => s + l.estimatedMinutes, 0))} min total
                </span>
              </div>
              <h1 className="ws-h1">{path.title}</h1>
              <p className="ws-subtitle">{path.subtitle}</p>
            </div>
          </div>

          {/* Mastery Progress Panel */}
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
                  {completedCount} of {totalCount} steps completed ({pct}%)
                </strong>
                <div style={{ display: "flex", gap: 8 }}>
                  {progress?.streakDays ? (
                    <span className="ws-pill">{progress.streakDays}d streak</span>
                  ) : null}
                  {!signedIn && (
                    <span className="ws-pill">Local progress</span>
                  )}
                </div>
              </div>
              <div className="ws-progress-track">
                <div className="ws-progress-fill" style={{ width: `${Math.max(2, pct)}%` }} />
              </div>
            </div>

            {nextLesson && (
              <Link href={`${basePath}/${nextLesson.slug}`} className="ws-btn ws-btn-primary">
                {completedCount > 0 ? "Continue Next Step →" : "Start Step 1 →"}
              </Link>
            )}
          </div>

          {/* Modules & Interactive Steps */}
          <section aria-label="Curriculum steps">
            <div className="ws-section-head">
              <h2 className="ws-section-title">Curriculum &amp; Milestones</h2>
              <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Zero setup — jump into any step
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {path.modules.map((mod, mIdx) => {
                const modLessons = path.lessons.filter((l) => mod.lessonSlugs.includes(l.slug));
                const modDone = modLessons.filter((l) => completedSet.has(l.id)).length;
                return (
                  <section key={mod.id} className="ws-panel">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 4 }}>
                      <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "var(--text-primary)" }}>
                        {mIdx + 1}. {mod.title.replace(/^Module \d+:\s*/i, "")}
                      </h3>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        {modDone > 0 && (
                          <span className="ws-pill ws-pill-ok">
                            {modDone}/{modLessons.length} done
                          </span>
                        )}
                        <span className="ws-pill" style={{ textTransform: "capitalize" }}>
                          {mod.level}
                        </span>
                      </div>
                    </div>
                    <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)" }}>
                      {mod.description}
                    </p>

                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {modLessons.map((lesson, lIdx) => {
                        const isDone = completedSet.has(lesson.id);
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
                                  background: isDone ? "var(--green-soft)" : "var(--accent-soft)",
                                  color: isDone ? "var(--green)" : "var(--accent)",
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
                                  {lesson.isProject && (
                                    <span className="ws-pill ws-pill-ok">Capstone</span>
                                  )}
                                  {lesson.conceptCheck && (
                                    <span className="ws-pill ws-pill-accent">Intuition Check</span>
                                  )}
                                </div>
                                <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                                  {lesson.summary}
                                </div>
                              </div>
                            </div>
                            <span style={{ color: "var(--accent)", fontSize: 12.5, fontWeight: 600, flexShrink: 0 }}>
                              {isDone ? "Review →" : "Practice →"}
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

          {/* Compact Track Details */}
          <details className="ws-panel" style={{ cursor: "pointer" }}>
            <summary style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text-primary)" }}>
              Track objectives &amp; prerequisites ({path.objectives.length} goals)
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
                  Prerequisites
                </h2>
                <ul style={{ margin: "0 0 10px", paddingLeft: 18, color: "var(--text-secondary)", fontSize: 13, lineHeight: 1.7 }}>
                  {path.prerequisites.map((pre) => (
                    <li key={pre}>{pre}</li>
                  ))}
                </ul>
                <div style={{ fontSize: 12.5, color: "var(--accent)", fontWeight: 500 }}>
                  Runs interactively in your browser — nothing to install.
                </div>
              </div>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
