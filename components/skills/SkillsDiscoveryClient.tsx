"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { initFirebase } from "@/lib/firebase";
import { fetchAllSkillProgress, listSkillProjects } from "@/lib/skills/client";
import { loadLocalSkillDraft } from "@/lib/skills/drafts";
import {
  computeBuilderRank,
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
} from "@/lib/skills/types";
import type {
  FeaturedSkillProject,
  RecentSkillLesson,
} from "@/lib/skills/highlights";
import { WorkspaceTopbar } from "@/components/workspace/UiPrimitives";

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
  const [query, setQuery] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [progressByPath, setProgressByPath] = useState<Record<string, SkillPathProgress>>({});
  const [recentProjects, setRecentProjects] = useState<SkillProjectRecord[]>([]);
  const [localStudioDraftTitle, setLocalStudioDraftTitle] = useState<string | null>(null);
  const [momentum, setMomentum] = useState(getDefaultMomentum);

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

  const totalXp = useMemo(() => {
    const cloudXp = Object.values(progressByPath).reduce((sum, p) => sum + (p.xp || 0), 0);
    return Math.max(cloudXp, momentum.xp);
  }, [progressByPath, momentum.xp]);

  const rank = useMemo(() => computeBuilderRank(totalXp), [totalXp]);
  const maxStreak = useMemo(() => {
    const cloudStreak = Object.values(progressByPath).reduce(
      (max, p) => Math.max(max, p.streakDays || 0),
      0
    );
    return Math.max(cloudStreak, momentum.streakDays);
  }, [progressByPath, momentum.streakDays]);

  const totalCompletedLessons = useMemo(
    () =>
      Object.values(progressByPath).reduce(
        (sum, p) => sum + (p.completedLessonIds?.length || 0),
        0
      ),
    [progressByPath]
  );

  // Pick most recently active path to surface in "Continue Learning"
  const activeContinue = useMemo(() => {
    const entries = Object.values(progressByPath).filter(
      (p) => (p.completedLessonIds?.length || 0) > 0 || p.currentLessonId
    );
    if (!entries.length) return null;
    entries.sort((a, b) =>
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
    );
    const latest = entries[0];
    const pathObj = paths.find((p) => p.id === latest.pathId);
    if (!pathObj) return null;
    const nextLesson =
      pathObj.lessons.find((l) => !latest.completedLessonIds.includes(l.id)) ||
      pathObj.lessons[0];
    const pct = Math.round(
      ((latest.completedLessonIds?.length || 0) / Math.max(1, pathObj.lessons.length)) * 100
    );
    return { progress: latest, path: pathObj, nextLesson, pct };
  }, [progressByPath, paths]);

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
      if (visibleCatIds.has(p.categoryId)) return true;
      if (!q) return false;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q)
      );
    });
  }, [paths, filteredCategories, query]);

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Dashboard", href: "/home" },
          { label: "Skills" },
        ]}
        actions={
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <Link href="/skills/portfolio" className="ws-btn ws-btn-sm">
              Portfolio
            </Link>
            <Link href="/skills/studio" className="ws-btn ws-btn-primary ws-btn-sm">
              Coding Studio
            </Link>
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 26 }}>
          {/* Editorial Hero (Linear / Notion / Apple inspired) */}
          <section className="skills-editorial-hero" aria-label="Skills overview">
            <div style={{ maxWidth: 640 }}>
              <div className="skills-eyebrow">Learn → Practise → Build → Demonstrate</div>
              <h1 className="ws-h1" style={{ marginBottom: 8 }}>
                Practical skills built through interactive work
              </h1>
              <p className="ws-subtitle" style={{ margin: 0 }}>
                Explore structured paths across technology, AI, design, and business — practise directly inside interactive labs, save real projects, and grow a verified portfolio with AI Mentor guidance.
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <a href="#skill-categories" className="ws-btn ws-btn-primary">
                Explore Skills
              </a>
              <Link href="/skills/portfolio" className="ws-btn">
                My Portfolio
              </Link>
              <Link href="/skills/studio" className="ws-btn">
                Coding Studio
              </Link>
            </div>
          </section>

          {/* All 11 Skill Categories — Primary Discovery */}
          <section id="skill-categories" aria-label="Skill categories">
            <div className="ws-section-head">
              <h2 className="ws-section-title">All Skill Categories</h2>
              <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {categories.length} categories across {pillars.length} pillars
              </span>
            </div>

            <div className="skills-filter-row" style={{ marginBottom: 14 }}>
              <div className="ws-tabs" role="tablist" aria-label="Filter skills by pillar">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedPillar === "all"}
                  className={`ws-tab ${selectedPillar === "all" ? "active" : ""}`}
                  onClick={() => setSelectedPillar("all")}
                >
                  All ({categories.length})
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

              <div className="skills-search-wrap">
                <input
                  type="search"
                  className="ws-input"
                  placeholder="Filter Python, SQL, AI, UI/UX..."
                  aria-label="Search skill categories"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            </div>

            {filteredCategories.length === 0 ? (
              <div className="ws-panel" style={{ textAlign: "center", padding: "32px 20px" }}>
                <p style={{ margin: "0 0 10px", fontSize: 13.5, color: "var(--text-secondary)" }}>
                  No skill categories matched &ldquo;{query}&rdquo;.
                </p>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => {
                    setQuery("");
                    setSelectedPillar("all");
                  }}
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="ws-grid-3">
                {filteredCategories.map((cat) => {
                  const catPaths = paths.filter((p) => p.categoryId === cat.id);
                  const pathCount = catPaths.length;
                  const catTotalLessons = catPaths.reduce((sum, p) => sum + p.lessons.length, 0);
                  const catDoneLessons = catPaths.reduce((sum, p) => {
                    const progDone = progressByPath[p.id]?.completedLessonIds || [];
                    const localDone = p.lessons.filter((l) => momentum.completedIds.includes(l.id)).map((l) => l.id);
                    return sum + new Set([...progDone, ...localDone]).size;
                  }, 0);
                  const catPct = catTotalLessons > 0 ? Math.round((catDoneLessons / catTotalLessons) * 100) : 0;

                  return (
                    <Link
                      key={cat.id}
                      href={`/skills/${cat.slug}`}
                      className="ws-panel-interactive skills-category-card"
                    >
                      <div>
                        <div className="skills-card-meta">
                          <span className="ws-pill ws-pill-ok">
                            Live Interactive
                          </span>
                          <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                            {cat.studioName}
                          </span>
                        </div>

                        <h3 style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 600, color: "var(--text-primary)" }}>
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

                      {catDoneLessons > 0 && (
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
                            <span>{catDoneLessons}/{catTotalLessons} lessons done</span>
                            <span>{catPct}%</span>
                          </div>
                          <div className="ws-progress-track">
                            <div className="ws-progress-fill" style={{ width: `${catPct}%` }} />
                          </div>
                        </div>
                      )}

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 8, borderTop: "1px solid var(--border)", fontSize: 12.5, fontWeight: 500, color: "var(--accent)" }}>
                        <span>
                          {pathCount > 0
                            ? `${pathCount} Interactive Path${pathCount > 1 ? "s" : ""} · ${catTotalLessons} Labs`
                            : "Open Interactive Lab"}
                        </span>
                        <span aria-hidden="true">→</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* Interactive Learning Paths */}
          <section aria-label="Interactive learning paths">
            <div className="ws-section-head">
              <h2 className="ws-section-title">Interactive Learning Paths</h2>
              <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {filteredPaths.length} of {paths.length} paths shown
              </span>
            </div>

            <div className="ws-grid-3">
              {filteredPaths.map((p) => {
                const prog = progressByPath[p.id];
                const done = prog?.completedLessonIds?.length || 0;
                const pct = Math.round((done / Math.max(1, p.lessons.length)) * 100);
                const nextLesson =
                  p.lessons.find((l) => !prog?.completedLessonIds?.includes(l.id)) ||
                  p.lessons[0];

                return (
                  <div key={p.id} className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <span className="ws-pill ws-pill-ok">Live Interactive</span>
                      <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {p.lessons.length} lessons · ~{p.estimatedHours}h
                      </span>
                    </div>

                    <div>
                      <h3 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 600, color: "var(--text-primary)" }}>
                        {p.title}
                      </h3>
                      <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                        {p.subtitle}
                      </p>
                    </div>

                    <div className="skills-tag-row">
                      <span className="ws-pill">{p.level}</span>
                      <span className="ws-pill">
                        {p.runtimeType === "web" ? "HTML · CSS · JS Preview" : "Python 3 Runtime"}
                      </span>
                      {done > 0 && (
                        <span className="ws-pill ws-pill-accent">
                          {done}/{p.lessons.length} done ({pct}%)
                        </span>
                      )}
                    </div>

                    {done > 0 && (
                      <div className="ws-progress-track">
                        <div className="ws-progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    )}

                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: "auto", paddingTop: 4 }}>
                      <Link
                        href={`/skills/${p.categoryId}/${p.slug}/${nextLesson.slug}`}
                        className="ws-btn ws-btn-primary ws-btn-sm"
                      >
                        {done > 0 ? "Continue Path →" : "Start Lesson 1 →"}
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
          </section>

          {/* Featured Hands-On Projects */}
          <section aria-label="Featured projects">
            <div className="ws-section-head">
              <h2 className="ws-section-title">Featured Projects</h2>
              <Link href="/skills/portfolio" className="ws-link-muted">
                View Portfolio &amp; Saved Builds →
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

          {/* Recently Added Lessons */}
          <section aria-label="Recently added lessons">
            <div className="ws-section-head">
              <h2 className="ws-section-title">Recently Added Lessons</h2>
              <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Independent access across tracks
              </span>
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
                    Open lesson →
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {/* Learning Progress & Competencies (real metrics only) */}
          <section aria-label="Ongoing progress and quick resume">
            <div className="ws-section-head">
              <h2 className="ws-section-title">Your Learning Progress</h2>
              <Link href="/skills/portfolio" className="ws-link-muted">
                Open Portfolio →
              </Link>
            </div>

            <div className="skills-momentum-hud" style={{ marginBottom: 14 }}>
              <div className="skills-hud-block">
                <div className="skills-hud-label">Skills Explored</div>
                <div className="skills-hud-value">
                  {new Set([
                    ...Object.values(progressByPath).filter((p) => (p.completedLessonIds?.length || 0) > 0).map((p) => p.categoryId),
                    ...paths.filter((p) => p.lessons.some((l) => momentum.completedIds.includes(l.id))).map((p) => p.categoryId),
                  ]).size}{" "}
                  / {categories.length}
                </div>
              </div>
              <div className="skills-hud-block">
                <div className="skills-hud-label">Lessons Completed</div>
                <div className="skills-hud-value">
                  {new Set([
                    ...Object.values(progressByPath).flatMap((p) => p.completedLessonIds || []),
                    ...momentum.completedIds,
                  ]).size}{" "}
                  / {paths.reduce((sum, p) => sum + p.lessons.length, 0)}
                </div>
              </div>
              <div className="skills-hud-block">
                <div className="skills-hud-label">Projects Completed</div>
                <div className="skills-hud-value">
                  {recentProjects.filter((p) => p.status === "completed").length}
                </div>
              </div>
              <div className="skills-hud-block">
                <div className="skills-hud-label">Builder Standing</div>
                <div className="skills-hud-value">
                  {rank.title} · {totalXp} pts
                  {maxStreak > 0 ? ` · ${maxStreak}d` : ""}
                </div>
              </div>
            </div>

            <div className="ws-grid-2">
              <div className="ws-panel" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <strong style={{ fontSize: 13.5, color: "var(--text-primary)" }}>
                    {activeContinue ? "Continue Learning" : "Recommended Starting Point"}
                  </strong>
                  <span className="ws-pill">
                    {signedIn ? `${totalCompletedLessons} cloud completed` : "Sign in to sync"}
                  </span>
                </div>

                {activeContinue ? (
                  <>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>
                        {activeContinue.path.title}
                      </div>
                      <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginBottom: 8 }}>
                        Next step: {activeContinue.nextLesson.title} ({activeContinue.pct}% complete)
                      </div>
                      <div className="ws-progress-track">
                        <div className="ws-progress-fill" style={{ width: `${activeContinue.pct}%` }} />
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <Link
                        href={`/skills/${activeContinue.path.categoryId}/${activeContinue.path.slug}/${activeContinue.nextLesson.slug}`}
                        className="ws-btn ws-btn-primary ws-btn-sm"
                      >
                        Resume Step →
                      </Link>
                      <Link
                        href={`/skills/${activeContinue.path.categoryId}/${activeContinue.path.slug}`}
                        className="ws-btn ws-btn-sm"
                      >
                        View Syllabus
                      </Link>
                    </div>
                  </>
                ) : (
                  <>
                    <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                      {signedIn
                        ? "Start any interactive path across AI, Web, Python, Data Science, Design, or Business to build demonstrated competencies."
                        : "Explore interactive labs immediately in your browser, or sign in to save projects and competencies to your portfolio."}
                    </p>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <Link href="/skills/programming/python/variables-and-data-types" className="ws-btn ws-btn-primary ws-btn-sm">
                        Python Step 1 →
                      </Link>
                      <Link href="/skills/ai-productivity/prompt-engineering-lab/role-context-constraints-builder" className="ws-btn ws-btn-sm">
                        Prompt Lab Step 1
                      </Link>
                      {!signedIn && (
                        <Link href="/login" className="ws-btn ws-btn-sm">
                          Sign in to save
                        </Link>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="ws-panel" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <strong style={{ fontSize: 13.5, color: "var(--text-primary)" }}>
                    Saved Projects &amp; Studio Drafts
                  </strong>
                  <Link href="/skills/studio" className="ws-link-muted">
                    Coding Studio →
                  </Link>
                </div>

                {recentProjects.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {recentProjects.map((proj) => (
                      <Link
                        key={proj.id}
                        href={`/skills/studio?project=${proj.id}`}
                        className="skills-lesson-row"
                        style={{ padding: "8px 12px" }}
                      >
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{proj.title}</span>
                        <span className="ws-pill">{proj.runtimeType === "web" ? "Web" : "Python"}</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <>
                    <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                      {localStudioDraftTitle
                        ? `Local draft ready: "${localStudioDraftTitle}". Open Coding Studio anytime to continue or save to your portfolio.`
                        : "Build HTML/CSS/JS websites or Python scripts inside Coding Studio, save work to Firestore, and mark builds completed."}
                    </p>
                    <div style={{ display: "flex", gap: 8 }}>
                      <Link href="/skills/studio" className="ws-btn ws-btn-sm">
                        {localStudioDraftTitle ? "Resume Draft →" : "Open Coding Studio →"}
                      </Link>
                      <Link href="/skills/portfolio" className="ws-btn ws-btn-sm">
                        Portfolio →
                      </Link>
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
