"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { initFirebase } from "@/lib/firebase";
import {
  fetchAllSkillProgress,
  listSkillProjects,
  setSkillProjectPortfolioVisibility,
  updateSkillProjectStatus,
} from "@/lib/skills/client";
import { loadLocalMomentum } from "@/lib/skills/engagement";
import { SKILL_CATEGORIES, SKILL_PATHS } from "@/lib/skills/catalog";
import type { SkillPathProgress, SkillProjectRecord } from "@/lib/skills/types";
import { WorkspaceTopbar } from "@/components/workspace/UiPrimitives";

export function PortfolioViewClient() {
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<SkillPathProgress[]>([]);
  const [projects, setProjects] = useState<SkillProjectRecord[]>([]);
  const [localDoneIds, setLocalDoneIds] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState("");
  const [consentChecked, setConsentChecked] = useState<Record<string, boolean>>({});

  const hydrate = useCallback(async (hasUser: boolean) => {
    setLocalDoneIds(loadLocalMomentum().completedIds);
    if (!hasUser) {
      setProgress([]);
      setProjects([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [progList, projRes] = await Promise.all([
        fetchAllSkillProgress().catch(() => [] as SkillPathProgress[]),
        listSkillProjects().catch(() => ({ projects: [] as SkillProjectRecord[] })),
      ]);
      setProgress(progList);
      setProjects(projRes.projects || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    initFirebase()
      .then(({ auth }) => {
        if (!auth) {
          hydrate(false);
          return;
        }
        const ok = Boolean(auth.currentUser);
        setSignedIn(ok);
        hydrate(ok);
        unsub = auth.onAuthStateChanged((u) => {
          setSignedIn(Boolean(u));
          hydrate(Boolean(u));
        });
      })
      .catch(() => hydrate(false));
    return () => {
      if (unsub) unsub();
    };
  }, [hydrate]);

  const completedLessonSet = new Set<string>(localDoneIds);
  for (const p of progress) {
    for (const lid of p.completedLessonIds || []) {
      completedLessonSet.add(lid);
    }
  }

  const exploredCategories = new Set<string>();
  const competencies: Array<{
    pathTitle: string;
    categoryName: string;
    doneCount: number;
    totalCount: number;
    href: string;
  }> = [];

  for (const p of SKILL_PATHS) {
    const doneCount = p.lessons.filter((l) => completedLessonSet.has(l.id)).length;
    if (doneCount > 0) {
      exploredCategories.add(p.categoryId);
      const cat = SKILL_CATEGORIES.find((c) => c.id === p.categoryId);
      competencies.push({
        pathTitle: p.title,
        categoryName: cat?.shortName || p.categoryId,
        doneCount,
        totalCount: p.lessons.length,
        href: `/skills/${p.categoryId}/${p.slug}`,
      });
    }
  }

  const completedProjectsCount = projects.filter((p) => p.status === "completed").length;

  const handleToggleCompleted = async (proj: SkillProjectRecord) => {
    const nextStatus = proj.status === "completed" ? "active" : "completed";
    setStatusMessage("Updating project status...");
    try {
      const res = await updateSkillProjectStatus(proj.id, nextStatus);
      setProjects((prev) => prev.map((p) => (p.id === proj.id ? res.project : p)));
      setStatusMessage(nextStatus === "completed" ? "Marked as completed." : "Moved back to active.");
    } catch (err: any) {
      setStatusMessage(err?.message || "Could not update project status.");
    }
  };

  const handleTogglePublic = async (proj: SkillProjectRecord) => {
    const nextPublic = !proj.isPublicPortfolio;
    if (nextPublic && !consentChecked[proj.id]) {
      setStatusMessage("Confirm explicit permission checkbox before enabling public portfolio visibility.");
      return;
    }
    setStatusMessage("Updating privacy setting...");
    try {
      const res = await setSkillProjectPortfolioVisibility(
        proj.id,
        nextPublic,
        nextPublic ? Boolean(consentChecked[proj.id]) : false
      );
      setProjects((prev) => prev.map((p) => (p.id === proj.id ? res.project : p)));
      setStatusMessage(
        nextPublic
          ? "Project marked as portfolio-ready (opt-in enabled)."
          : "Project returned to strictly private."
      );
    } catch (err: any) {
      setStatusMessage(err?.message || "Could not update privacy setting.");
    }
  };

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Dashboard", href: "/home" },
          { label: "Skills", href: "/skills" },
          { label: "Portfolio" },
        ]}
        actions={
          <div style={{ display: "flex", gap: 8 }}>
            <Link href="/skills" className="ws-btn ws-btn-sm">
              ← Skills Overview
            </Link>
            <Link href="/skills/studio" className="ws-btn ws-btn-primary ws-btn-sm">
              Coding Studio
            </Link>
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div className="ws-page-head" style={{ marginBottom: 0 }}>
            <div>
              <h1 className="ws-h1">Skills Portfolio &amp; Competencies</h1>
              <p className="ws-subtitle">
                Review demonstrated competencies, completed exercises, and saved project work. All work stays private unless you explicitly opt in.
              </p>
            </div>
          </div>

          {statusMessage && (
            <div className="ws-panel" style={{ padding: "10px 14px", fontSize: 13 }}>
              {statusMessage}
            </div>
          )}

          {/* Real Progress Summary (no fake metrics) */}
          <div className="skills-momentum-hud">
            <div className="skills-hud-block">
              <div className="skills-hud-label">Skills Explored</div>
              <div className="skills-hud-value">{exploredCategories.size} / {SKILL_CATEGORIES.length}</div>
            </div>
            <div className="skills-hud-block">
              <div className="skills-hud-label">Lessons Completed</div>
              <div className="skills-hud-value">{completedLessonSet.size}</div>
            </div>
            <div className="skills-hud-block">
              <div className="skills-hud-label">Saved Projects</div>
              <div className="skills-hud-value">{projects.length}</div>
            </div>
            <div className="skills-hud-block">
              <div className="skills-hud-label">Completed Builds</div>
              <div className="skills-hud-value">{completedProjectsCount}</div>
            </div>
          </div>

          {/* Demonstrated Competencies */}
          <section aria-label="Demonstrated competencies">
            <div className="ws-section-head">
              <h2 className="ws-section-title">Demonstrated Competencies</h2>
            </div>

            {competencies.length === 0 ? (
              <div className="ws-panel">
                <p style={{ margin: "0 0 10px", fontSize: 13.5, color: "var(--text-secondary)" }}>
                  Complete any interactive step or learning path exercise to record verified competencies here.
                </p>
                <Link href="/skills" className="ws-btn ws-btn-primary ws-btn-sm">
                  Explore Skill Categories →
                </Link>
              </div>
            ) : (
              <div className="ws-grid-2">
                {competencies.map((comp) => {
                  const pct = Math.round((comp.doneCount / Math.max(1, comp.totalCount)) * 100);
                  return (
                    <Link key={comp.href} href={comp.href} className="ws-panel-interactive" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span className="ws-pill ws-pill-ok">{comp.categoryName}</span>
                        <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                          {comp.doneCount} / {comp.totalCount} steps ({pct}%)
                        </span>
                      </div>
                      <strong style={{ fontSize: 14.5, color: "var(--text-primary)" }}>{comp.pathTitle}</strong>
                      <div className="ws-progress-track">
                        <div className="ws-progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* Saved & Completed Projects with Opt-In Privacy */}
          <section aria-label="Saved projects">
            <div className="ws-section-head">
              <h2 className="ws-section-title">Saved Projects</h2>
              <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Private by default — explicit consent required to share
              </span>
            </div>

            {loading ? (
              <div className="ws-panel" style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                Loading saved projects...
              </div>
            ) : !signedIn ? (
              <div className="ws-panel">
                <p style={{ margin: "0 0 10px", fontSize: 13.5, color: "var(--text-secondary)" }}>
                  Sign in to save projects, mark builds completed, and manage portfolio privacy settings across devices.
                </p>
                <Link href="/login" className="ws-btn ws-btn-primary ws-btn-sm">
                  Sign in →
                </Link>
              </div>
            ) : projects.length === 0 ? (
              <div className="ws-panel">
                <p style={{ margin: "0 0 10px", fontSize: 13.5, color: "var(--text-secondary)" }}>
                  No saved coding builds yet. Create and save your first project in Coding Studio.
                </p>
                <Link href="/skills/studio" className="ws-btn ws-btn-primary ws-btn-sm">
                  Open Coding Studio →
                </Link>
              </div>
            ) : (
              <div className="ws-grid-2">
                {projects.map((proj) => (
                  <div key={proj.id} className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span className={`ws-pill ${proj.status === "completed" ? "ws-pill-ok" : ""}`}>
                        {proj.status === "completed" ? "Completed" : "In Progress"}
                      </span>
                      <span className="ws-pill">
                        {proj.isPublicPortfolio ? "Portfolio Showcase (Opt-In)" : "Private"}
                      </span>
                    </div>

                    <div>
                      <strong style={{ fontSize: 15, color: "var(--text-primary)" }}>{proj.title}</strong>
                      <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 4 }}>
                        {proj.fileCount} file{proj.fileCount === 1 ? "" : "s"} · {proj.runtimeType === "web" ? "Web (HTML/CSS/JS)" : "Python 3"}
                      </div>
                    </div>

                    {!proj.isPublicPortfolio && (
                      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-secondary)", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={Boolean(consentChecked[proj.id])}
                          onChange={(e) =>
                            setConsentChecked((prev) => ({ ...prev, [proj.id]: e.target.checked }))
                          }
                        />
                        I give explicit permission to showcase this project in my portfolio
                      </label>
                    )}

                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: "auto" }}>
                      <Link href={`/skills/studio?project=${proj.id}`} className="ws-btn ws-btn-sm">
                        Open Project →
                      </Link>
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm"
                        onClick={() => handleToggleCompleted(proj)}
                      >
                        {proj.status === "completed" ? "Mark Active" : "Mark Completed"}
                      </button>
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm"
                        onClick={() => handleTogglePublic(proj)}
                      >
                        {proj.isPublicPortfolio ? "Make Private" : "Enable Portfolio Opt-In"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
