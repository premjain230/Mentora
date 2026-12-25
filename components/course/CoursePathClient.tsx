"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getCourseCategory, getCoursePath } from "@/lib/course/catalog";
import {
  loadCourseProgress,
  saveCourseProgress,
  type LocalCourseProgress,
} from "./CourseHubClient";
import { fetchSyncedCourseProgress, recordChapterAction } from "@/lib/course/progress-client";
import { WorkspaceTopbar } from "@/components/workspace/UiPrimitives";

export function CoursePathClient({
  categorySlug,
  pathSlug,
}: {
  categorySlug: string;
  pathSlug: string;
}) {
  const category = getCourseCategory(categorySlug);
  const path = getCoursePath(pathSlug);

  const [progress, setProgress] = useState<LocalCourseProgress>({
    completedChapterIds: [],
    skippedChapterIds: [],
    submittedProjects: {},
  });
  const [selectedChapterId, setSelectedChapterId] = useState<string>("");
  const [projectTitle, setProjectTitle] = useState("");
  const [savedNote, setSavedNote] = useState("");

  useEffect(() => {
    if (!path) return;
    const all = loadCourseProgress();
    const existing = all[path.id] || {
      completedChapterIds: [],
      skippedChapterIds: [],
      submittedProjects: {},
    };
    setProgress(existing);
    setSelectedChapterId(path.chapters[0]?.id || "");

    let active = true;
    fetchSyncedCourseProgress()
      .then((payload) => {
        if (!active) return;
        const remote = payload.courses?.[path.id];
        if (remote) {
          const synced: LocalCourseProgress = {
            completedChapterIds: remote.completedChapterIds || [],
            skippedChapterIds: remote.skippedChapterIds || [],
            submittedProjects: remote.submittedProjects || {},
          };
          setProgress(synced);
          const nextAll = loadCourseProgress();
          nextAll[path.id] = synced;
          saveCourseProgress(nextAll);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [path]);

  if (!path || !category) {
    return (
      <div className="ws-shell" style={{ padding: 32 }}>
        <p>Course not found.</p>
        <Link href="/course" className="ws-btn ws-btn-primary ws-btn-sm">
          Back to Courses
        </Link>
      </div>
    );
  }

  const persist = (next: LocalCourseProgress) => {
    setProgress(next);
    const all = loadCourseProgress();
    all[path.id] = next;
    saveCourseProgress(all);
  };

  const chapter = path.chapters.find((c) => c.id === selectedChapterId) || path.chapters[0];
  const isCompleted = chapter ? progress.completedChapterIds.includes(chapter.id) : false;
  const isSkipped = chapter ? !isCompleted && progress.skippedChapterIds.includes(chapter.id) : false;

  const markCompleted = (id: string) => {
    const completedChapterIds = Array.from(new Set([...progress.completedChapterIds, id]));
    const skippedChapterIds = progress.skippedChapterIds.filter((s) => s !== id);
    persist({ ...progress, completedChapterIds, skippedChapterIds });
    setSavedNote("Chapter completed — syncing to your account…");
    recordChapterAction("complete_chapter", { courseId: path.id, chapterId: id })
      .then((res) => {
        if (res.course) {
          persist({
            completedChapterIds: res.course.completedChapterIds || completedChapterIds,
            skippedChapterIds: res.course.skippedChapterIds || skippedChapterIds,
            submittedProjects: res.course.submittedProjects || progress.submittedProjects,
          });
        }
        setSavedNote("Chapter completed & synced to Firestore.");
      })
      .catch(() => setSavedNote("Saved locally — will sync when online."));
    setTimeout(() => setSavedNote(""), 2600);
  };

  const markSkippedPrior = (id: string) => {
    if (progress.completedChapterIds.includes(id)) return;
    const skippedChapterIds = Array.from(new Set([...progress.skippedChapterIds, id]));
    persist({ ...progress, skippedChapterIds });
    setSavedNote("Marked as prior knowledge (skipped) — syncing…");
    recordChapterAction("skip_chapter", { courseId: path.id, chapterId: id })
      .then(() => setSavedNote("Marked transparently as prior knowledge & synced."))
      .catch(() => setSavedNote("Saved locally — will sync when online."));
    setTimeout(() => setSavedNote(""), 2600);
  };

  const submitAssignment = (id: string, defaultTitle: string) => {
    const clean = (projectTitle.trim() || defaultTitle).slice(0, 120);
    const submittedProjects = {
      ...progress.submittedProjects,
      [id]: { title: clean, submittedAt: new Date().toISOString() },
    };
    const completedChapterIds = Array.from(new Set([...progress.completedChapterIds, id]));
    const skippedChapterIds = progress.skippedChapterIds.filter((s) => s !== id);
    persist({ ...progress, completedChapterIds, skippedChapterIds, submittedProjects });
    setProjectTitle("");
    setSavedNote("Submitting assignment to your course record…");
    recordChapterAction("submit_project", { courseId: path.id, chapterId: id, title: clean })
      .then((res) => {
        if (res.course) {
          persist({
            completedChapterIds: res.course.completedChapterIds || completedChapterIds,
            skippedChapterIds: res.course.skippedChapterIds || skippedChapterIds,
            submittedProjects: res.course.submittedProjects || submittedProjects,
          });
        }
        setSavedNote("Assignment saved & synced to your verified course record.");
      })
      .catch(() => setSavedNote("Saved locally — will sync when online."));
    setTimeout(() => setSavedNote(""), 2800);
  };

  const completedCount = progress.completedChapterIds.filter((id) => path.chapters.some((c) => c.id === id)).length;
  const skippedCount = progress.skippedChapterIds.filter(
    (id) => !progress.completedChapterIds.includes(id) && path.chapters.some((c) => c.id === id)
  ).length;
  const canViewCert = completedCount + skippedCount >= path.chapters.length && completedCount > 0;

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Courses", href: "/course" },
          { label: category.name, href: "/course" },
          { label: path.title },
        ]}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/course/studio" className="ws-btn ws-btn-sm">
              Code Studio
            </Link>
            <Link href={`/course/certificate/${path.id}`} className={`ws-btn ws-btn-sm ${canViewCert ? "ws-btn-primary" : ""}`}>
              {canViewCert ? "View Certificate" : "Certificate Preview"}
            </Link>
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ borderBottom: "1px solid var(--border)", paddingBottom: 16 }}>
            <h1 className="ws-h1" style={{ margin: 0 }}>{path.title}</h1>
            <p className="ws-subtitle" style={{ marginTop: 6 }}>{path.description}</p>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 8, display: "flex", gap: 14, flexWrap: "wrap" }}>
              <span>{completedCount} completed</span>
              <span>{skippedCount} prior knowledge (skipped)</span>
              <span>{path.chapters.length} total chapters</span>
              <span>{path.runtimeNote}</span>
            </div>
          </div>

          {savedNote ? (
            <div style={{ padding: "8px 12px", borderRadius: 9, border: "1px solid var(--green, #10b981)", background: "var(--green-soft)", fontSize: 12.5 }}>
              {savedNote}
            </div>
          ) : null}

          <div className="cp-layout">
            {/* Chapter list */}
            <aside style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {path.chapters.map((ch, idx) => {
                const done = progress.completedChapterIds.includes(ch.id);
                const skip = !done && progress.skippedChapterIds.includes(ch.id);
                const active = chapter?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setSelectedChapterId(ch.id)}
                    style={{
                      textAlign: "left",
                      padding: "11px 12px",
                      borderRadius: 12,
                      border: `1px solid ${active ? "var(--text-primary)" : "var(--border)"}`,
                      background: active ? "var(--bg-active)" : "var(--bg-card)",
                      color: "var(--text-primary)",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-muted)", marginBottom: 3 }}>
                      <span>Chapter {idx + 1} · {ch.level}</span>
                      <span>{done ? "✓ Completed" : skip ? "Prior knowledge" : `${ch.estimatedMinutes}m`}</span>
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{ch.title}</div>
                  </button>
                );
              })}
            </aside>

            {/* Chapter Detail */}
            {chapter ? (
              <article
                style={{
                  padding: 22,
                  borderRadius: 16,
                  border: "1px solid var(--border-strong)",
                  background: "var(--bg-card)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 18,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontSize: 11.5, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)" }}>
                      {chapter.isProject ? "Real-World Project" : "Structured Chapter"} · {chapter.level}
                    </div>
                    <h2 style={{ margin: "4px 0 0", fontSize: "1.35rem" }}>{chapter.title}</h2>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {!isCompleted ? (
                      <button type="button" className="ws-btn ws-btn-sm" onClick={() => markSkippedPrior(chapter.id)}>
                        {isSkipped ? "Skipped (Prior Knowledge)" : "Already Know This"}
                      </button>
                    ) : null}
                    <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" onClick={() => markCompleted(chapter.id)}>
                      {isCompleted ? "✓ Completed" : "Mark Completed"}
                    </button>
                  </div>
                </div>

                <section>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", marginBottom: 4 }}>Learning Outcome</div>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{chapter.outcome}</p>
                </section>

                <section>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", marginBottom: 4 }}>Concept Overview</div>
                  <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.6 }}>{chapter.summary}</p>
                </section>

                {chapter.exampleCode ? (
                  <section>
                    <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", marginBottom: 6 }}>
                      Example — {chapter.exampleCode.title}
                    </div>
                    <pre
                      style={{
                        margin: 0,
                        padding: 14,
                        borderRadius: 10,
                        background: "var(--bg-input)",
                        border: "1px solid var(--border)",
                        overflowX: "auto",
                        fontSize: 12.5,
                        fontFamily: "var(--font-mono)",
                        lineHeight: 1.55,
                      }}
                    >
                      <code>{chapter.exampleCode.code}</code>
                    </pre>
                  </section>
                ) : null}

                <section style={{ padding: 14, borderRadius: 12, border: "1px solid var(--border)", background: "var(--bg-elevated)" }}>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Interactive Exercise &amp; Code Studio</div>
                  <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                    {chapter.practicePrompt}
                  </p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Link href={chapter.legacyLessonHref || "/course/studio"} className="ws-btn ws-btn-primary ws-btn-sm">
                      Open Interactive Lab →
                    </Link>
                    <Link href="/course/studio" className="ws-btn ws-btn-sm">
                      Blank Code Studio
                    </Link>
                  </div>
                </section>

                <section>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", marginBottom: 4 }}>Chapter Assessment Question</div>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>{chapter.assessmentQuestion}</p>
                </section>

                <section style={{ padding: 16, borderRadius: 12, border: "1px solid var(--border-strong)", background: "var(--bg-base)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 13.5 }}>Final Assignment: {chapter.finalAssignment.title}</strong>
                    <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 999, border: "1px solid var(--border)", color: "var(--text-secondary)" }}>
                      {chapter.finalAssignment.complexity}
                    </span>
                  </div>
                  <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                    {chapter.finalAssignment.brief}
                  </p>
                  <ul style={{ margin: "0 0 12px", paddingLeft: 18, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                    {chapter.finalAssignment.deliverables.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                  {progress.submittedProjects[chapter.id] ? (
                    <div style={{ fontSize: 12.5, color: "var(--green, #10b981)", fontWeight: 500 }}>
                      ✓ Submitted: {progress.submittedProjects[chapter.id].title}
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <input
                        className="ws-input"
                        style={{ flex: "1 1 200px" }}
                        value={projectTitle}
                        onChange={(e) => setProjectTitle(e.target.value)}
                        placeholder="Project title or link label…"
                      />
                      <button
                        type="button"
                        className="ws-btn ws-btn-primary ws-btn-sm"
                        onClick={() => submitAssignment(chapter.id, chapter.finalAssignment.title)}
                      >
                        Record Assignment
                      </button>
                    </div>
                  )}
                </section>
              </article>
            ) : null}
          </div>
        </div>
      </div>

      <style jsx>{`
        .cp-layout {
          display: grid;
          grid-template-columns: 290px 1fr;
          gap: 18px;
          align-items: start;
        }
        @media (max-width: 860px) {
          .cp-layout {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
