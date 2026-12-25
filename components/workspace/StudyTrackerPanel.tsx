"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { workspaceRequest } from "@/lib/workspace/client";

type StudyArea = "course" | "practice" | "plan" | "notebook" | "focus" | "chat";

interface StudySession {
  id: string;
  area: StudyArea;
  label: string;
  status: "active" | "completed";
  startedAtMs: number;
  durationSeconds: number;
}

interface TrackingSummary {
  totalSeconds: number;
  totalHours: number;
  byAreaSeconds: Record<StudyArea, number>;
  activeSession: StudySession | null;
  recentSessions: StudySession[];
  plans: {
    activePlans: Array<{
      id: string;
      name: string;
      status: string;
      progressPct: number;
      taskCount: number;
      completedTaskCount: number;
      targetDate: string | null;
      isOverdue: boolean;
    }>;
    completedTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    upcomingMilestones: Array<{
      planId: string;
      title: string;
      dueDate: string;
      isOverdue: boolean;
    }>;
  };
}

const AREA_LABELS: Record<StudyArea, string> = {
  course: "Courses",
  practice: "Practice",
  plan: "Plans",
  notebook: "Notebook",
  focus: "Focus",
  chat: "AI Chat",
};

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

export function StudyTrackerPanel() {
  const [summary, setSummary] = useState<TrackingSummary | null>(null);
  const [selectedArea, setSelectedArea] = useState<StudyArea>("course");
  const [busy, setBusy] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState("");

  const loadSummary = useCallback(async () => {
    try {
      const data = await workspaceRequest<TrackingSummary>("study-tracking");
      setSummary(data);
    } catch (err: any) {
      setError(err?.message || "Could not load study tracking.");
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    const active = summary?.activeSession;
    if (!active) {
      setElapsedSec(0);
      return;
    }
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - active.startedAtMs) / 1000)));
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [summary?.activeSession]);

  const handleStart = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await workspaceRequest("study-tracking", {
        method: "POST",
        body: {
          action: "start",
          area: selectedArea,
          label: `${AREA_LABELS[selectedArea]} session`,
        },
      });
      await loadSummary();
    } catch (err: any) {
      setError(err?.message || "Could not start session.");
    } finally {
      setBusy(false);
    }
  };

  const handleStop = async () => {
    if (busy || !summary?.activeSession) return;
    setBusy(true);
    setError("");
    try {
      await workspaceRequest("study-tracking", {
        method: "POST",
        body: {
          action: "stop",
          sessionId: summary.activeSession.id,
        },
      });
      await loadSummary();
    } catch (err: any) {
      setError(err?.message || "Could not stop session.");
    } finally {
      setBusy(false);
    }
  };

  const areas = Object.keys(AREA_LABELS) as StudyArea[];
  const maxAreaSec = Math.max(
    1,
    ...areas.map((a) => summary?.byAreaSeconds?.[a] || 0)
  );

  return (
    <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", marginBottom: 18 }}>
      {/* Live Study Session Timer & Breakdown */}
      <section className="ws-panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Study Time Tracker</h2>
            <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
              Real recorded sessions only · {summary ? `${summary.totalHours}h total` : "Loading…"}
            </p>
          </div>
          {summary?.activeSession ? (
            <span style={{ fontSize: 13, fontWeight: 700, fontFamily: "var(--font-mono)", color: "var(--green, #10b981)" }}>
              ● {formatDuration(elapsedSec)}
            </span>
          ) : null}
        </div>

        {error ? <div style={{ fontSize: 12, color: "var(--rose, #ef4444)" }}>{error}</div> : null}

        {summary?.activeSession ? (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 10, border: "1px solid var(--border-strong)", background: "var(--bg-elevated)" }}>
            <div style={{ fontSize: 12.5 }}>
              Tracking <strong>{AREA_LABELS[summary.activeSession.area] || summary.activeSession.area}</strong>
            </div>
            <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" onClick={() => void handleStop()} disabled={busy}>
              {busy ? "Stopping…" : "Stop Session"}
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <select
              className="ws-select"
              value={selectedArea}
              onChange={(e) => setSelectedArea(e.target.value as StudyArea)}
              aria-label="Study area"
              style={{ flex: "1 1 130px", padding: "6px 10px", fontSize: 12.5 }}
            >
              {areas.map((a) => (
                <option key={a} value={a}>{AREA_LABELS[a]}</option>
              ))}
            </select>
            <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" onClick={() => void handleStart()} disabled={busy}>
              {busy ? "Starting…" : "Start Session"}
            </button>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {areas.map((area) => {
            const sec = summary?.byAreaSeconds?.[area] || 0;
            const pct = sec > 0 ? Math.max(4, Math.round((sec / maxAreaSec) * 100)) : 0;
            return (
              <div key={area} style={{ display: "grid", gridTemplateColumns: "68px 1fr 56px", gap: 8, alignItems: "center", fontSize: 11.5 }}>
                <span style={{ color: "var(--text-secondary)" }}>{AREA_LABELS[area]}</span>
                <div style={{ height: 6, borderRadius: 999, background: "var(--chart-track)", overflow: "hidden" }}>
                  <div style={{ width: `${pct}%`, height: "100%", background: "var(--text-primary)", borderRadius: 999 }} />
                </div>
                <span style={{ textAlign: "right", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                  {formatDuration(sec)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Plan Sync Summary */}
      <section className="ws-panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Plan Sync</h2>
            <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
              Synced directly with /plan
            </p>
          </div>
          <Link href="/plan" className="ws-btn ws-btn-sm">Open Plans →</Link>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          <div style={{ padding: 10, borderRadius: 10, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{summary?.plans?.completedTasks ?? 0}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Completed</div>
          </div>
          <div style={{ padding: 10, borderRadius: 10, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{summary?.plans?.pendingTasks ?? 0}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Pending</div>
          </div>
          <div style={{ padding: 10, borderRadius: 10, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: (summary?.plans?.overdueTasks || 0) > 0 ? "var(--rose, #ef4444)" : undefined }}>
              {summary?.plans?.overdueTasks ?? 0}
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Overdue</div>
          </div>
        </div>

        {summary && summary.plans.activePlans.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {summary.plans.activePlans.slice(0, 3).map((p) => (
              <Link
                key={p.id}
                href={`/plan/${p.id}`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 10px",
                  borderRadius: 9,
                  border: "1px solid var(--border)",
                  background: "var(--bg-card)",
                  color: "inherit",
                  textDecoration: "none",
                  fontSize: 12.5,
                  gap: 8,
                }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
                <span style={{ fontSize: 11.5, color: p.isOverdue ? "var(--rose, #ef4444)" : "var(--text-muted)", flexShrink: 0 }}>
                  {p.completedTaskCount}/{p.taskCount} · {p.progressPct}%
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
            No active plans yet. Convert a Notebook or create one in /plan.
          </div>
        )}
      </section>

      {/* Mastery & Practice Hub */}
      <section className="ws-panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Mastery &amp; Practice</h2>
          <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
            Build understanding visually and test it live
          </p>
        </div>

        <Link
          href="/mental-model"
          style={{
            display: "block",
            padding: 12,
            borderRadius: 12,
            border: "1px solid var(--border)",
            background: "var(--bg-elevated)",
            color: "inherit",
            textDecoration: "none",
          }}
        >
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>Mental Model Builder →</div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 3 }}>
            Organize concepts, map relationships, and visualize how ideas connect.
          </div>
        </Link>

        <Link
          href="/crucible"
          style={{
            display: "block",
            padding: 12,
            borderRadius: 12,
            border: "1px solid var(--border)",
            background: "var(--bg-elevated)",
            color: "inherit",
            textDecoration: "none",
          }}
        >
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>Live Practice (Crucible) →</div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 3 }}>
            Rehearse coding interviews, problem solving, and real-world scenarios.
          </div>
        </Link>

        <div style={{ display: "flex", gap: 8, marginTop: "auto", flexWrap: "wrap" }}>
          <Link href="/notebook" className="ws-btn ws-btn-sm">Notebook</Link>
          <Link href="/course" className="ws-btn ws-btn-primary ws-btn-sm">Courses →</Link>
        </div>
      </section>
    </div>
  );
}
