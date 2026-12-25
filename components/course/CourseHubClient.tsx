"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { COURSE_CATEGORIES, getPathsForCategory } from "@/lib/course/catalog";
import {
  CourseOnboardingModal,
  loadLocalOnboarding,
  type CourseOnboardingState,
} from "./CourseOnboardingModal";
import {
  fetchSyncedCourseProgress,
  saveCourseOnboardingToServer,
} from "@/lib/course/progress-client";
import { WorkspaceTopbar } from "@/components/workspace/UiPrimitives";

const PROGRESS_KEY = "la-course-progress-v1";

export interface LocalCourseProgress {
  completedChapterIds: string[];
  skippedChapterIds: string[];
  submittedProjects: Record<string, { title: string; submittedAt: string }>;
}

export function loadCourseProgress(): Record<string, LocalCourseProgress> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveCourseProgress(data: Record<string, LocalCourseProgress>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(data));
  } catch {}
}

export function CourseHubClient() {
  const [onboarding, setOnboarding] = useState<CourseOnboardingState | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [progressMap, setProgressMap] = useState<Record<string, LocalCourseProgress>>({});
  const [syncStatus, setSyncStatus] = useState<"syncing" | "synced" | "offline">("syncing");

  useEffect(() => {
    const localOnb = loadLocalOnboarding();
    if (localOnb) setOnboarding(localOnb);
    setProgressMap(loadCourseProgress());

    let active = true;
    fetchSyncedCourseProgress()
      .then((payload) => {
        if (!active) return;
        if (payload.onboarding) {
          setOnboarding(payload.onboarding);
        } else if (!localOnb) {
          setOnboardingOpen(true);
        }
        if (payload.courses) {
          const next: Record<string, LocalCourseProgress> = {};
          for (const [k, v] of Object.entries(payload.courses)) {
            next[k] = {
              completedChapterIds: v.completedChapterIds || [],
              skippedChapterIds: v.skippedChapterIds || [],
              submittedProjects: v.submittedProjects || {},
            };
          }
          setProgressMap(next);
          saveCourseProgress(next);
        }
        setSyncStatus("synced");
      })
      .catch(() => {
        if (!active) return;
        if (!localOnb) setOnboardingOpen(true);
        setSyncStatus("offline");
      });
    return () => {
      active = false;
    };
  }, []);

  const category = COURSE_CATEGORIES[0];
  const paths = getPathsForCategory(category.slug);

  const handleSaveOnboarding = (state: CourseOnboardingState) => {
    setOnboarding(state);
    setOnboardingOpen(false);
    // Apply locally immediately for responsiveness, then persist authoritatively to Firestore
    if (state.skippedPathIds.length > 0) {
      const next = { ...progressMap };
      for (const pathId of state.skippedPathIds) {
        const path = paths.find((p) => p.id === pathId);
        if (!path) continue;
        const current = next[pathId] || { completedChapterIds: [], skippedChapterIds: [], submittedProjects: {} };
        const introIds = path.chapters.filter((ch) => ch.level === "beginner").map((ch) => ch.id);
        const merged = Array.from(new Set([...current.skippedChapterIds, ...introIds]));
        next[pathId] = { ...current, skippedChapterIds: merged };
      }
      setProgressMap(next);
      saveCourseProgress(next);
    }
    setSyncStatus("syncing");
    saveCourseOnboardingToServer(state)
      .then((payload) => {
        if (payload.courses) {
          const next: Record<string, LocalCourseProgress> = {};
          for (const [k, v] of Object.entries(payload.courses)) {
            next[k] = {
              completedChapterIds: v.completedChapterIds || [],
              skippedChapterIds: v.skippedChapterIds || [],
              submittedProjects: v.submittedProjects || {},
            };
          }
          setProgressMap(next);
          saveCourseProgress(next);
        }
        setSyncStatus("synced");
      })
      .catch(() => setSyncStatus("offline"));
  };

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Dashboard", href: "/home" },
          { label: "Courses" },
        ]}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              {syncStatus === "synced" ? "Synced" : syncStatus === "syncing" ? "Syncing…" : "Offline copy"}
            </span>
            <button type="button" className="ws-btn ws-btn-sm" onClick={() => setOnboardingOpen(true)}>
              {onboarding ? "Update Experience" : "What do you know?"}
            </button>
            <Link href="/course/studio" className="ws-btn ws-btn-primary ws-btn-sm">
              Open Code Studio
            </Link>
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
            <div style={{ maxWidth: 680 }}>
              <div style={{ fontSize: 11.5, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 6 }}>
                Structured Courses
              </div>
              <h1 className="ws-h1" style={{ margin: 0 }}>{category.name}</h1>
              <p className="ws-subtitle" style={{ marginTop: 8, lineHeight: 1.6 }}>
                {category.description}
              </p>
            </div>
            {onboarding?.goal ? (
              <div
                style={{
                  padding: "10px 14px",
                  borderRadius: 12,
                  border: "1px solid var(--border)",
                  background: "var(--bg-elevated)",
                  fontSize: 12.5,
                  maxWidth: 280,
                }}
              >
                <div style={{ color: "var(--text-muted)", fontSize: 11 }}>Your learning goal</div>
                <div style={{ fontWeight: 600, marginTop: 2 }}>{onboarding.goal}</div>
              </div>
            ) : null}
          </header>

          {onboarding && onboarding.knownTech.length > 0 ? (
            <div
              style={{
                padding: "12px 16px",
                borderRadius: 12,
                border: "1px solid var(--border)",
                background: "var(--bg-card)",
                fontSize: 13,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <span>
                <strong>Prior knowledge respected:</strong>{" "}
                {onboarding.knownTech.map((id) => paths.find((p) => p.id === id)?.title || id).join(", ")}
                {onboarding.skippedPathIds.length > 0
                  ? " (beginner chapters transparently marked as prior knowledge — never counted as completed coursework)."
                  : "."}
              </span>
              <button type="button" className="ws-btn ws-btn-sm" onClick={() => setOnboardingOpen(true)}>
                Edit
              </button>
            </div>
          ) : null}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))",
              gap: 16,
            }}
          >
            {paths.map((path) => {
              const p = progressMap[path.id] || { completedChapterIds: [], skippedChapterIds: [], submittedProjects: {} };
              const total = Math.max(1, path.chapters.length);
              const completedCount = p.completedChapterIds.filter((id) => path.chapters.some((c) => c.id === id)).length;
              const skippedCount = p.skippedChapterIds.filter(
                (id) => !p.completedChapterIds.includes(id) && path.chapters.some((c) => c.id === id)
              ).length;
              const pctDone = Math.round((completedCount / total) * 100);
              const pctSkipped = Math.round((skippedCount / total) * 100);
              const isEligibleForCert = completedCount + skippedCount >= path.chapters.length && completedCount > 0;
              const userLevel = onboarding?.levelByTech?.[path.id];

              return (
                <div
                  key={path.id}
                  className="ws-panel-interactive"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                    padding: 20,
                    borderRadius: 16,
                    border: "1px solid var(--border-strong)",
                    background: "var(--bg-card)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: "3px 8px",
                        borderRadius: 999,
                        border: "1px solid var(--border)",
                        background: "var(--bg-elevated)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {path.level}
                    </span>
                    <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                      {path.chapters.length} chapters · ~{path.estimatedHours}h
                    </span>
                  </div>

                  <div>
                    <h2 style={{ margin: "0 0 4px", fontSize: "1.15rem", fontWeight: 600 }}>
                      {path.title}
                    </h2>
                    <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                      {path.subtitle}
                    </p>
                  </div>

                  {userLevel ? (
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                      Declared level: <strong style={{ color: "var(--text-primary)" }}>{userLevel}</strong>
                    </div>
                  ) : null}

                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, marginBottom: 5, color: "var(--text-muted)" }}>
                      <span>{completedCount} completed</span>
                      {skippedCount > 0 ? <span>{skippedCount} prior knowledge</span> : <span>{pctDone}%</span>}
                    </div>
                    <div style={{ height: 6, borderRadius: 999, background: "var(--chart-track)", overflow: "hidden", display: "flex" }}>
                      <div style={{ width: `${pctDone}%`, background: "var(--green, #10b981)" }} />
                      <div style={{ width: `${pctSkipped}%`, background: "var(--amber, #f59e0b)" }} />
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 4, flexWrap: "wrap" }}>
                    <Link
                      href={`/course/${category.slug}/${path.slug}`}
                      className="ws-btn ws-btn-primary ws-btn-sm"
                    >
                      {completedCount > 0 ? "Continue Course" : "Start Course"} →
                    </Link>
                    {isEligibleForCert ? (
                      <Link href={`/course/certificate/${path.id}`} className="ws-btn ws-btn-sm">
                        Certificate
                      </Link>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <CourseOnboardingModal
        open={onboardingOpen}
        initial={onboarding}
        onSave={handleSaveOnboarding}
        onClose={() => setOnboardingOpen(false)}
      />
    </div>
  );
}
