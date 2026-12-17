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

function masteryTier(done: number, total: number): string {
  if (total > 0 && done >= total) return "Track Completed";
  if (done / Math.max(1, total) >= 0.5) return "Practitioner";
  return "Foundations";
}

function runtimeDisplay(rt: SkillProjectRecord["runtimeType"]): string {
  if (rt === "web") return "Web (HTML/CSS/JS)";
  if (rt === "javascript") return "JavaScript";
  if (rt === "sql") return "SQL (SQLite)";
  return "Python 3";
}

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
    tier: string;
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
        tier: masteryTier(doneCount, p.lessons.length),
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

  const handleCopyMarkdownSummary = async () => {
    const lines = [
      "# Learning Allied Skills — Verified Competency Record",
      "",
      `- Skills Explored: ${exploredCategories.size} / ${SKILL_CATEGORIES.length}`,
      `- Labs Verified: ${completedLessonSet.size}`,
      `- Completed Builds: ${completedProjectsCount}`,
      "",
      "## Path Competencies",
      ...competencies.map(
        (c) => `- **${c.pathTitle}** (${c.categoryName}): ${c.doneCount}/${c.totalCount} steps — *${c.tier}*`
      ),
      "",
      "## Portfolio Projects",
      ...projects
        .filter((p) => p.status === "completed")
        .map((p) => `- **${p.title}** (${runtimeDisplay(p.runtimeType)})`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setStatusMessage("Copied Markdown competency summary to clipboard.");
    } catch {
      setStatusMessage("Could not access clipboard.");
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
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              onClick={handleCopyMarkdownSummary}
              aria-label="Copy Summary"
              title="Copy Summary"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="9" y="9" width="13" height="13" rx="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              <span className="ws-btn-label">Copy Summary</span>
            </button>
            <Link href="/skills" className="ws-btn ws-btn-sm" aria-label="Skills Hub" title="Skills Hub">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
              <span className="ws-btn-label">Skills Hub</span>
            </Link>
            <Link href="/skills/studio" className="ws-btn ws-btn-primary ws-btn-sm" aria-label="Code Studio" title="Code Studio">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />
              </svg>
              <span className="ws-btn-label">Code Studio</span>
            </Link>
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div className="ws-page-head" style={{ marginBottom: 0 }}>
            <div>
              <h1 className="ws-h1">Skills Portfolio &amp; Verified Competencies</h1>
              <p className="ws-subtitle">
                Every competency below reflects verified exercise checks and saved builds. Projects stay private unless you explicitly opt in.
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
              <div className="skills-hud-label">Domains Explored</div>
              <div className="skills-hud-value">{exploredCategories.size} / {SKILL_CATEGORIES.length}</div>
            </div>
            <div className="skills-hud-block">
              <div className="skills-hud-label">Verified Labs</div>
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
                  Complete any interactive lab or learning path step to record verified competencies here.
                </p>
                <Link href="/skills" className="ws-btn ws-btn-primary ws-btn-sm">
                  Explore Skill Paths →
                </Link>
              </div>
            ) : (
              <div className="ws-grid-2">
                {competencies.map((comp) => {
                  const pct = Math.round((comp.doneCount / Math.max(1, comp.totalCount)) * 100);
                  return (
                    <Link key={comp.href} href={comp.href} className="ws-panel-interactive" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                          <span className="ws-pill ws-pill-accent">{comp.categoryName}</span>
                          <span className={`ws-pill ${pct === 100 ? "ws-pill-ok" : ""}`}>{comp.tier}</span>
                        </div>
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
                  No saved coding builds yet. Create and save your first project in Code Studio.
                </p>
                <Link href="/skills/studio" className="ws-btn ws-btn-primary ws-btn-sm">
                  Open Code Studio →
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
                        {proj.fileCount} file{proj.fileCount === 1 ? "" : "s"} · {runtimeDisplay(proj.runtimeType)}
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
