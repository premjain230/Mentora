"use client";

import React, { useCallback, useEffect, useState } from "react";
import { jarvisFetch } from "@/lib/jarvis/client";

type TurboStatus = "inactive" | "active" | "paused" | "stopped";

interface TurboConfig {
  status: TurboStatus;
  timeZone: string;
  allowedScopes: string[];
  allowedTools: string[];
  maxDailyTasks: number;
  lastRunDateKey: string | null;
  lastRunAt: string | null;
}

interface TurboGoal {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  nextPriority?: string | null;
  blockers?: string[];
  rejectedProposals?: string[];
}

interface TurboTask {
  id: string;
  goalId?: string | null;
  title: string;
  description: string;
  kind: string;
  status: string;
  progress: number;
  deliverable?: string | null;
  error?: string | null;
  dateKey?: string | null;
}

interface TurboApproval {
  id: string;
  taskId?: string | null;
  actionType: string;
  title: string;
  summary: string;
  status: string;
}

interface TurboRun {
  id: string;
  trigger: string;
  dateKey?: string | null;
  status: string;
  summary: string;
  deliverablesCount: number;
  approvalsRequested: number;
  startedAt?: string | null;
}

const SCOPE_OPTIONS = [
  { id: "plans", label: "Plans & milestones" },
  { id: "research", label: "Web research" },
  { id: "documents", label: "Draft documents" },
  { id: "analysis", label: "Project analysis" },
  { id: "code_prep", label: "Code prep (drafts)" },
  { id: "website_prep", label: "Website improvement drafts" },
  { id: "resources", label: "Organize approved resources" },
];

const STATUS_BADGE: Record<string, { bg: string; color: string; label: string }> = {
  active: { bg: "rgba(16,185,129,0.16)", color: "#34d399", label: "Active" },
  paused: { bg: "rgba(245,158,11,0.16)", color: "#fbbf24", label: "Paused" },
  stopped: { bg: "rgba(244,63,94,0.14)", color: "#fb7185", label: "Stopped" },
  inactive: { bg: "rgba(148,163,184,0.14)", color: "var(--text-secondary)", label: "Off" },
};

export function JarvisTurboPanel({
  open,
  onClose,
  onStatusChange,
}: {
  open: boolean;
  onClose: () => void;
  onStatusChange?: (status: TurboStatus) => void;
}) {
  const [tab, setTab] = useState<"overview" | "goals" | "approvals" | "permissions" | "history">("overview");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [config, setConfig] = useState<TurboConfig>({
    status: "inactive",
    timeZone: "UTC",
    allowedScopes: ["plans", "research", "documents", "analysis"],
    allowedTools: [],
    maxDailyTasks: 3,
    lastRunDateKey: null,
    lastRunAt: null,
  });
  const [goals, setGoals] = useState<TurboGoal[]>([]);
  const [tasks, setTasks] = useState<TurboTask[]>([]);
  const [approvals, setApprovals] = useState<TurboApproval[]>([]);
  const [runs, setRuns] = useState<TurboRun[]>([]);
  const [newGoalTitle, setNewGoalTitle] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await jarvisFetch<{
        config: TurboConfig;
        goals: TurboGoal[];
        tasks: TurboTask[];
        approvals: TurboApproval[];
        runs: TurboRun[];
      }>("/api/jarvis/turbo");
      if (res.config) {
        setConfig(res.config);
        onStatusChange?.(res.config.status);
      }
      setGoals(res.goals || []);
      setTasks(res.tasks || []);
      setApprovals(res.approvals || []);
      setRuns(res.runs || []);
    } catch (err: any) {
      setError(err?.message || "Could not load Turbo Mode state.");
    } finally {
      setLoading(false);
    }
  }, [onStatusChange]);

  useEffect(() => {
    if (open) void loadOverview();
  }, [open, loadOverview]);

  if (!open) return null;

  const tz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
      : "UTC";

  const runAction = async (body: Record<string, unknown>, okMessage?: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await jarvisFetch<any>("/api/jarvis/turbo", {
        method: "POST",
        body,
      });
      if (res?.message && res.skipped) {
        setNotice(res.message);
      } else if (okMessage) {
        setNotice(okMessage);
      } else if (res?.summary) {
        setNotice(res.summary);
      }
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const toggleScope = async (scopeId: string) => {
    const exists = config.allowedScopes.includes(scopeId);
    const nextScopes = exists
      ? config.allowedScopes.filter((s) => s !== scopeId)
      : [...config.allowedScopes, scopeId];
    if (nextScopes.length === 0) return;
    await runAction(
      { action: "update_permissions", allowedScopes: nextScopes, timeZone: tz },
      "Permissions updated."
    );
  };

  const pendingApprovals = approvals.filter((a) => a.status === "pending");
  const badge = STATUS_BADGE[config.status] || STATUS_BADGE.inactive;

  return (
    <div
      role="dialog"
      aria-label="Jarvis Turbo Mode"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 65,
        display: "flex",
        justifyContent: "flex-end",
        background: "rgba(0,0,0,0.48)",
      }}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(460px, 100vw)",
          height: "100%",
          background: "var(--bg-primary, #000)",
          color: "var(--text-primary)",
          borderLeft: "1px solid var(--border)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Header */}
        <div style={{ padding: "18px 20px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>⚡ Jarvis Turbo Mode</h2>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: "2px 8px",
                  borderRadius: 999,
                  background: badge.bg,
                  color: badge.color,
                }}
              >
                {badge.label}
              </span>
            </div>
            <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.45 }}>
              Give Jarvis ongoing goals. It plans daily, prepares real deliverables, and asks before any sensitive action.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Turbo panel"
            style={{ background: "none", border: "none", color: "inherit", fontSize: 20, cursor: "pointer", padding: "0 4px" }}
          >
            ×
          </button>
        </div>

        {/* Autonomy Controls */}
        <div style={{ padding: "12px 20px", borderBottom: "1px solid var(--border)", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {config.status === "inactive" || config.status === "stopped" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction({ action: "enable", timeZone: tz }, "Turbo Mode enabled.")}
              style={{
                padding: "7px 14px",
                borderRadius: 8,
                border: "none",
                background: "var(--text-primary)",
                color: "var(--bg-primary, #000)",
                fontSize: 12.5,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Enable Turbo
            </button>
          ) : null}
          {config.status === "active" ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction({ action: "run_cycle", timeZone: tz })}
                style={{
                  padding: "7px 12px",
                  borderRadius: 8,
                  border: "none",
                  background: "var(--text-primary)",
                  color: "var(--bg-primary, #000)",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Run Cycle Now
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction({ action: "pause" }, "Turbo Mode paused.")}
                style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "transparent", color: "inherit", fontSize: 12.5, cursor: "pointer" }}
              >
                Pause
              </button>
            </>
          ) : null}
          {config.status === "paused" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction({ action: "resume" }, "Turbo Mode resumed.")}
              style={{
                padding: "7px 12px",
                borderRadius: 8,
                border: "none",
                background: "var(--text-primary)",
                color: "var(--bg-primary, #000)",
                fontSize: 12.5,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Resume
            </button>
          ) : null}
          {config.status === "active" || config.status === "paused" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction({ action: "stop" }, "Turbo Mode stopped and queued work cancelled.")}
              style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid rgba(244,63,94,0.4)", background: "transparent", color: "#fb7185", fontSize: 12.5, cursor: "pointer" }}
            >
              Stop
            </button>
          ) : null}
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 4, padding: "8px 20px", borderBottom: "1px solid var(--border)", overflowX: "auto" }}>
          {[
            { id: "overview", label: "Activity" },
            { id: "goals", label: `Goals (${goals.length})` },
            { id: "approvals", label: `Approvals${pendingApprovals.length ? ` (${pendingApprovals.length})` : ""}` },
            { id: "permissions", label: "Permissions" },
            { id: "history", label: "Runs" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              style={{
                padding: "5px 10px",
                borderRadius: 7,
                border: "none",
                background: tab === t.id ? "var(--bg-elevated, rgba(255,255,255,0.1))" : "transparent",
                color: tab === t.id ? "var(--text-primary)" : "var(--text-secondary)",
                fontSize: 12,
                fontWeight: tab === t.id ? 600 : 500,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
          {error ? (
            <div style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid rgba(244,63,94,0.4)", color: "#fb7185", fontSize: 12.5 }}>
              {error}
            </div>
          ) : null}
          {notice ? (
            <div style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid var(--border)", color: "var(--text-secondary)", fontSize: 12.5 }}>
              {notice}
            </div>
          ) : null}
          {loading ? <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>Loading…</div> : null}

          {!loading && tab === "overview" ? (
            tasks.length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                No autonomous activity yet. Add an ongoing goal, enable Turbo Mode, and click <strong>Run Cycle Now</strong> (or wait for your daily scheduled cycle).
              </div>
            ) : (
              tasks.map((task) => (
                <div key={task.id} style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{task.title}</span>
                    <span style={{ fontSize: 11, color: "var(--text-secondary)", textTransform: "capitalize" }}>{task.status.replace(/_/g, " ")}</span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.45 }}>{task.description}</div>
                  {task.deliverable ? (
                    <div style={{ fontSize: 12, padding: "8px 10px", borderRadius: 7, background: "var(--bg-elevated, rgba(255,255,255,0.04))", lineHeight: 1.45, whiteSpace: "pre-wrap" }}>
                      {task.deliverable}
                    </div>
                  ) : null}
                  <div style={{ height: 3, borderRadius: 999, background: "rgba(127,127,127,0.18)", overflow: "hidden" }}>
                    <div style={{ width: `${Math.min(100, Math.max(0, task.progress))}%`, height: "100%", background: task.status === "completed" ? "#10b981" : "#f59e0b" }} />
                  </div>
                </div>
              ))
            )
          ) : null}

          {!loading && tab === "goals" ? (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const title = newGoalTitle.trim();
                  if (!title) return;
                  setNewGoalTitle("");
                  void runAction({ action: "create_goal", title }, "Goal saved.");
                }}
                style={{ display: "flex", gap: 8 }}
              >
                <input
                  type="text"
                  value={newGoalTitle}
                  onChange={(e) => setNewGoalTitle(e.target.value)}
                  placeholder="e.g., Improve my website conversion rate"
                  className="ws-input"
                  style={{ flex: 1, padding: "8px 10px", fontSize: 12.5 }}
                />
                <button
                  type="submit"
                  disabled={busy || !newGoalTitle.trim()}
                  style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--text-primary)", color: "var(--bg-primary, #000)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                >
                  Add
                </button>
              </form>
              {goals.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>No goals saved yet.</div>
              ) : (
                goals.map((g) => (
                  <div key={g.id} style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{g.title}</span>
                      <span style={{ fontSize: 11, color: "var(--text-secondary)", textTransform: "capitalize" }}>{g.status}</span>
                    </div>
                    {g.nextPriority ? (
                      <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>Next: {g.nextPriority}</div>
                    ) : null}
                  </div>
                ))
              )}
            </>
          ) : null}

          {!loading && tab === "approvals" ? (
            approvals.length === 0 ? (
              <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>No actions awaiting approval.</div>
            ) : (
              approvals.map((a) => (
                <div key={a.id} style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{a.title}</span>
                    <span style={{ fontSize: 11, color: a.status === "pending" ? "#fbbf24" : "var(--text-secondary)", textTransform: "capitalize" }}>{a.status}</span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.45 }}>{a.summary}</div>
                  {a.status === "pending" ? (
                    <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction({ action: "decide_approval", approvalId: a.id, decision: "approve" }, "Approved (one-shot only).")}
                        style={{ padding: "6px 12px", borderRadius: 7, border: "none", background: "#10b981", color: "#000", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                      >
                        Approve once
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction({ action: "decide_approval", approvalId: a.id, decision: "reject" }, "Rejected — remembered so it won't repeat.")}
                        style={{ padding: "6px 12px", borderRadius: 7, border: "1px solid var(--border)", background: "transparent", color: "inherit", fontSize: 12, cursor: "pointer" }}
                      >
                        Reject
                      </button>
                    </div>
                  ) : null}
                </div>
              ))
            )
          ) : null}

          {!loading && tab === "permissions" ? (
            <>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.45 }}>
                Choose what Turbo may prepare autonomously. Sending emails, publishing, deploying, spending money, deleting data, or changing security rules <strong>always</strong> require explicit one-shot approval.
              </div>
              {SCOPE_OPTIONS.map((opt) => {
                const checked = config.allowedScopes.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "10px 12px",
                      borderRadius: 9,
                      border: "1px solid var(--border)",
                      fontSize: 13,
                      cursor: "pointer",
                    }}
                  >
                    <span>{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={busy}
                      onChange={() => void toggleScope(opt.id)}
                    />
                  </label>
                );
              })}
              <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 4 }}>
                Timezone: <code>{config.timeZone}</code> · Last run: {config.lastRunDateKey || "Never"}
              </div>
            </>
          ) : null}

          {!loading && tab === "history" ? (
            runs.length === 0 ? (
              <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>No daily planning runs yet.</div>
            ) : (
              runs.map((r) => (
                <div key={r.id} style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                    <strong>{r.dateKey || "Run"} · {r.trigger}</strong>
                    <span style={{ color: "var(--text-secondary)", textTransform: "capitalize" }}>{r.status}</span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.45 }}>{r.summary}</div>
                  <div style={{ fontSize: 11, opacity: 0.65 }}>
                    {r.deliverablesCount} deliverable(s) · {r.approvalsRequested} approval(s)
                  </div>
                </div>
              ))
            )
          ) : null}
        </div>
      </aside>
    </div>
  );
}
