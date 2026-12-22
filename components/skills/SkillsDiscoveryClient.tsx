"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { initFirebase } from "@/lib/firebase";
import { fetchAllSkillProgress, listSkillProjects } from "@/lib/skills/client";
import { loadLocalSkillDraft } from "@/lib/skills/drafts";
import {
  getDefaultMomentum,
  loadLocalMomentum,
  MOMENTUM_EVENT,
} from "@/lib/skills/engagement";
import type {
  SkillCategory,
  SkillPath,
  SkillPathProgress,
  SkillPillar,
  SkillProjectRecord,
  SkillRuntimeType,
} from "@/lib/skills/types";
import type {
  FeaturedSkillProject,
  RecentSkillLesson,
} from "@/lib/skills/highlights";
import { WorkspaceTopbar } from "@/components/workspace/UiPrimitives";
import { IconCode, IconCompass, IconPortfolio } from "@/components/workspace/WorkspaceSvgs";
import { HeroLivePlayground } from "./HeroLivePlayground";
import { SkillDiagnosticModal } from "./SkillDiagnosticModal";

function runtimeBadgeText(rt: SkillRuntimeType, catId: string): string {
  if (rt === "sql") return "SQLite SQL";
  if (rt === "javascript") return "JavaScript";
  if (rt === "python") return catId === "programming" ? "Python 3" : "Lab + Python";
  return catId === "programming" ? "HTML · CSS · JS" : "Interactive Lab";
}

export function SkillsDiscoveryClient({
  pillars,
  categories,
  paths,
  featuredProjects,
  recentLessons,
}: {
  pillars: SkillPillar[];
  categories: SkillCategory[];
  paths: SkillPath[];
  featuredProjects: FeaturedSkillProject[];
  recentLessons: RecentSkillLesson[];
}) {
  const [selectedPillar, setSelectedPillar] = useState<string>("all");
  const [runtimeFilter, setRuntimeFilter] = useState<"all" | "code" | "labs">("all");
  const [query, setQuery] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [progressByPath, setProgressByPath] = useState<Record<string, SkillPathProgress>>({});
  const [recentProjects, setRecentProjects] = useState<SkillProjectRecord[]>([]);
  const [localStudioDraftTitle, setLocalStudioDraftTitle] = useState<string | null>(null);
  const [momentum, setMomentum] = useState(getDefaultMomentum);
  const [diagnosticOpen, setDiagnosticOpen] = useState(false);

  useEffect(() => {
    setMomentum(loadLocalMomentum());
    const onMom = () => setMomentum(loadLocalMomentum());
    window.addEventListener(MOMENTUM_EVENT, onMom);

    const draft = loadLocalSkillDraft("studio_active");
    if (draft?.files?.length) {
      setLocalStudioDraftTitle(draft.projectTitle || "Local Code Studio Draft");
    }

    let unsub: (() => void) | undefined;
    const hydrate = async (hasUser: boolean) => {
      if (!hasUser) {
        setProgressByPath({});
        setRecentProjects([]);
        return;
      }
      try {
        const [allProgress, projRes] = await Promise.all([
          fetchAllSkillProgress().catch(() => []),
          listSkillProjects().catch(() => ({ projects: [] as SkillProjectRecord[] })),
        ]);
        const map: Record<string, SkillPathProgress> = {};
        for (const p of allProgress) {
          map[p.pathId] = p;
        }
        setProgressByPath(map);
        setRecentProjects((projRes.projects || []).slice(0, 4));
      } catch {
        // Non-blocking
      }
    };

    initFirebase()
      .then(({ auth }) => {
        if (!auth) return;
        const ok = Boolean(auth.currentUser);
        setSignedIn(ok);
        hydrate(ok);
        unsub = auth.onAuthStateChanged((u) => {
          setSignedIn(Boolean(u));
          hydrate(Boolean(u));
        });
      })
      .catch(() => {});

    return () => {
      window.removeEventListener(MOMENTUM_EVENT, onMom);
      if (unsub) unsub();
    };
  }, []);

  const completedLessonSet = useMemo(() => {
    const s = new Set<string>(momentum.completedIds);
    for (const p of Object.values(progressByPath)) {
      for (const id of p.completedLessonIds || []) s.add(id);
    }
    return s;
  }, [progressByPath, momentum.completedIds]);

  const maxStreak = useMemo(() => {
    const cloudStreak = Object.values(progressByPath).reduce(
      (max, p) => Math.max(max, p.streakDays || 0),
      0
    );
    return Math.max(cloudStreak, momentum.streakDays);
  }, [progressByPath, momentum.streakDays]);

  const activeContinue = useMemo(() => {
    const entries = Object.values(progressByPath).filter(
      (p) => (p.completedLessonIds?.length || 0) > 0 || p.currentLessonId
    );
    if (entries.length) {
      entries.sort((a, b) =>
        String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
      );
      const latest = entries[0];
      const pathObj = paths.find((p) => p.id === latest.pathId);
      if (pathObj) {
        const nextLesson =
          pathObj.lessons.find((l) => !latest.completedLessonIds.includes(l.id)) ||
          pathObj.lessons[0];
        const pct = Math.round(
          ((latest.completedLessonIds?.length || 0) / Math.max(1, pathObj.lessons.length)) * 100
        );
        return { path: pathObj, nextLesson, pct, doneCount: latest.completedLessonIds?.length || 0 };
      }
    }
    // Fall back to local completed lessons if guest
    for (const p of paths) {
      const doneCount = p.lessons.filter((l) => completedLessonSet.has(l.id)).length;
      if (doneCount > 0) {
        const nextLesson =
          p.lessons.find((l) => !completedLessonSet.has(l.id)) || p.lessons[0];
        const pct = Math.round((doneCount / Math.max(1, p.lessons.length)) * 100);
        return { path: p, nextLesson, pct, doneCount };
      }
    }
    return null;
  }, [progressByPath, paths, completedLessonSet]);

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories.filter((cat) => {
      if (selectedPillar !== "all" && cat.pillarId !== selectedPillar) return false;
      if (!q) return true;
      return (
        cat.name.toLowerCase().includes(q) ||
        cat.tagline.toLowerCase().includes(q) ||
        cat.coreSkills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [categories, selectedPillar, query]);

  const filteredPaths = useMemo(() => {
    const visibleCatIds = new Set(filteredCategories.map((c) => c.id));
    const q = query.trim().toLowerCase();
    return paths.filter((p) => {
      const isCodeNative =
        p.categoryId === "programming" || p.runtimeType === "sql" || p.runtimeType === "javascript";
      if (runtimeFilter === "code" && !isCodeNative) return false;
      if (runtimeFilter === "labs" && isCodeNative) return false;

      if (visibleCatIds.has(p.categoryId)) {
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.subtitle.toLowerCase().includes(q) ||
          p.runtimeType.toLowerCase().includes(q)
        );
      }
      if (!q) return false;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.runtimeType.toLowerCase().includes(q)
      );
    });
  }, [paths, filteredCategories, query, runtimeFilter]);

  const totalLessonsAcrossPlatform = useMemo(
    () => paths.reduce((sum, p) => sum + p.lessons.length, 0),
    [paths]
  );

  const hasAnyPersonalActivity =
    completedLessonSet.size > 0 || recentProjects.length > 0 || Boolean(localStudioDraftTitle);

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Dashboard", href: "/home" },
          { label: "Skills" },
        ]}
        actions={
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "nowrap" }}>
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              aria-label="Find Your Path"
              title="Find Your Path"
              onClick={() => setDiagnosticOpen(true)}
            >
              <IconCompass size={14} />
              <span className="ws-btn-label">Find Your Path</span>
            </button>
            <Link
              href="/skills/portfolio"
              className="ws-btn ws-btn-sm"
              aria-label="Portfolio"
              title="Portfolio"
            >
              <IconPortfolio size={14} />
              <span className="ws-btn-label">Portfolio</span>
            </Link>
            <Link
              href="/skills/studio"
              className="ws-btn ws-btn-primary ws-btn-sm"
              aria-label="Code Studio"
              title="Code Studio"
            >
              <IconCode size={14} />
              <span className="ws-btn-label">Code Studio</span>
            </Link>
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          {/* Editorial Hero with Live Runnable Sandbox */}
          <section className="skills-hero-grid" aria-label="Skills overview">
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 18 }}>
              <div>
                <div className="skills-eyebrow">
                  Interactive Learning &amp; Browser IDE
                </div>
                <h1 className="ws-h1" style={{ fontSize: "clamp(24px, 3vw, 32px)", marginBottom: 10 }}>
                  Master practical skills by building, not watching.
                </h1>
                <p className="ws-subtitle" style={{ margin: 0, maxWidth: "54ch" }}>
                  Write and execute real Python, JavaScript, SQL, and HTML/CSS directly in your browser—guided by intuition checks, automated verification, and a Socratic AI Mentor.
                </p>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <button
                  type="button"
                  className="ws-btn ws-btn-primary"
                  onClick={() => setDiagnosticOpen(true)}
                >
                  Find Your Path →
                </button>
                <a href="#learning-paths" className="ws-btn">
                  Browse {paths.length} Paths
                </a>
                <Link href="/skills/studio" className="ws-btn">
                  Open Code Studio
                </Link>
              </div>

              <div className="skills-hero-facts">
                <span>{paths.length} structured paths</span>
                <span aria-hidden="true">·</span>
                <span>{totalLessonsAcrossPlatform} hands-on labs</span>
                <span aria-hidden="true">·</span>
                <span>Zero setup required</span>
              </div>
            </div>

            <HeroLivePlayground />
          </section>

          {/* Active Learning Resume Strip (Only shown when real progress or draft exists) */}
          {hasAnyPersonalActivity && (
            <section aria-label="Continue learning">
              <div className="skills-resume-strip">
                {activeContinue ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: "1 1 320px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span className="ws-pill ws-pill-accent">Continue Learning</span>
                      <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {completedLessonSet.size} of {totalLessonsAcrossPlatform} labs completed
                        {maxStreak > 0 ? ` · ${maxStreak}d streak` : ""}
                      </span>
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 600, color: "var(--text-primary)" }}>
                      {activeContinue.path.title}
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                      Next: {activeContinue.nextLesson.title} ({activeContinue.pct}% complete)
                    </div>
                    <div className="ws-progress-track" style={{ maxWidth: 420 }}>
                      <div className="ws-progress-fill" style={{ width: `${activeContinue.pct}%` }} />
                    </div>
                  </div>
                ) : (
                  <div style={{ flex: "1 1 320px" }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)" }}>
                      {localStudioDraftTitle
                        ? `Draft ready: ${localStudioDraftTitle}`
                        : `${recentProjects.length} saved project(s) in Code Studio`}
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 2 }}>
                      Pick up right where you left off in your browser workspace.
                    </div>
                  </div>
                )}

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {activeContinue && (
                    <Link
                      href={`/skills/${activeContinue.path.categoryId}/${activeContinue.path.slug}/${activeContinue.nextLesson.slug}`}
                      className="ws-btn ws-btn-primary ws-btn-sm"
                    >
                      Resume Step →
                    </Link>
                  )}
                  <Link href="/skills/studio" className="ws-btn ws-btn-sm">
                    Code Studio
                  </Link>
                  <Link href="/skills/portfolio" className="ws-btn ws-btn-sm">
                    Portfolio
                  </Link>
                </div>
              </div>
            </section>
          )}

          {/* Filter Bar shared across Paths & Categories */}
          <section id="learning-paths" aria-label="Interactive learning paths">
            <div className="ws-section-head">
              <div>
                <h2 className="ws-section-title">Structured Learning Paths</h2>
              </div>
              <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {filteredPaths.length} of {paths.length} paths
              </span>
            </div>

            <div className="skills-filter-row" style={{ marginBottom: 16 }}>
              <div className="ws-tabs" role="tablist" aria-label="Filter skills by pillar">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedPillar === "all"}
                  className={`ws-tab ${selectedPillar === "all" ? "active" : ""}`}
                  onClick={() => setSelectedPillar("all")}
                >
                  All Pillars
                </button>
                {pillars.map((pillar) => (
                  <button
                    key={pillar.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedPillar === pillar.id}
                    className={`ws-tab ${selectedPillar === pillar.id ? "active" : ""}`}
                    onClick={() => setSelectedPillar(pillar.id)}
                  >
                    {pillar.name}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <div className="skills-segmented" role="group" aria-label="Filter by workspace type">
                  <button
                    type="button"
                    className={`skills-seg-btn ${runtimeFilter === "all" ? "active" : ""}`}
                    onClick={() => setRuntimeFilter("all")}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className={`skills-seg-btn ${runtimeFilter === "code" ? "active" : ""}`}
                    onClick={() => setRuntimeFilter("code")}
                  >
                    Code &amp; SQL
                  </button>
                  <button
                    type="button"
                    className={`skills-seg-btn ${runtimeFilter === "labs" ? "active" : ""}`}
                    onClick={() => setRuntimeFilter("labs")}
                  >
                    Visual Labs
                  </button>
                </div>

                <div className="skills-search-wrap">
                  <input
                    type="search"
                    className="ws-input"
                    placeholder="Search Python, SQL, JS, UI/UX..."
                    aria-label="Search skill paths and categories"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {filteredPaths.length === 0 ? (
              <div className="ws-panel" style={{ textAlign: "center", padding: "32px 20px" }}>
                <p style={{ margin: "0 0 10px", fontSize: 13.5, color: "var(--text-secondary)" }}>
                  No learning paths matched your filter.
                </p>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => {
                    setQuery("");
                    setSelectedPillar("all");
                    setRuntimeFilter("all");
                  }}
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="ws-grid-3">
                {filteredPaths.map((p) => {
                  const prog = progressByPath[p.id];
                  const doneCount = new Set([
                    ...(prog?.completedLessonIds || []),
                    ...p.lessons.filter((l) => completedLessonSet.has(l.id)).map((l) => l.id),
                  ]).size;
                  const pct = Math.round((doneCount / Math.max(1, p.lessons.length)) * 100);
                  const nextLesson =
                    p.lessons.find((l) => !completedLessonSet.has(l.id)) || p.lessons[0];

                  return (
                    <div key={p.id} className="ws-panel skills-category-card">
                      <div>
                        <div className="skills-card-meta">
                          <span className="ws-pill ws-pill-accent">
                            {runtimeBadgeText(p.runtimeType, p.categoryId)}
                          </span>
                          <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                            {p.lessons.length} steps · ~{p.estimatedHours}h
                          </span>
                        </div>

                        <h3 style={{ margin: "0 0 6px", fontSize: 15.5, fontWeight: 600, color: "var(--text-primary)" }}>
                          {p.title}
                        </h3>
                        <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                          {p.subtitle}
                        </p>
                      </div>

                      {doneCount > 0 && (
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
                            <span>{doneCount}/{p.lessons.length} completed</span>
                            <span>{pct}%</span>
                          </div>
                          <div className="ws-progress-track">
                            <div className="ws-progress-fill" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      )}

                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 8, borderTop: "1px solid var(--border)" }}>
                        <Link
                          href={`/skills/${p.categoryId}/${p.slug}/${nextLesson.slug}`}
                          className="ws-btn ws-btn-primary ws-btn-sm"
                        >
                          {doneCount > 0 ? "Continue →" : "Start Step 1 →"}
                        </Link>
                        <Link
                          href={`/skills/${p.categoryId}/${p.slug}`}
                          className="ws-btn ws-btn-sm"
                        >
                          Syllabus
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* All 11 Skill Domains */}
          <section id="skill-categories" aria-label="Skill categories">
            <div className="ws-section-head">
              <h2 className="ws-section-title">Explore by Domain</h2>
              <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {filteredCategories.length} of {categories.length} categories
              </span>
            </div>

            <div className="ws-grid-3">
              {filteredCategories.map((cat) => {
                const catPaths = paths.filter((p) => p.categoryId === cat.id);
                const catTotalLessons = catPaths.reduce((sum, p) => sum + p.lessons.length, 0);
                const catDoneLessons = catPaths.reduce((sum, p) => {
                  const progDone = progressByPath[p.id]?.completedLessonIds || [];
                  const localDone = p.lessons
                    .filter((l) => completedLessonSet.has(l.id))
                    .map((l) => l.id);
                  return sum + new Set([...progDone, ...localDone]).size;
                }, 0);

                return (
                  <Link
                    key={cat.id}
                    href={`/skills/${cat.slug}`}
                    className="ws-panel-interactive skills-category-card"
                  >
                    <div>
                      <div className="skills-card-meta">
                        <span className="ws-pill">{cat.studioName}</span>
                        {catDoneLessons > 0 && (
                          <span className="ws-pill ws-pill-ok">
                            {catDoneLessons}/{catTotalLessons}
                          </span>
                        )}
                      </div>
                      <h3 style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600, color: "var(--text-primary)" }}>
                        {cat.name}
                      </h3>
                      <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                        {cat.tagline}
                      </p>
                    </div>

                    <div className="skills-tag-row">
                      {cat.coreSkills.slice(0, 3).map((skill) => (
                        <span key={skill} className="ws-pill">
                          {skill}
                        </span>
                      ))}
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 8, borderTop: "1px solid var(--border)", fontSize: 12.5, fontWeight: 500, color: "var(--accent)" }}>
                      <span>
                        {`${catPaths.length} ${catPaths.length === 1 ? "Path" : "Paths"}`} · {catTotalLessons} Labs
                      </span>
                      <span aria-hidden="true">→</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Featured Hands-On Capstones & Projects */}
          <section aria-label="Featured projects">
            <div className="ws-section-head">
              <h2 className="ws-section-title">Featured Capstones &amp; Real Builds</h2>
              <Link href="/skills/portfolio" className="ws-link-muted">
                Open Portfolio →
              </Link>
            </div>
            <div className="ws-grid-3">
              {featuredProjects.map((fp) => (
                <Link
                  key={fp.id}
                  href={fp.href}
                  className="ws-panel-interactive skills-category-card"
                >
                  <div>
                    <div className="skills-card-meta">
                      <span className="ws-pill">{fp.categoryName}</span>
                      {fp.isCoding && <span className="ws-pill ws-pill-accent">Code IDE</span>}
                    </div>
                    <h3 style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 600, color: "var(--text-primary)" }}>
                      {fp.title}
                    </h3>
                    <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                      {fp.summary}
                    </p>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    Outcome: {fp.outcome}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 8, borderTop: "1px solid var(--border)", fontSize: 12.5, fontWeight: 500, color: "var(--accent)" }}>
                    <span>{fp.actionLabel}</span>
                    <span aria-hidden="true">→</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* Recently Added / Direct Entry Labs */}
          <section aria-label="Recently added lessons">
            <div className="ws-section-head">
              <h2 className="ws-section-title">Quick-Launch Labs</h2>
              {!signedIn && (
                <Link href="/login" className="ws-link-muted">
                  Sign in to sync progress across devices →
                </Link>
              )}
            </div>
            <div className="ws-grid-3">
              {recentLessons.map((rl) => (
                <Link
                  key={rl.id}
                  href={rl.href}
                  className="ws-panel-interactive"
                  style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 8 }}
                >
                  <div>
                    <div className="skills-card-meta">
                      <span className="ws-pill">{rl.categoryName}</span>
                      <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                        {rl.estimatedMinutes} min
                      </span>
                    </div>
                    <h3 style={{ margin: "0 0 4px", fontSize: 14.5, fontWeight: 600, color: "var(--text-primary)" }}>
                      {rl.title}
                    </h3>
                    <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.45 }}>
                      {rl.summary}
                    </p>
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 500, color: "var(--accent)" }}>
                    Open lab →
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>

      <SkillDiagnosticModal
        open={diagnosticOpen}
        onClose={() => setDiagnosticOpen(false)}
      />
    </div>
  );
}
