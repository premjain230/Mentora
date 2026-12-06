"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { workspaceRequest } from "@/lib/workspace/client";
import { getStudyUrl } from "@/lib/workspace/host";
import type {
  LibraryResource,
  PlanningProject,
  ResearchProject,
  WorkspaceActivityItem,
  WorkspaceChat,
} from "@/lib/workspace/types";
import {
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  StatusPill,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";

interface DashboardData {
  recentResearch: ResearchProject[];
  recentPlans: PlanningProject[];
  recentChats: WorkspaceChat[];
  recentLibrary: LibraryResource[];
  recentActivity: WorkspaceActivityItem[];
  recentSkillProjects?: Array<{
    id: string;
    title: string;
    runtimeType: string;
    updatedAt: string | null;
  }>;
  skillsSummary?: {
    completedLessonsCount: number;
    activeProjectsCount: number;
  };
  profile: {
    displayName: string | null;
    occupationRole: string | null;
    primaryGoal: string | null;
    headline: string | null;
  };
  studySummary: {
    masteredConceptsCount: number;
    hasStudyProfile: boolean;
    trackName: string | null;
  };
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function DashboardView() {
  const router = useRouter();
  const { user, userData } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [promptInput, setPromptInput] = useState("");
  const [host, setHost] = useState("");

  useEffect(() => {
    setHost(window.location.host);
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await workspaceRequest<DashboardData>("dashboard");
      setData(res);
    } catch (err: any) {
      setError(err?.message || "Could not load workspace overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const fullName =
    data?.profile?.displayName ||
    userData?.displayName ||
    user?.displayName ||
    (user?.email ? user.email.split("@")[0] : "");
  const firstName = fullName ? fullName.split(" ")[0] : "there";

  const handleQuickLaunch = (target: "chat" | "research" | "planning") => {
    const q = promptInput.trim();
    const encoded = q ? encodeURIComponent(q) : "";
    if (target === "chat") {
      router.push(encoded ? `/chat?prompt=${encoded}` : "/chat");
      return;
    }
    if (target === "research") {
      router.push(encoded ? `/research?new=1&seed=${encoded}` : "/research?new=1");
      return;
    }
    router.push(encoded ? `/planning?new=1&seed=${encoded}` : "/planning?new=1");
  };

  const studyHref = getStudyUrl("/home", host);

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[{ label: "Learning Allied" }, { label: "Dashboard" }]}
        actions={
          <>
            <Link href="/research?new=1" className="ws-btn ws-btn-sm">
              + New Research
            </Link>
            <Link href="/planning?new=1" className="ws-btn ws-btn-primary ws-btn-sm">
              + New Plan
            </Link>
          </>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          {/* Personalized Welcome + AI Starting Point */}
          <section className="ws-panel" style={{ padding: "22px 24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
              <div>
                <h1 className="ws-h1">
                  {getTimeGreeting()}, {firstName}
                </h1>
                <p className="ws-subtitle">
                  {data?.profile?.headline ||
                    data?.profile?.primaryGoal ||
                    "Your connected workspace for research, structured planning, AI exploration, and knowledge management."}
                </p>
              </div>
              <a
                href={studyHref}
                className="ws-btn ws-btn-sm"
                title="Open dedicated Learning Allied Study platform (study.learningallied.world)"
              >
                <span>Open Study Platform</span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleQuickLaunch("chat");
              }}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  type="text"
                  className="ws-input"
                  style={{ flex: "1 1 220px", minWidth: 0 }}
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  placeholder="What are you investigating, planning, or thinking through today?"
                  aria-label="Start a conversation, research project, or plan"
                />
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="ws-btn ws-btn-accent"
                    onClick={() => handleQuickLaunch("chat")}
                  >
                    Ask AI
                  </button>
                  <button
                    type="button"
                    className="ws-btn"
                    onClick={() => handleQuickLaunch("research")}
                  >
                    Start Research
                  </button>
                  <button
                    type="button"
                    className="ws-btn"
                    onClick={() => handleQuickLaunch("planning")}
                  >
                    Build Plan
                  </button>
                </div>
              </div>
            </form>
          </section>

          {/* Quick Workspace Switcher */}
          <section aria-label="Workspaces">
            <div className="ws-grid-4">
              <Link href="/research" className="ws-panel-interactive">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <strong style={{ fontSize: 14 }}>Research</strong>
                  <span className="ws-pill">{data?.recentResearch.length ?? 0} active</span>
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.45 }}>
                  Investigate topics, verify citations, organize notes, and generate reports.
                </p>
              </Link>

              <Link href="/planning" className="ws-panel-interactive">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <strong style={{ fontSize: 14 }}>Planning</strong>
                  <span className="ws-pill">{data?.recentPlans.length ?? 0} active</span>
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.45 }}>
                  Roadmaps, schedules, strategies, and tasks with reviewable AI adjustments.
                </p>
              </Link>

              <Link href="/chat" className="ws-panel-interactive">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <strong style={{ fontSize: 14 }}>General Chat</strong>
                  <span className="ws-pill">{data?.recentChats.length ?? 0} recent</span>
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.45 }}>
                  Think, write, brainstorm, analyze documents, and convert threads into projects.
                </p>
              </Link>

              <a href={studyHref} className="ws-panel-interactive">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <strong style={{ fontSize: 14 }}>Study</strong>
                  <span className="ws-pill ws-pill-accent">Subdomain ↗</span>
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.45 }}>
                  {data?.studySummary?.hasStudyProfile
                    ? `${data.studySummary.trackName || "Curriculum"} · Learning Hub, Arena & Tutor.`
                    : "Dedicated education product at study.learningallied.world."}
                </p>
              </a>
            </div>
          </section>

          <section aria-label="Skills Learning">
            <div className="ws-panel" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "14px 18px" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <strong style={{ fontSize: 14 }}>Skills &amp; Code Studio</strong>
                  <span className="ws-pill ws-pill-accent">
                    {data?.skillsSummary?.completedLessonsCount ?? 0} lessons completed
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
                  Practice HTML, CSS, JavaScript, and Python interactively with live browser execution and your AI Coding Mentor.
                </p>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Link href="/skills" className="ws-btn">Browse 11 Skill Tracks</Link>
                <Link href="/skills/studio" className="ws-btn ws-btn-accent">Open Code Studio →</Link>
              </div>
            </div>
          </section>

          {error ? <ErrorBanner message={error} onRetry={loadDashboard} /> : null}

          {loading ? (
            <LoadingBlock rows={4} />
          ) : data ? (
            <>
              {/* Active Research & Active Plans */}
              <div className="ws-grid-2">
                <section>
                  <div className="ws-section-head">
                    <h2 className="ws-section-title">Active Research Projects</h2>
                    <Link href="/research" className="ws-link-muted">
                      View all →
                    </Link>
                  </div>

                  {data.recentResearch.length === 0 ? (
                    <EmptyState
                      title="No research projects yet"
                      description="Create a research workspace to organize sources, notes, and cited AI investigations."
                      action={
                        <Link href="/research?new=1" className="ws-btn ws-btn-primary ws-btn-sm">
                          New Research Project
                        </Link>
                      }
                    />
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {data.recentResearch.map((project) => (
                        <Link
                          key={project.id}
                          href={`/research/${project.id}`}
                          className="ws-panel-interactive"
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                            <strong style={{ fontSize: 14, color: "var(--text-primary)" }}>
                              {project.name}
                            </strong>
                            <StatusPill status={project.status} />
                          </div>
                          {project.objective || project.overview ? (
                            <p
                              style={{
                                margin: "6px 0 10px",
                                fontSize: 12.5,
                                color: "var(--text-secondary)",
                                display: "-webkit-box",
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: "vertical",
                                overflow: "hidden",
                              }}
                            >
                              {project.objective || project.overview}
                            </p>
                          ) : null}
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, fontSize: 11.5, color: "var(--text-muted)" }}>
                            <span>
                              {project.sourceCount} sources · {project.noteCount} notes · {project.documentCount} reports
                            </span>
                            <span>{formatRelativeDate(project.updatedAt)}</span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>

                <section>
                  <div className="ws-section-head">
                    <h2 className="ws-section-title">Active Plans &amp; Roadmaps</h2>
                    <Link href="/planning" className="ws-link-muted">
                      View all →
                    </Link>
                  </div>

                  {data.recentPlans.length === 0 ? (
                    <EmptyState
                      title="No active plans yet"
                      description="Build a roadmap, schedule, strategy, or project plan with editable tasks and milestones."
                      action={
                        <Link href="/planning?new=1" className="ws-btn ws-btn-primary ws-btn-sm">
                          New Plan
                        </Link>
                      }
                    />
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {data.recentPlans.map((plan) => (
                        <Link
                          key={plan.id}
                          href={`/planning/${plan.id}`}
                          className="ws-panel-interactive"
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                            <strong style={{ fontSize: 14, color: "var(--text-primary)" }}>
                              {plan.name}
                            </strong>
                            <span className="ws-pill">{plan.planType.replace(/_/g, " ")}</span>
                          </div>
                          {plan.objective || plan.overview ? (
                            <p
                              style={{
                                margin: "6px 0 10px",
                                fontSize: 12.5,
                                color: "var(--text-secondary)",
                                display: "-webkit-box",
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: "vertical",
                                overflow: "hidden",
                              }}
                            >
                              {plan.objective || plan.overview}
                            </p>
                          ) : null}
                          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                            <div className="ws-progress-track">
                              <div
                                className="ws-progress-fill"
                                style={{ width: `${plan.progressPct}%` }}
                              />
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--text-muted)" }}>
                              <span>
                                {plan.completedTaskCount}/{plan.taskCount} tasks · {plan.progressPct}%
                              </span>
                              <span>{formatRelativeDate(plan.updatedAt)}</span>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Recent Conversations + Recently Accessed Documents */}
              <div className="ws-grid-2">
                <section>
                  <div className="ws-section-head">
                    <h2 className="ws-section-title">Recent Conversations</h2>
                    <Link href="/chat" className="ws-link-muted">
                      Open Chat →
                    </Link>
                  </div>

                  {data.recentChats.length === 0 ? (
                    <EmptyState
                      title="No conversations yet"
                      description="Start a general AI chat for brainstorming, writing, analysis, or exploring ideas."
                      action={
                        <Link href="/chat" className="ws-btn ws-btn-sm">
                          Start Chat
                        </Link>
                      }
                    />
                  ) : (
                    <div className="ws-panel" style={{ padding: 0, overflow: "hidden" }}>
                      {data.recentChats.map((chat, idx) => (
                        <Link
                          key={chat.id}
                          href={`/chat?id=${chat.id}`}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 12,
                            padding: "12px 16px",
                            textDecoration: "none",
                            color: "inherit",
                            borderTop: idx > 0 ? "1px solid var(--border)" : "none",
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                              {chat.title}
                            </div>
                            <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                              {chat.mode} · {chat.messageCount} messages
                            </div>
                          </div>
                          <span style={{ fontSize: 11.5, color: "var(--text-muted)", flexShrink: 0 }}>
                            {formatRelativeDate(chat.updatedAt)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>

                <section>
                  <div className="ws-section-head">
                    <h2 className="ws-section-title">Recently Accessed Documents</h2>
                    <Link href="/library" className="ws-link-muted">
                      Open Library →
                    </Link>
                  </div>

                  {data.recentLibrary.length === 0 ? (
                    <EmptyState
                      title="Library is empty"
                      description="Upload files, save research notes, or generate reports to build your knowledge base."
                      action={
                        <Link href="/library" className="ws-btn ws-btn-sm">
                          Open Library
                        </Link>
                      }
                    />
                  ) : (
                    <div className="ws-panel" style={{ padding: 0, overflow: "hidden" }}>
                      {data.recentLibrary.map((docItem, idx) => (
                        <Link
                          key={docItem.id}
                          href={`/library?id=${docItem.id}`}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 12,
                            padding: "12px 16px",
                            textDecoration: "none",
                            color: "inherit",
                            borderTop: idx > 0 ? "1px solid var(--border)" : "none",
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                              {docItem.title}
                            </div>
                            <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                              {docItem.resourceType.replace(/_/g, " ")} · {docItem.folder}
                            </div>
                          </div>
                          <span style={{ fontSize: 11.5, color: "var(--text-muted)", flexShrink: 0 }}>
                            {formatRelativeDate(docItem.updatedAt)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Recent Activity */}
              {data.recentActivity.length > 0 ? (
                <section>
                  <div className="ws-section-head">
                    <h2 className="ws-section-title">Recent Activity</h2>
                  </div>
                  <div className="ws-panel" style={{ padding: 0, overflow: "hidden" }}>
                    {data.recentActivity.slice(0, 6).map((act, idx) => (
                      <Link
                        key={act.id}
                        href={act.href || "/home"}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                          padding: "11px 16px",
                          textDecoration: "none",
                          color: "inherit",
                          borderTop: idx > 0 ? "1px solid var(--border)" : "none",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flexWrap: "wrap" }}>
                          <span className="ws-pill">{act.workspace}</span>
                          <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                            <span style={{ fontSize: 13, fontWeight: 500 }}>{act.entityTitle}</span>
                            {act.summary ? (
                              <span style={{ fontSize: 12.5, color: "var(--text-muted)", marginLeft: 6 }}>
                                — {act.summary}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <span style={{ fontSize: 11.5, color: "var(--text-muted)", flexShrink: 0 }}>
                          {formatRelativeDate(act.createdAt)}
                        </span>
                      </Link>
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
