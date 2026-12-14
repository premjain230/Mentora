"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { workspaceRequest } from "@/lib/workspace/client";
import { EmptyState, ErrorBanner, LoadingBlock, formatRelativeDate } from "../UiPrimitives";
import {
  DistributionBubbleChart,
  MomentumWaveChart,
  VelocityBarChart,
  type MomentumPoint,
} from "../WorkspaceSvgs";
import { IconShield } from "../SocialSvgs";
import type {
  CollabActivityItem,
  CollabLibraryItem,
  CollabMember,
  CollabPlan,
  CollabProject,
  CollabResearch,
  CollabSection,
} from "./types";

interface MemberDashboardData {
  owner: CollabMember;
  isSelf: boolean;
  privacy: {
    allowViewProjects: boolean;
    allowViewActivity: boolean;
    allowViewContributions: boolean;
  };
  projects: CollabProject[];
  plans: CollabPlan[];
  research: CollabResearch[];
  library: CollabLibraryItem[];
  activity: CollabActivityItem[];
  sharedGoals: Array<{ id: string; title: string; done: boolean }>;
}

function toDayKey(dateInput?: string | null): string | null {
  if (!dateInput) return null;
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function CollabDashboardView({
  workspaceId,
  workspaceName,
  members,
  currentUid,
  onNavigate,
}: {
  workspaceId: string;
  workspaceName: string;
  members: CollabMember[];
  currentUid: string;
  onNavigate: (section: CollabSection) => void;
}) {
  const [selectedUid, setSelectedUid] = useState(currentUid);
  const [data, setData] = useState<MemberDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [privateBlocked, setPrivateBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timeWindow, setTimeWindow] = useState<7 | 14 | 30>(14);

  const loadMemberDash = useCallback(
    async (targetUid: string) => {
      setLoading(true);
      setError(null);
      setPrivateBlocked(false);
      try {
        const res = await workspaceRequest<MemberDashboardData>(
          `collab?action=member_dashboard&workspaceId=${encodeURIComponent(workspaceId)}&targetUid=${encodeURIComponent(targetUid)}`
        );
        setData(res);
      } catch (err: any) {
        if (err?.status === 403 || err?.details?.isPrivate) {
          setPrivateBlocked(true);
          setData(null);
        } else {
          setError(err?.message || "Could not load member dashboard.");
        }
      } finally {
        setLoading(false);
      }
    },
    [workspaceId]
  );

  useEffect(() => {
    void loadMemberDash(selectedUid);
  }, [selectedUid, loadMemberDash]);

  const momentumPoints: MomentumPoint[] = useMemo(() => {
    const now = new Date();
    const actMap = new Map<string, number>();
    const updMap = new Map<string, number>();
    if (data) {
      data.activity.forEach((a) => {
        const k = toDayKey(a.createdAt);
        if (k) actMap.set(k, (actMap.get(k) || 0) + 1);
      });
      [...data.projects, ...data.plans, ...data.research].forEach((item) => {
        const k = toDayKey(item.updatedAt);
        if (k) updMap.set(k, (updMap.get(k) || 0) + 1);
      });
    }
    const pts: MomentumPoint[] = [];
    for (let i = timeWindow - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      pts.push({
        dateKey,
        label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        primary: actMap.get(dateKey) || 0,
        secondary: updMap.get(dateKey) || 0,
      });
    }
    return pts;
  }, [data, timeWindow]);

  const velocityItems = useMemo(() => {
    if (!data) return [];
    const combined = [
      ...data.projects.map((p) => ({
        id: p.id,
        label: p.title,
        value: p.progressPct || 0,
        href: "#projects",
      })),
      ...data.plans.map((p) => ({
        id: p.id,
        label: p.title,
        value: p.progressPct || 0,
        href: "#planning",
      })),
    ];
    return combined.slice(0, 6);
  }, [data]);

  const distributionSlices = useMemo(() => {
    if (!data) return [];
    return [
      { id: "projects", label: "Projects", count: data.projects.length, color: "var(--accent)", href: "#projects" },
      { id: "plans", label: "Plans", count: data.plans.length, color: "var(--amber)", href: "#planning" },
      { id: "research", label: "Research", count: data.research.length, color: "var(--green)", href: "#research" },
      { id: "library", label: "Library", count: data.library.length, color: "var(--accent-strong)", href: "#library" },
    ];
  }, [data]);

  const selectedMember = members.find((m) => m.uid === selectedUid);

  return (
    <div className="la-bento-wrap">
      {/* Member Switcher Header (clearly identifies whose dashboard is being viewed) */}
      <div className="ws-panel la-collab-dash-banner">
        <div>
          <div style={{ fontSize: 11.5, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
            Shared Space Dashboard · {workspaceName}
          </div>
          <h2 style={{ margin: "2px 0 0", fontSize: 18, fontWeight: 700 }}>
            {selectedUid === currentUid
              ? "Your Shared Space Dashboard"
              : `${selectedMember?.displayName || "Member"}'s Shared Space Dashboard`}
          </h2>
        </div>

        <div className="la-collab-member-pills" role="group" aria-label="Switch member dashboard">
          {members.map((m) => {
            const isSel = m.uid === selectedUid;
            const restricted = m.uid !== currentUid && m.canViewDashboard === false;
            return (
              <button
                key={m.uid}
                type="button"
                className={`la-pill-tab ${isSel ? "is-active" : ""}`}
                onClick={() => setSelectedUid(m.uid)}
                title={restricted ? "Dashboard is private" : `View ${m.displayName}'s dashboard`}
              >
                <span>{m.uid === currentUid ? "My Dashboard" : m.displayName}</span>
                {restricted ? " 🔒" : ""}
              </button>
            );
          })}
        </div>
      </div>

      {error ? <ErrorBanner message={error} onRetry={() => loadMemberDash(selectedUid)} /> : null}

      {loading ? (
        <LoadingBlock rows={4} />
      ) : privateBlocked ? (
        <EmptyState
          icon={<IconShield size={24} />}
          title="This member's dashboard is private"
          description={`${selectedMember?.displayName || "This member"} has restricted who can view their Shared Space dashboard in Privacy Settings.`}
        />
      ) : data ? (
        <>
          {/* ROW 1: Workspace Momentum + Velocity (reusing /dashboard bento cards) */}
          <div className="la-bento-row-1">
            <section className="ws-panel la-bento-card la-momentum-card">
              <div className="la-momentum-main" style={{ gridColumn: "1 / -1" }}>
                <div className="la-card-head">
                  <div>
                    <h3 className="la-card-title">Collaborative Momentum</h3>
                    <p className="la-card-caption">
                      Shared Space activity &amp; project updates for {data.owner.displayName}
                    </p>
                  </div>
                  <div className="la-seg-group">
                    {([7, 14, 30] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        className={`la-seg-btn ${timeWindow === d ? "is-active" : ""}`}
                        onClick={() => setTimeWindow(d)}
                      >
                        {d}d
                      </button>
                    ))}
                  </div>
                </div>

                <div className="la-kpi-strip">
                  <div className="la-kpi-block">
                    <div className="la-kpi-row">
                      <span className="la-kpi-num">{data.projects.length}</span>
                      <span className="la-kpi-badge is-ok">{data.plans.length} plans</span>
                    </div>
                    <span className="la-kpi-label">Shared projects</span>
                  </div>
                  <div className="la-kpi-block">
                    <div className="la-kpi-row">
                      <span className="la-kpi-num">{data.research.length}</span>
                      <span className="la-kpi-badge">{data.library.length} library items</span>
                    </div>
                    <span className="la-kpi-label">Research briefs</span>
                  </div>
                  <div className="la-kpi-block">
                    <div className="la-kpi-row">
                      <span className="la-kpi-num">{data.activity.length}</span>
                    </div>
                    <span className="la-kpi-label">Visible contributions</span>
                  </div>
                </div>

                <MomentumWaveChart points={momentumPoints} />
              </div>
            </section>

            <section className="ws-panel la-bento-card">
              <div className="la-card-head">
                <div>
                  <h3 className="la-card-title">Project &amp; Plan Velocity</h3>
                  <p className="la-card-caption">Completion across Shared Space tracks</p>
                </div>
              </div>
              {velocityItems.length === 0 ? (
                <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "12px 0" }}>
                  No projects or roadmaps yet.
                </p>
              ) : (
                <VelocityBarChart items={velocityItems} />
              )}
            </section>
          </div>

          {/* ROW 2: Distribution + Recent Member Activity */}
          <div className="la-bento-row-2" style={{ marginTop: 14 }}>
            <section className="ws-panel la-bento-card">
              <div className="la-card-head">
                <div>
                  <h3 className="la-card-title">Workspace Distribution</h3>
                  <p className="la-card-caption">Shared items visible to you</p>
                </div>
              </div>
              <DistributionBubbleChart slices={distributionSlices} />
            </section>

            <section className="ws-panel la-bento-card">
              <div className="la-card-head">
                <div>
                  <h3 className="la-card-title">Recent Contributions</h3>
                  <p className="la-card-caption">Privacy-filtered Shared Space updates</p>
                </div>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => onNavigate("activity")}
                >
                  All Activity
                </button>
              </div>
              {data.activity.length === 0 ? (
                <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "12px 0" }}>
                  No visible activity recorded yet.
                </p>
              ) : (
                <div className="la-feed-list">
                  {data.activity.slice(0, 6).map((a) => (
                    <div key={a.id} className="la-feed-row">
                      <div className="la-feed-row-main">
                        <span className="la-feed-tag">{a.targetType}</span>
                        <span className="la-feed-row-title">
                          <strong>{a.actorName}</strong> {a.summary}
                        </span>
                      </div>
                      <span className="la-feed-row-time">{formatRelativeDate(a.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
