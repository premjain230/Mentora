"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { markHomeCompleted } from "@/lib/auth-flow";
import { workspaceRequest } from "@/lib/workspace/client";
import { getStudyUrl } from "@/lib/workspace/host";
import type {
  LibraryResource,
  PlanningProject,
  ResearchProject,
  SkillStudioRecord,
  WorkspaceActivityItem,
  WorkspaceChat,
} from "@/lib/workspace/types";
import {
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  formatRelativeDate,
} from "./UiPrimitives";
import { FocusLauncher } from "./FocusLauncher";
import { StudyTrackerPanel } from "./StudyTrackerPanel";
import {
  DistributionBubbleChart,
  IconArrowUpRight,
  IconLayers,
  IconLivePractice,
  IconPlus,
  IconStudy,
  IconTarget,
  MomentumWaveChart,
  VelocityBarChart,
  WorkspaceTopologySvg,
  type MomentumPoint,
} from "./WorkspaceSvgs";

interface DashboardData {
  recentResearch: ResearchProject[];
  recentPlans: PlanningProject[];
  recentChats: WorkspaceChat[];
  recentLibrary: LibraryResource[];
  recentNotebooks?: Array<{
    id: string;
    title: string;
    summary: string;
    paperStyle: string;
    nodeCount: number;
    linkedPlanId: string | null;
    updatedAt: string | null;
  }>;
  recentActivity: WorkspaceActivityItem[];
  recentSkillProjects?: Array<{
    id: string;
    title: string;
    runtimeType: string;
    updatedAt: string | null;
  }>;
  recentStudios?: SkillStudioRecord[];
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
  streak?: {
    currentStreak: number;
    longestStreak: number;
    lastQualifyingDate: string | null;
    todayCompleted: boolean;
    timezone: string;
    recentDays?: string[];
  };
  crucibleStats?: {
    highestScore: number | null;
    completedCount: number;
    bestCategoryLabel: string | null;
  };
}

type DashTab = "overview" | "workspaces" | "plans" | "activity";
type TimeWindow = 7 | 14 | 30;
type VelocityMode = "plans" | "studios";
type FeedFilter = "all" | "chats" | "library" | "activity";

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function toDayKey(dateInput?: string | null): string | null {
  if (!dateInput) return null;
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const LIVE_PRACTICE_QUICK = [
  { id: "job_interview", label: "Job Interview", tag: "Behavioral" },
  { id: "technical_interview", label: "Technical Interview", tag: "Systems" },
  { id: "investor_pitch", label: "Investor Pitch", tag: "Fundraising" },
  { id: "academic_viva", label: "Academic Viva", tag: "Defense" },
  { id: "negotiation", label: "Negotiation", tag: "Terms" },
];

export function DashboardView() {
  const router = useRouter();
  const { user, userData, patchUserData } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [promptInput, setPromptInput] = useState("");
  const [host, setHost] = useState("");

  const [activeTab, setActiveTab] = useState<DashTab>("overview");
  const [timeWindow, setTimeWindow] = useState<TimeWindow>(14);
  const [velocityMode, setVelocityMode] = useState<VelocityMode>("plans");
  const [feedFilter, setFeedFilter] = useState<FeedFilter>("all");

  useEffect(() => {
    setHost(window.location.host);
  }, []);

  const homeMarkedRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (!user?.uid) return;
    if (userData?.homeCompleted) return;
    if (homeMarkedRef.current === user.uid) return;
    homeMarkedRef.current = user.uid;
    patchUserData({ homeCompleted: true });
    void markHomeCompleted(user.uid);
  }, [user?.uid, userData?.homeCompleted, patchUserData]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const res = await workspaceRequest<DashboardData>(`dashboard?tz=${encodeURIComponent(tz)}`);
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
  const initial = (firstName || "L").charAt(0).toUpperCase();

  const handleQuickLaunch = (target: "chat" | "research" | "planning") => {
    const q = promptInput.trim();
    const encoded = q ? encodeURIComponent(q) : "";
    if (target === "chat") {
      router.push(encoded ? `/chat?prompt=${encoded}` : "/chat");
      return;
    }
    if (target === "research") {
      router.push(encoded ? `/chat?mode=research&prompt=${encoded}` : "/chat?mode=research");
      return;
    }
    const planPrompt = q ? `Help me plan: ${q}` : "I want to plan a new project. Help me structure it.";
    router.push(`/chat?prompt=${encodeURIComponent(planPrompt)}`);
  };

  const studyHref = getStudyUrl("/home", host);

  /* ── Real Derived Metrics & Series ─────────────────────────────────────── */
  const activityDaySet = useMemo(() => {
    const set = new Set<string>();
    if (!data) return set;
    (data.streak?.recentDays || []).forEach((dayKey) => {
      if (dayKey) set.add(dayKey);
    });
    data.recentActivity.forEach((a) => {
      const k = toDayKey(a.createdAt);
      if (k) set.add(k);
    });
    return set;
  }, [data]);

  const momentumPoints: MomentumPoint[] = useMemo(() => {
    const now = new Date();
    const actMap = new Map<string, number>();
    const updMap = new Map<string, number>();

    if (data) {
      data.recentActivity.forEach((a) => {
        const k = toDayKey(a.createdAt);
        if (k) actMap.set(k, (actMap.get(k) || 0) + 1);
      });
      [...data.recentChats, ...data.recentPlans, ...data.recentResearch, ...data.recentLibrary, ...(data.recentStudios || [])].forEach(
        (item) => {
          const k = toDayKey(item.updatedAt);
          if (k) updMap.set(k, (updMap.get(k) || 0) + 1);
        }
      );
    }

    const pts: MomentumPoint[] = [];
    for (let i = timeWindow - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const dateKey = `${y}-${m}-${day}`;
      const label = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
      pts.push({
        dateKey,
        label,
        primary: actMap.get(dateKey) || 0,
        secondary: updMap.get(dateKey) || 0,
      });
    }
    return pts;
  }, [data, timeWindow]);

  const calendarGrid = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const monthLabel = now.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayDate = now.getDate();

    const cells: { day: number; active: boolean; isToday: boolean }[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      cells.push({
        day,
        active: activityDaySet.has(key),
        isToday: day === todayDate,
      });
    }
    const activeCount = cells.filter((c) => c.active).length;
    return { monthLabel, cells, activeCount };
  }, [activityDaySet]);

  const velocityItems = useMemo(() => {
    if (!data) return [];
    if (velocityMode === "studios" && data.recentStudios?.length) {
      return data.recentStudios.map((s) => ({
        id: s.id,
        label: s.skillName,
        value: s.masteryPct,
        href: s.chatId ? `/chat?id=${s.chatId}` : "/skills/studio",
      }));
    }
    return data.recentPlans.map((p) => ({
      id: p.id,
      label: p.name,
      value: p.progressPct,
      href: `/planning/${p.id}`,
    }));
  }, [data, velocityMode]);

  const avgPlanProgress = useMemo(() => {
    if (!data?.recentPlans.length) return 0;
    const sum = data.recentPlans.reduce((acc, p) => acc + p.progressPct, 0);
    return Math.round(sum / data.recentPlans.length);
  }, [data]);

  const totalWorkspaceItems = data
    ? data.recentChats.length +
      data.recentPlans.length +
      data.recentResearch.length +
      data.recentLibrary.length +
      (data.recentStudios?.length ?? 0)
    : 0;

  const distributionSlices = useMemo(() => {
    if (!data) return [];
    return [
      { id: "chats", label: "Chats", count: data.recentChats.length, color: "var(--accent)", href: "/chat" },
      { id: "plans", label: "Plans", count: data.recentPlans.length, color: "var(--amber)", href: "/planning" },
      { id: "library", label: "Library", count: data.recentLibrary.length, color: "var(--green)", href: "/library" },
      { id: "research", label: "Research", count: data.recentResearch.length, color: "var(--accent-strong)", href: "/research" },
    ];
  }, [data]);

  return (
    <div className="ws-shell">
      {/* ── Reference-Inspired Top Pill Navigation Bar ── */}
      <header className="la-bento-topbar">
        <div className="la-bento-brand">
          <span className="la-bento-greeting-dot" aria-hidden="true" />
          <div>
            <div className="la-bento-title">
              {getTimeGreeting()}, {firstName}
            </div>
            <div className="la-bento-sub">
              {data?.studySummary?.trackName
                ? `${data.studySummary.trackName} · Learning Allied`
                : data?.profile?.occupationRole || "Learning Allied Workspace"}
            </div>
          </div>
        </div>

        <nav className="la-pill-nav la-desktop-only" aria-label="Dashboard sections">
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "workspaces", label: "Workspaces" },
              { id: "plans", label: "Plans & Courses" },
              { id: "activity", label: "Activity" },
            ] as { id: DashTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`la-pill-tab ${activeTab === tab.id ? "is-active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="la-bento-actions">
          <Link
            href="/chat?tool=live-practice"
            className="ws-btn ws-btn-primary ws-btn-sm la-icon-action-btn"
            aria-label="Live Practice"
            title="Live Practice"
          >
            <IconLivePractice size={14} />
            <span className="ws-btn-label">Live Practice</span>
          </Link>
          <a
            href={studyHref}
            className="ws-btn ws-btn-sm la-icon-action-btn"
            aria-label="Open Learning Allied Study Platform"
            title="Open Learning Allied Study Platform"
          >
            <IconStudy size={14} />
            <span className="ws-btn-label">Study</span>
          </a>
          <Link href="/profile" className="la-user-chip" title={fullName || "Profile"}>
            {userData?.photoURL ? (
              <img src={userData.photoURL} alt={fullName || "User"} className="la-user-avatar" />
            ) : (
              <span className="la-user-avatar-fallback">{initial}</span>
            )}
            <span className="la-user-chip-name">{firstName}</span>
          </Link>
        </div>
      </header>

      <div className="ws-scroll">
        <div className="ws-container la-bento-wrap">
          {/* Mobile-Only Dashboard Section Pills */}
          <div className="la-mobile-dash-controls">
            <nav className="la-pill-nav la-mobile-pill-nav" aria-label="Dashboard sections mobile">
              {(
                [
                  { id: "overview", label: "Overview" },
                  { id: "workspaces", label: "Workspaces" },
                  { id: "plans", label: "Plans & Courses" },
                  { id: "activity", label: "Activity" },
                ] as { id: DashTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`la-pill-tab ${activeTab === tab.id ? "is-active" : ""}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          {error ? <ErrorBanner message={error} onRetry={loadDashboard} /> : null}

          {loading ? (
            <LoadingBlock rows={5} />
          ) : data ? (
            <>
              {/* ── Focus Launcher: Single highest-leverage next step ── */}
              {activeTab === "overview" && (
                <FocusLauncher
                  recentPlans={data.recentPlans}
                  recentResearch={data.recentResearch}
                  recentChats={data.recentChats}
                  recentStudios={data.recentStudios}
                  streak={data.streak}
                  crucibleStats={data.crucibleStats}
                />
              )}

              {/* ── ROW 1: Momentum + Calendar (Left) | Studio & Plan Velocity (Right) ── */}
              {(activeTab === "overview" || activeTab === "plans") && (
                <div className="la-bento-row-1">
                  {/* Card 1: Workspace Momentum + Activity Calendar */}
                  <section className="ws-panel la-bento-card la-momentum-card" aria-label="Workspace Momentum">
                    <div className="la-momentum-main">
                      <div className="la-card-head">
                        <div>
                          <h2 className="la-card-title">Workspace Momentum</h2>
                          <p className="la-card-caption">
                            {data.profile?.headline ||
                              data.profile?.primaryGoal ||
                              "Real activity & updated items across your workspace"}
                          </p>
                        </div>
                        <div className="la-seg-group" role="group" aria-label="Timeframe">
                          {([7, 14, 30] as TimeWindow[]).map((days) => (
                            <button
                              key={days}
                              type="button"
                              className={`la-seg-btn ${timeWindow === days ? "is-active" : ""}`}
                              onClick={() => setTimeWindow(days)}
                            >
                              {days}d
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="la-kpi-strip">
                        <div className="la-kpi-block">
                          <div className="la-kpi-row">
                            <span className="la-kpi-num">{data.streak?.currentStreak ?? 0}d</span>
                            <span className={`la-kpi-badge ${data.streak?.todayCompleted ? "is-ok" : ""}`}>
                              {data.streak?.todayCompleted
                                ? "Today complete"
                                : `Best ${data.streak?.longestStreak ?? 0}d`}
                            </span>
                          </div>
                          <span className="la-kpi-label">
                            Streak · {Math.round((Math.min(14, activityDaySet.size) / 14) * 100)}% Momentum
                          </span>
                        </div>
                        <div className="la-kpi-block">
                          <div className="la-kpi-row">
                            <span className="la-kpi-num">
                              {data.crucibleStats?.highestScore !== null &&
                              data.crucibleStats?.highestScore !== undefined
                                ? data.crucibleStats.highestScore
                                : data.studySummary?.masteredConceptsCount ?? 0}
                            </span>
                            <span className="la-kpi-badge">
                              {data.crucibleStats?.highestScore !== null &&
                              data.crucibleStats?.highestScore !== undefined
                                ? `${data.crucibleStats.completedCount} sessions`
                                : `${data.skillsSummary?.completedLessonsCount ?? 0} lessons`}
                            </span>
                          </div>
                          <span className="la-kpi-label">
                            {data.crucibleStats?.highestScore !== null &&
                            data.crucibleStats?.highestScore !== undefined
                              ? "Best Live Practice score"
                              : "Concepts mastered"}
                          </span>
                        </div>
                      </div>

                      <MomentumWaveChart points={momentumPoints} />
                    </div>

                    {/* Embedded Activity Calendar Matrix (matches reference) */}
                    <div className="la-calendar-panel">
                      <div className="la-calendar-head">
                        <span className="la-calendar-month">{calendarGrid.monthLabel}</span>
                        <span className="ws-pill" style={{ fontSize: 10.5, padding: "2px 8px" }}>
                          {calendarGrid.activeCount} active
                        </span>
                      </div>
                      <div className="la-calendar-grid" aria-label="Monthly activity calendar">
                        {calendarGrid.cells.map((c) => (
                          <div
                            key={c.day}
                            className={`la-cal-day ${c.active ? "is-active" : ""} ${
                              c.isToday ? "is-today" : ""
                            }`}
                            title={
                              c.active
                                ? `Active on day ${c.day}`
                                : `Day ${c.day}`
                            }
                          >
                            {c.day}
                          </div>
                        ))}
                      </div>
                      <Link href="/chat" className="la-calendar-footer">
                        <span>
                          {data.recentChats.length} threads · {data.recentPlans.length} plans
                        </span>
                        <IconArrowUpRight size={13} />
                      </Link>
                    </div>
                  </section>

                  {/* Real Study Tracking, Plan Sync & Mastery & Practice */}
                  <StudyTrackerPanel />

                  {/* Card 2: Studio & Plan Velocity (Vertical Hatched Bar Chart) */}
                  <section className="ws-panel la-bento-card" aria-label="Plan and Skill Velocity">
                    <div className="la-card-head">
                      <div>
                        <h2 className="la-card-title">Progress Velocity</h2>
                        <p className="la-card-caption">Completion across active tracks</p>
                      </div>
                      <div className="la-seg-group" role="group" aria-label="Progress source">
                        <button
                          type="button"
                          className={`la-seg-btn ${velocityMode === "plans" ? "is-active" : ""}`}
                          onClick={() => setVelocityMode("plans")}
                        >
                          Plans
                        </button>
                        <button
                          type="button"
                          className={`la-seg-btn ${velocityMode === "studios" ? "is-active" : ""}`}
                          onClick={() => setVelocityMode("studios")}
                        >
                          Studios
                        </button>
                      </div>
                    </div>

                    <div className="la-kpi-strip" style={{ marginBottom: 8 }}>
                      <div className="la-kpi-block">
                        <span className="la-kpi-num">{avgPlanProgress}%</span>
                        <span className="la-kpi-label">Avg plan completion</span>
                      </div>
                      <div className="la-sub-kpis">
                        <Link href="/planning" className="la-mini-stat">
                          <IconTarget size={14} />
                          <div>
                            <strong>{data.recentPlans.length}</strong>
                            <span>Plans</span>
                          </div>
                        </Link>
                        <Link href="/course" className="la-mini-stat">
                          <IconLayers size={14} />
                          <div>
                            <strong>{data.skillsSummary?.completedLessonsCount ?? 0}</strong>
                            <span>Chapters</span>
                          </div>
                        </Link>
                      </div>
                    </div>

                    {velocityItems.length > 0 ? (
                      <VelocityBarChart items={velocityItems} />
                    ) : (
                      <div className="la-mini-empty">
                        <p>
                          No active {velocityMode === "plans" ? "plans" : "skill studios"} yet.
                        </p>
                        <Link
                          href={
                            velocityMode === "plans"
                              ? "/chat?prompt=I%20want%20to%20plan%20a%20new%20project.%20Help%20me%20structure%20it."
                              : "/chat?prompt=I%20want%20to%20learn%20Python%20from%20scratch."
                          }
                          className="ws-btn ws-btn-primary ws-btn-sm"
                        >
                          <IconPlus size={13} />
                          <span>{velocityMode === "plans" ? "Plan in Chat" : "Start Skill Studio"}</span>
                        </Link>
                      </div>
                    )}

                    {/* Time Leak Weekly Autopsy */}
                    <div
                      style={{
                        marginTop: 10,
                        padding: "8px 12px",
                        borderRadius: 10,
                        fontSize: 12,
                        color: "var(--text-secondary)",
                        background: "rgba(255,255,255,0.03)",
                        border: "1px solid var(--border, rgba(255,255,255,0.08))",
                      }}
                    >
                      <strong style={{ color: "var(--text-primary)" }}>Time Leak Check:</strong>{" "}
                      {data.recentPlans.length >= 2 && avgPlanProgress < 30
                        ? `You have ${data.recentPlans.length} active plans at ${avgPlanProgress}% avg completion — ship 1 tiny task before planning more.`
                        : data.recentChats.length > (data.recentStudios?.length ?? 0) * 3 + 4 &&
                            (data.crucibleStats?.completedCount ?? 0) === 0
                          ? `Heavy reading/chat (${data.recentChats.length} threads) vs 0 live practice runs — run one 10m Crucible round to lock it in.`
                          : `Balanced mix across ${data.recentPlans.length} plan(s), ${data.recentChats.length} chat(s), and ${data.recentStudios?.length ?? 0} studio(s).`}
                    </div>
                  </section>
                </div>
              )}

              {/* ── Recent Notebook Pages ── */}
              {(activeTab === "overview" || activeTab === "workspaces") && (
                <section className="ws-panel la-bento-card" aria-label="Recent Notebook Pages">
                  <div className="la-card-head">
                    <div>
                      <h2 className="la-card-title">Recent Notebook Pages</h2>
                      <p className="la-card-caption">Your paper sheets, concept cards, and visual flowcharts</p>
                    </div>
                    <Link href="/notebook" className="la-pill-link">
                      Open Notebook <IconArrowUpRight size={12} />
                    </Link>
                  </div>
                  {(data.recentNotebooks || []).length > 0 ? (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                        gap: 12,
                      }}
                    >
                      {(data.recentNotebooks || []).map((nb) => (
                        <Link
                          key={nb.id}
                          href={`/notebook?id=${nb.id}`}
                          className="ws-panel-interactive"
                          style={{
                            padding: "14px 16px",
                            borderRadius: 12,
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                            <span className="ws-pill" style={{ fontSize: 10, textTransform: "capitalize" }}>
                              {nb.paperStyle} paper
                            </span>
                            <span style={{ fontSize: 11, color: "var(--text-faint)" }}>
                              {formatRelativeDate(nb.updatedAt)}
                            </span>
                          </div>
                          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {nb.title}
                          </div>
                          {nb.summary ? (
                            <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.45, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                              {nb.summary}
                            </div>
                          ) : null}
                          <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: "auto", paddingTop: 4 }}>
                            {nb.nodeCount} diagram nodes{nb.linkedPlanId ? " · Linked Plan" : ""}
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title="No notebook pages yet"
                      description="Open your Notebook to write on paper sheets, build concept cards, and sketch flowcharts."
                      action={
                        <Link href="/notebook" className="ws-btn ws-btn-primary ws-btn-sm">
                          Create First Page →
                        </Link>
                      }
                    />
                  )}
                </section>
              )}

              {/* ── ROW 2: Live Practice + Quick Ask | Distribution Bubbles | Recent Work ── */}
              {(activeTab === "overview" || activeTab === "workspaces" || activeTab === "activity") && (
                <div className="la-bento-row-2">
                  {/* Card 3: Live Practice & Quick AI Launch */}
                  {(activeTab === "overview" || activeTab === "workspaces") && (
                    <section className="ws-panel la-bento-card" aria-label="Live Practice Scenarios">
                      <div className="la-card-head">
                        <div>
                          <h2 className="la-card-title">Live Practice</h2>
                          <p className="la-card-caption">Rehearse high-stakes scenarios with AI</p>
                        </div>
                        <Link href="/chat?tool=live-practice" className="la-pill-link">
                          Open in AI <IconArrowUpRight size={12} />
                        </Link>
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const q = promptInput.trim();
                          const practicePrompt = q
                            ? `I need live practice for: ${q}`
                            : "I need live practice. Help me rehearse a high-stakes conversation.";
                          router.push(`/chat?tool=live-practice&prompt=${encodeURIComponent(practicePrompt)}`);
                        }}
                        className="la-quick-ask"
                      >
                        <input
                          type="text"
                          className="ws-input"
                          value={promptInput}
                          onChange={(e) => setPromptInput(e.target.value)}
                          placeholder="Describe a scenario to practice live..."
                          aria-label="Describe a scenario to practice live"
                        />
                        <button type="submit" className="ws-btn ws-btn-accent ws-btn-sm">
                          Practice
                        </button>
                      </form>

                      <div className="la-ranked-list">
                        {LIVE_PRACTICE_QUICK.map((cat, idx) => (
                          <Link
                            key={cat.id}
                            href={`/chat?tool=live-practice&prompt=${encodeURIComponent(`I need live practice for a ${cat.label} (${cat.tag}).`)}`}
                            className="la-ranked-row"
                          >
                            <span className="la-rank-idx">{idx + 1}</span>
                            <div className="la-rank-meta">
                              <strong>{cat.label}</strong>
                              <span>{cat.tag}</span>
                            </div>
                            <span className="la-rank-action">
                              Start <IconArrowUpRight size={12} />
                            </span>
                          </Link>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Card 4: Workspace Distribution (Proportional SVG Bubbles) */}
                  {(activeTab === "overview" || activeTab === "workspaces") && (
                    <section className="ws-panel la-bento-card" aria-label="Workspace Distribution">
                      <div className="la-card-head">
                        <div>
                          <h2 className="la-card-title">Workspace Mix</h2>
                          <p className="la-card-caption">Distribution by active module</p>
                        </div>
                        <Link href="/chat?tool=mental-model" className="la-pill-link">
                          Models <IconArrowUpRight size={12} />
                        </Link>
                      </div>

                      <DistributionBubbleChart slices={distributionSlices} />

                      <div className="la-bubble-legend">
                        {distributionSlices.map((s) => (
                          <Link key={s.id} href={s.href} className="la-legend-item">
                            <span className="la-legend-dot" style={{ background: s.color }} />
                            <span>{s.label}</span>
                            <strong>{s.count}</strong>
                          </Link>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Card 5: Connected Topology + Recent Activity & Threads */}
                  {(activeTab === "overview" || activeTab === "activity") && (
                    <section
                      className={`ws-panel la-bento-card la-wide-feed ${
                        activeTab === "activity" ? "is-full-span" : ""
                      }`}
                      aria-label="Recent Activity and Threads"
                    >
                      <div className="la-card-head">
                        <div>
                          <h2 className="la-card-title">Connected Workspace</h2>
                          <p className="la-card-caption">
                            {totalWorkspaceItems} items synced across modules
                          </p>
                        </div>
                        <div className="la-seg-group" role="group" aria-label="Filter recent items">
                          {(
                            [
                              { id: "all", label: "All" },
                              { id: "chats", label: "Chats" },
                              { id: "library", label: "Library" },
                              { id: "activity", label: "Events" },
                            ] as { id: FeedFilter; label: string }[]
                          ).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              className={`la-seg-btn ${feedFilter === f.id ? "is-active" : ""}`}
                              onClick={() => setFeedFilter(f.id)}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="la-feed-split">
                        <div className="la-topology-box">
                          <WorkspaceTopologySvg
                            chats={data.recentChats.length}
                            plans={data.recentPlans.length}
                            research={data.recentResearch.length}
                            library={data.recentLibrary.length}
                          />
                          <div className="la-topology-links">
                            <Link href="/notebook" className="ws-btn ws-btn-sm">
                              Notebook
                            </Link>
                            <Link href="/course" className="ws-btn ws-btn-sm">
                              Courses
                            </Link>
                            <Link href="/library" className="ws-btn ws-btn-sm">
                              Library
                            </Link>
                          </div>
                        </div>

                        <div className="la-feed-list">
                          {(feedFilter === "all" || feedFilter === "chats") &&
                            data.recentChats.slice(0, 3).map((chat) => (
                              <Link
                                key={`chat-${chat.id}`}
                                href={`/chat?id=${chat.id}`}
                                className="la-feed-row"
                              >
                                <div className="la-feed-row-main">
                                  <span className="la-feed-tag">Chat</span>
                                  <strong className="la-feed-row-title">{chat.title}</strong>
                                </div>
                                <span className="la-feed-row-time">
                                  {formatRelativeDate(chat.updatedAt)}
                                </span>
                              </Link>
                            ))}

                          {(feedFilter === "all" || feedFilter === "library") &&
                            data.recentLibrary.slice(0, 3).map((doc) => (
                              <Link
                                key={`lib-${doc.id}`}
                                href={`/library?id=${doc.id}`}
                                className="la-feed-row"
                              >
                                <div className="la-feed-row-main">
                                  <span className="la-feed-tag is-green">Library</span>
                                  <strong className="la-feed-row-title">{doc.title}</strong>
                                </div>
                                <span className="la-feed-row-time">
                                  {formatRelativeDate(doc.updatedAt)}
                                </span>
                              </Link>
                            ))}

                          {(feedFilter === "all" || feedFilter === "activity") &&
                            data.recentActivity.slice(0, 3).map((act) => (
                              <Link
                                key={`act-${act.id}`}
                                href={act.href || "/home"}
                                className="la-feed-row"
                              >
                                <div className="la-feed-row-main">
                                  <span className="la-feed-tag is-amber">{act.workspace}</span>
                                  <strong className="la-feed-row-title">{act.entityTitle}</strong>
                                </div>
                                <span className="la-feed-row-time">
                                  {formatRelativeDate(act.createdAt)}
                                </span>
                              </Link>
                            ))}

                          {data.recentChats.length === 0 &&
                          data.recentLibrary.length === 0 &&
                          data.recentActivity.length === 0 ? (
                            <EmptyState
                              title="No recent items yet"
                              description="Start a conversation, create a plan, or save a resource in your library."
                              action={
                                <Link href="/chat" className="ws-btn ws-btn-primary ws-btn-sm">
                                  Open AI Chat
                                </Link>
                              }
                            />
                          ) : null}
                        </div>
                      </div>
                    </section>
                  )}
                </div>
              )}

              {/* ── Detailed Plans & Skill Studios (when Plans & Skills tab is selected) ── */}
              {activeTab === "plans" && (
                <div className="ws-grid-2">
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
                        description="Start planning inside AI Chat to build roadmaps and milestones."
                        action={
                          <Link
                            href="/chat?prompt=I%20want%20to%20plan%20a%20new%20project.%20Help%20me%20structure%20it."
                            className="ws-btn ws-btn-primary ws-btn-sm"
                          >
                            Plan in Chat
                          </Link>
                        }
                      />
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {data.recentPlans.map((plan) => (
                          <Link key={plan.id} href={`/planning/${plan.id}`} className="ws-panel-interactive">
                            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                              <strong style={{ fontSize: 14 }}>{plan.name}</strong>
                              <span className="ws-pill">{plan.progressPct}%</span>
                            </div>
                            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                              {plan.completedTaskCount}/{plan.taskCount} tasks · {formatRelativeDate(plan.updatedAt)}
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </section>

                  <section>
                    <div className="ws-section-head">
                      <h2 className="ws-section-title">Skill Studios &amp; Mastery</h2>
                      <Link href="/skills" className="ws-link-muted">
                        Open Studio →
                      </Link>
                    </div>
                    {!data.recentStudios || data.recentStudios.length === 0 ? (
                      <EmptyState
                        title="No active skill studios yet"
                        description="Launch an interactive Skill Studio in Chat to track mastery."
                        action={
                          <Link
                            href="/chat?prompt=I%20want%20to%20learn%20Python%20from%20scratch."
                            className="ws-btn ws-btn-primary ws-btn-sm"
                          >
                            Launch Skill Studio
                          </Link>
                        }
                      />
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {data.recentStudios.map((studio) => (
                          <Link
                            key={studio.id}
                            href={studio.chatId ? `/chat?id=${studio.chatId}` : "/skills/studio"}
                            className="ws-panel-interactive"
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                              <strong style={{ fontSize: 14 }}>{studio.skillName}</strong>
                              <span className="ws-pill ws-pill-accent">{studio.masteryPct}% mastery</span>
                            </div>
                            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4, textTransform: "capitalize" }}>
                              {studio.archetype.replace("_", " ")} · {studio.level}
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
