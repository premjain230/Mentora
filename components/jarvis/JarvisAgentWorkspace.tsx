"use client";

import React, { useCallback, useEffect, useState } from "react";
import { jarvisFetch } from "@/lib/jarvis/client";
import { MarkdownView } from "@/components/workspace/MarkdownView";

interface AgentPerformance {
  totalRuns: number;
  successRate: number | null;
  rejectionRate: number | null;
  avgRevisions: number | null;
  avgDurationMs: number | null;
}

interface AgentDef {
  id: string;
  name: string;
  role: string;
  kind: "permanent" | "temporary";
  description: string;
  responsibilities: string[];
  allowedTools: string[];
  modelTier: string;
  availability: string;
  performance: AgentPerformance | null;
}

interface TempTemplate {
  templateId: string;
  name: string;
  role: string;
  description: string;
}

interface AgentSubtask {
  id: string;
  agentId: string;
  agentName: string;
  agentKind: string;
  stage: number;
  objective: string;
  status: string;
  output?: { summary?: string; text?: string; provider?: string; model?: string; latencyMs?: number } | null;
  error?: string | null;
  revisions?: number;
}

interface AgentMessage {
  id: string;
  senderAgent: string;
  receiverAgent: string;
  messageType: string;
  content: string;
  timestamp: string;
  status: string;
}

interface AgentTask {
  id: string;
  goal: string;
  title: string;
  status: string;
  mode: "direct" | "multi_agent";
  complexity: string;
  rationale?: string;
  selectedAgents: string[];
  temporaryAgents?: Array<{ id: string; name: string; role: string }>;
  subtasks: AgentSubtask[];
  messages: AgentMessage[];
  findings?: Array<{ id: string; agentId: string; title: string; summary: string; content: string }>;
  debates?: Array<{ topic: string; agents: string[]; resolved: boolean; preferredAgent: string | null; reasoning: string; uncertaintyNote?: string }>;
  verification?: { approved: boolean; score: number; summary: string; issues?: Array<{ targetAgent?: string; problem?: string }> } | null;
  unresolvedUncertainty?: string[];
  finalResponse: string;
  progressPct: number;
  durationMs: number;
  budget?: { usedTokens: number; maxTokens: number; usedCostUsd: number; maxCostUsd: number };
  createdAt: string;
  completedAt?: string | null;
}

type WorkspaceTab = "agents" | "live" | "conversations" | "history";

const STATUS_BADGE_COLORS: Record<string, string> = {
  COMPLETED: "#10b981",
  RUNNING: "#3b82f6",
  PENDING: "#94a3b8",
  WAITING: "#f59e0b",
  NEEDS_REVIEW: "#f59e0b",
  FAILED: "#ef4444",
  CANCELLED: "#64748b",
};

export function JarvisAgentWorkspace({ onClose }: { onClose?: () => void }) {
  const [tab, setTab] = useState<WorkspaceTab>("agents");
  const [agents, setAgents] = useState<AgentDef[]>([]);
  const [templates, setTemplates] = useState<TempTemplate[]>([]);
  const [tasks, setTasks] = useState<AgentTask[]>([]);
  const [selectedTask, setSelectedTask] = useState<AgentTask | null>(null);
  const [goalInput, setGoalInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setError("");
    try {
      const [catalogRes, tasksRes] = await Promise.all([
        jarvisFetch<{ permanent: AgentDef[]; temporaryTemplates: TempTemplate[] }>("/api/jarvis/agents"),
        jarvisFetch<{ tasks: AgentTask[] }>("/api/jarvis/agents/tasks?limit=30"),
      ]);
      setAgents(catalogRes.permanent || []);
      setTemplates(catalogRes.temporaryTemplates || []);
      setTasks(tasksRes.tasks || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load Agent Workspace.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRunTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = goalInput.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await jarvisFetch<{ task: AgentTask }>("/api/jarvis/agents/tasks", {
        method: "POST",
        body: { goal: clean, allowTemporary: true },
      });
      setGoalInput("");
      await loadAll();
      if (res.task) {
        setSelectedTask(res.task);
        setTab("live");
      }
    } catch (err: any) {
      setError(err?.message || "Multi-agent task failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelTask = async (taskId: string) => {
    try {
      const res = await jarvisFetch<{ task: AgentTask }>(`/api/jarvis/agents/tasks/${encodeURIComponent(taskId)}`, {
        method: "POST",
        body: { action: "cancel" },
      });
      if (res.task) setSelectedTask(res.task);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Could not cancel task.");
    }
  };

  const handleFeedback = async (taskId: string, rating: "helpful" | "not_helpful") => {
    setError("");
    try {
      await jarvisFetch(`/api/jarvis/agents/tasks/${encodeURIComponent(taskId)}`, {
        method: "POST",
        body: { action: "feedback", rating },
      });
      await loadAll();
    } catch (err: any) {
      setError(err?.message || "Could not submit feedback.");
    }
  };

  const liveTasks = tasks.filter((t) => ["PENDING", "ASSIGNED", "RUNNING", "WAITING"].includes(t.status));
  const historyTasks = tasks.filter((t) => !["PENDING", "ASSIGNED", "RUNNING", "WAITING"].includes(t.status));
  const allMessages = tasks.flatMap((t) =>
    (t.messages || []).map((m) => ({ ...m, taskTitle: t.title || t.goal.slice(0, 48), taskId: t.id }))
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        width: "100%",
        padding: "16px",
        gap: "14px",
        overflowY: "auto",
        color: "var(--la-text, #f1f5f9)",
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 600 }}>JARVIS Multi-Agent Workspace</h2>
          <p style={{ margin: "2px 0 0", fontSize: "0.82rem", opacity: 0.72 }}>
            One AI. An entire team of coordinated specialists.
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            onClick={() => void loadAll()}
            style={{
              padding: "6px 12px",
              borderRadius: "8px",
              border: "1px solid rgba(148,163,184,0.28)",
              background: "transparent",
              color: "inherit",
              cursor: "pointer",
              fontSize: "0.8rem",
            }}
          >
            Refresh
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "6px 12px",
                borderRadius: "8px",
                border: "1px solid rgba(148,163,184,0.28)",
                background: "transparent",
                color: "inherit",
                cursor: "pointer",
                fontSize: "0.8rem",
              }}
            >
              Back to Chat
            </button>
          )}
        </div>
      </div>

      {/* Dispatch complex goal */}
      <form onSubmit={handleRunTask} style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        <input
          type="text"
          value={goalInput}
          onChange={(e) => setGoalInput(e.target.value)}
          placeholder="Give JARVIS a complex goal (e.g., Research international opportunities for Learning Allied)..."
          disabled={submitting}
          style={{
            flex: "1 1 280px",
            padding: "10px 12px",
            borderRadius: "10px",
            border: "1px solid rgba(148,163,184,0.3)",
            background: "rgba(15,23,42,0.45)",
            color: "inherit",
            fontSize: "0.88rem",
          }}
        />
        <button
          type="submit"
          disabled={submitting || !goalInput.trim()}
          style={{
            padding: "10px 16px",
            borderRadius: "10px",
            border: "none",
            background: "#2563eb",
            color: "#fff",
            fontWeight: 500,
            fontSize: "0.86rem",
            cursor: submitting ? "wait" : "pointer",
            opacity: submitting || !goalInput.trim() ? 0.6 : 1,
          }}
        >
          {submitting ? "Coordinating Team..." : "Assign to Team"}
        </button>
      </form>

      {error && (
        <div
          style={{
            padding: "8px 12px",
            borderRadius: "8px",
            background: "rgba(239,68,68,0.14)",
            border: "1px solid rgba(239,68,68,0.35)",
            fontSize: "0.82rem",
          }}
        >
          {error}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: "flex", gap: "8px", borderBottom: "1px solid rgba(148,163,184,0.2)", paddingBottom: "8px", flexWrap: "wrap" }}>
        {(
          [
            ["agents", `My Agents (${agents.length})`],
            ["live", `Live Tasks (${liveTasks.length})`],
            ["conversations", `Conversations (${allMessages.length})`],
            ["history", `History (${historyTasks.length})`],
          ] as Array<[WorkspaceTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setSelectedTask(null);
            }}
            style={{
              padding: "6px 12px",
              borderRadius: "8px",
              border: "none",
              background: tab === key ? "rgba(37,99,235,0.2)" : "transparent",
              color: tab === key ? "#60a5fa" : "inherit",
              fontWeight: tab === key ? 600 : 400,
              fontSize: "0.82rem",
              cursor: "pointer",
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Task Detail View */}
      {selectedTask ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
            <button
              type="button"
              onClick={() => setSelectedTask(null)}
              style={{ background: "transparent", border: "none", color: "#60a5fa", cursor: "pointer", fontSize: "0.82rem", padding: 0 }}
            >
              ← Back to list
            </button>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <span
                style={{
                  fontSize: "0.75rem",
                  padding: "3px 8px",
                  borderRadius: "999px",
                  background: STATUS_BADGE_COLORS[selectedTask.status] || "#64748b",
                  color: "#fff",
                  fontWeight: 600,
                }}
              >
                {selectedTask.status}
              </span>
              {["RUNNING", "PENDING", "WAITING"].includes(selectedTask.status) && (
                <button
                  type="button"
                  onClick={() => void handleCancelTask(selectedTask.id)}
                  style={{ fontSize: "0.76rem", padding: "4px 10px", borderRadius: "6px", border: "1px solid #ef4444", color: "#ef4444", background: "transparent", cursor: "pointer" }}
                >
                  Cancel Task
                </button>
              )}
            </div>
          </div>

          <div style={{ padding: "12px", borderRadius: "10px", border: "1px solid rgba(148,163,184,0.22)", background: "rgba(15,23,42,0.35)" }}>
            <div style={{ fontSize: "0.75rem", opacity: 0.7 }}>Original Request</div>
            <div style={{ fontSize: "0.95rem", fontWeight: 500, marginTop: "4px" }}>{selectedTask.goal}</div>
            <div style={{ fontSize: "0.78rem", opacity: 0.72, marginTop: "6px" }}>
              Mode: {selectedTask.mode} · Complexity: {selectedTask.complexity} · Progress: {selectedTask.progressPct}% · Duration:{" "}
              {selectedTask.durationMs}ms
              {selectedTask.budget ? ` · Tokens: ${selectedTask.budget.usedTokens}/${selectedTask.budget.maxTokens}` : ""}
            </div>
          </div>

          {/* Subtasks */}
          {selectedTask.subtasks?.length > 0 && (
            <div style={{ display: "grid", gap: "8px" }}>
              <div style={{ fontSize: "0.84rem", fontWeight: 600 }}>Assigned Subtasks</div>
              {selectedTask.subtasks.map((s) => (
                <div
                  key={s.id}
                  style={{
                    padding: "10px",
                    borderRadius: "8px",
                    border: "1px solid rgba(148,163,184,0.2)",
                    background: "rgba(15,23,42,0.28)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", fontWeight: 500 }}>
                    <span>
                      Stage {s.stage} · {s.agentName}
                    </span>
                    <span style={{ color: STATUS_BADGE_COLORS[s.status] || "#94a3b8" }}>{s.status}</span>
                  </div>
                  <div style={{ fontSize: "0.78rem", opacity: 0.78, marginTop: "4px" }}>{s.objective}</div>
                  {s.output?.summary && (
                    <div style={{ fontSize: "0.78rem", marginTop: "6px", opacity: 0.9 }}>{s.output.summary}</div>
                  )}
                  {s.error && (
                    <div style={{ fontSize: "0.76rem", marginTop: "4px", color: "#f87171" }}>{s.error}</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Verification */}
          {selectedTask.verification && (
            <div style={{ padding: "10px 12px", borderRadius: "8px", border: "1px solid rgba(148,163,184,0.22)" }}>
              <div style={{ fontSize: "0.82rem", fontWeight: 600 }}>
                Critic Verification: {selectedTask.verification.approved ? "APPROVED" : "NEEDS REVIEW"} (score{" "}
                {selectedTask.verification.score})
              </div>
              <div style={{ fontSize: "0.8rem", opacity: 0.85, marginTop: "4px" }}>{selectedTask.verification.summary}</div>
            </div>
          )}

          {/* Final Deliverable */}
          {selectedTask.finalResponse && (
            <div style={{ padding: "12px", borderRadius: "10px", border: "1px solid rgba(16,185,129,0.3)", background: "rgba(16,185,129,0.06)" }}>
              <div style={{ fontSize: "0.82rem", fontWeight: 600, marginBottom: "6px" }}>Final JARVIS Response</div>
              <MarkdownView content={selectedTask.finalResponse} />
              <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
                <button
                  type="button"
                  onClick={() => void handleFeedback(selectedTask.id, "helpful")}
                  style={{ fontSize: "0.76rem", padding: "4px 10px", borderRadius: "6px", border: "1px solid rgba(148,163,184,0.3)", background: "transparent", color: "inherit", cursor: "pointer" }}
                >
                  Helpful
                </button>
                <button
                  type="button"
                  onClick={() => void handleFeedback(selectedTask.id, "not_helpful")}
                  style={{ fontSize: "0.76rem", padding: "4px 10px", borderRadius: "6px", border: "1px solid rgba(148,163,184,0.3)", background: "transparent", color: "inherit", cursor: "pointer" }}
                >
                  Needs Improvement
                </button>
              </div>
            </div>
          )}
        </div>
      ) : loading ? (
        <div style={{ fontSize: "0.85rem", opacity: 0.7 }}>Loading agent workspace...</div>
      ) : tab === "agents" ? (
        <div style={{ display: "grid", gap: "12px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "10px" }}>
            {agents.map((a) => (
              <div
                key={a.id}
                style={{
                  padding: "12px",
                  borderRadius: "10px",
                  border: "1px solid rgba(148,163,184,0.22)",
                  background: "rgba(15,23,42,0.32)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: "0.88rem" }}>{a.name}</strong>
                  <span style={{ fontSize: "0.7rem", color: "#10b981" }}>{a.availability}</span>
                </div>
                <div style={{ fontSize: "0.76rem", opacity: 0.7, marginTop: "2px" }}>{a.role}</div>
                <p style={{ fontSize: "0.78rem", opacity: 0.85, margin: "8px 0" }}>{a.description}</p>
                {a.performance ? (
                  <div style={{ fontSize: "0.72rem", opacity: 0.72 }}>
                    Runs: {a.performance.totalRuns} · Success:{" "}
                    {a.performance.successRate !== null ? `${Math.round(a.performance.successRate * 100)}%` : "—"}
                  </div>
                ) : (
                  <div style={{ fontSize: "0.72rem", opacity: 0.55 }}>No completed runs yet</div>
                )}
              </div>
            ))}
          </div>
          {templates.length > 0 && (
            <div>
              <div style={{ fontSize: "0.82rem", fontWeight: 600, marginBottom: "6px" }}>Temporary Specialist Templates</div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {templates.map((tpl) => (
                  <span
                    key={tpl.templateId}
                    title={tpl.description}
                    style={{
                      fontSize: "0.74rem",
                      padding: "4px 10px",
                      borderRadius: "999px",
                      border: "1px solid rgba(148,163,184,0.26)",
                      opacity: 0.85,
                    }}
                  >
                    {tpl.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : tab === "live" ? (
        liveTasks.length === 0 ? (
          <div style={{ fontSize: "0.84rem", opacity: 0.7 }}>No active tasks right now. Assign a goal above to run your AI team.</div>
        ) : (
          <div style={{ display: "grid", gap: "8px" }}>
            {liveTasks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTask(t)}
                style={{
                  textAlign: "left",
                  padding: "12px",
                  borderRadius: "10px",
                  border: "1px solid rgba(148,163,184,0.22)",
                  background: "rgba(15,23,42,0.32)",
                  color: "inherit",
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <strong style={{ fontSize: "0.86rem" }}>{t.title}</strong>
                  <span style={{ fontSize: "0.74rem", color: STATUS_BADGE_COLORS[t.status] || "#94a3b8" }}>
                    {t.status} · {t.progressPct}%
                  </span>
                </div>
                <div style={{ fontSize: "0.76rem", opacity: 0.72, marginTop: "4px" }}>
                  Agents: {(t.selectedAgents || []).join(", ") || "Direct JARVIS"}
                </div>
              </button>
            ))}
          </div>
        )
      ) : tab === "conversations" ? (
        allMessages.length === 0 ? (
          <div style={{ fontSize: "0.84rem", opacity: 0.7 }}>No agent-to-agent messages recorded yet.</div>
        ) : (
          <div style={{ display: "grid", gap: "8px" }}>
            {allMessages.slice(0, 60).map((m) => (
              <div
                key={m.id}
                style={{
                  padding: "10px",
                  borderRadius: "8px",
                  border: "1px solid rgba(148,163,184,0.2)",
                  background: "rgba(15,23,42,0.28)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", opacity: 0.75 }}>
                  <span>
                    <strong>{m.senderAgent}</strong> → <strong>{m.receiverAgent}</strong>
                  </span>
                  <span>{m.messageType}</span>
                </div>
                <div style={{ fontSize: "0.8rem", marginTop: "4px" }}>{m.content}</div>
              </div>
            ))}
          </div>
        )
      ) : historyTasks.length === 0 ? (
        <div style={{ fontSize: "0.84rem", opacity: 0.7 }}>No completed tasks yet.</div>
      ) : (
        <div style={{ display: "grid", gap: "8px" }}>
          {historyTasks.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedTask(t)}
              style={{
                textAlign: "left",
                padding: "12px",
                borderRadius: "10px",
                border: "1px solid rgba(148,163,184,0.22)",
                background: "rgba(15,23,42,0.32)",
                color: "inherit",
                cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                <strong style={{ fontSize: "0.86rem" }}>{t.title}</strong>
                <span style={{ fontSize: "0.74rem", color: STATUS_BADGE_COLORS[t.status] || "#94a3b8" }}>{t.status}</span>
              </div>
              <div style={{ fontSize: "0.75rem", opacity: 0.72, marginTop: "4px" }}>
                {t.selectedAgents?.length ? `Team: ${t.selectedAgents.join(", ")}` : "Direct JARVIS"} · {t.durationMs}ms
                {t.verification ? ` · Critic: ${t.verification.approved ? "Approved" : "Needs review"}` : ""}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
