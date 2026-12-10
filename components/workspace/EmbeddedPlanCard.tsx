"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { workspaceRequest } from "@/lib/workspace/client";
import {
  getPlanTypeDefinition,
  type PlanMilestone,
  type PlanPhase,
  type PlanTask,
  type PlanningProject,
  type TaskPriority,
} from "@/lib/workspace/types";
import { PriorityPill } from "./UiPrimitives";

interface FullPlanData {
  plan: PlanningProject;
  phases: PlanPhase[];
  milestones: PlanMilestone[];
  tasks: PlanTask[];
}

type PlanViewTab = "tasks" | "milestones" | "overview";

export function EmbeddedPlanCard({
  planId,
  onAskAiToModify,
}: {
  planId: string;
  onAskAiToModify?: (promptText: string) => void;
}) {
  const [data, setData] = useState<FullPlanData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<PlanViewTab>("tasks");
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  // Add task state
  const [addingTask, setAddingTask] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newPriority, setNewPriority] = useState<TaskPriority>("medium");
  const [newDue, setNewDue] = useState("");
  const [newPhaseId, setNewPhaseId] = useState("");
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const loadPlan = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await workspaceRequest<FullPlanData>("planning", {
        query: { id: planId },
      });
      setData(res);
    } catch (err: any) {
      setError(err?.message || "Could not load plan.");
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    void loadPlan();
  }, [loadPlan]);

  const toggleTaskComplete = async (task: PlanTask) => {
    const nextStatus = task.status === "completed" ? "todo" : "completed";
    // Optimistic update
    setData((prev) => {
      if (!prev) return prev;
      const tasks = prev.tasks.map((t) => (t.id === task.id ? { ...t, status: nextStatus } as PlanTask : t));
      const completed = tasks.filter((t) => t.status === "completed").length;
      const pct = tasks.length ? Math.round((completed / tasks.length) * 100) : prev.plan.progressPct;
      return {
        ...prev,
        tasks,
        plan: { ...prev.plan, completedTaskCount: completed, progressPct: pct },
      };
    });

    try {
      const res = await workspaceRequest<FullPlanData>("planning", {
        method: "POST",
        body: {
          action: "upsert_task",
          planId,
          taskId: task.id,
          title: task.title,
          status: nextStatus,
        },
      });
      if (res?.plan) setData(res);
    } catch {
      void loadPlan();
    }
  };

  const updateTaskDeadline = async (task: PlanTask, dueDate: string) => {
    try {
      const res = await workspaceRequest<FullPlanData>("planning", {
        method: "POST",
        body: {
          action: "upsert_task",
          planId,
          taskId: task.id,
          title: task.title,
          dueDate: dueDate || null,
        },
      });
      if (res?.plan) setData(res);
    } catch {
      void loadPlan();
    }
  };

  const toggleMilestoneComplete = async (ms: PlanMilestone) => {
    const nextStatus = ms.status === "completed" ? "pending" : "completed";
    try {
      const res = await workspaceRequest<FullPlanData>("planning", {
        method: "POST",
        body: {
          action: "upsert_milestone",
          planId,
          milestoneId: ms.id,
          title: ms.title,
          status: nextStatus,
        },
      });
      if (res?.plan) setData(res);
    } catch {
      void loadPlan();
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title || saving) return;
    setSaving(true);
    try {
      const res = await workspaceRequest<FullPlanData>("planning", {
        method: "POST",
        body: {
          action: "upsert_task",
          planId,
          title,
          priority: newPriority,
          dueDate: newDue || null,
          phaseId: newPhaseId || null,
          status: "todo",
        },
      });
      if (res?.plan) setData(res);
      setNewTitle("");
      setNewDue("");
      setAddingTask(false);
    } catch (err: any) {
      setError(err?.message || "Could not add task.");
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async () => {
    if (regenerating) return;
    setRegenerating(true);
    setError("");
    try {
      const res = await workspaceRequest<FullPlanData>("planning", {
        method: "POST",
        body: {
          action: "generate_plan",
          planId,
          replaceExisting: true,
        },
      });
      if (res?.plan) setData(res);
    } catch (err: any) {
      setError(err?.message || "Could not regenerate plan.");
    } finally {
      setRegenerating(false);
    }
  };

  if (loading) {
    return (
      <div className="ws-embed-card">
        <div className="ws-embed-head">
          <span className="ws-embed-badge">Planning Workspace</span>
          <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>Loading plan…</span>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="ws-embed-card">
        <div className="ws-embed-head">
          <span className="ws-embed-badge">Planning Workspace</span>
          <button type="button" className="ws-btn ws-btn-sm" onClick={() => void loadPlan()}>
            Retry
          </button>
        </div>
        <p style={{ margin: "8px 0 0", fontSize: 12.5, color: "#ef4444" }}>{error}</p>
      </div>
    );
  }

  if (!data) return null;

  const { plan, phases, milestones, tasks } = data;
  const typeDef = getPlanTypeDefinition(plan.planType);

  return (
    <section className="ws-embed-card" aria-label={`Interactive Plan: ${plan.name}`}>
      <div className="ws-embed-head">
        <div className="ws-embed-title-group">
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className="ws-embed-badge">{typeDef.label}</span>
            <span className="ws-embed-meta">{plan.category}</span>
            {plan.timeframe ? <span className="ws-embed-meta">· {plan.timeframe}</span> : null}
          </div>
          <h3 className="ws-embed-title">{plan.name}</h3>
          {plan.objective ? <p className="ws-embed-sub">{plan.objective}</p> : null}
        </div>

        <div className="ws-embed-progress-box">
          <div className="ws-embed-progress-label">
            <span>Progress</span>
            <strong>{plan.progressPct}%</strong>
          </div>
          <div className="ws-progress-track">
            <div className="ws-progress-fill" style={{ width: `${plan.progressPct}%` }} />
          </div>
          <span className="ws-embed-meta">
            {plan.completedTaskCount}/{plan.taskCount} tasks
          </span>
        </div>
      </div>

      <div className="ws-embed-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "tasks"}
          className={`ws-embed-tab ${tab === "tasks" ? "active" : ""}`}
          onClick={() => setTab("tasks")}
        >
          Tasks ({tasks.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "milestones"}
          className={`ws-embed-tab ${tab === "milestones" ? "active" : ""}`}
          onClick={() => setTab("milestones")}
        >
          Milestones ({milestones.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "overview"}
          className={`ws-embed-tab ${tab === "overview" ? "active" : ""}`}
          onClick={() => setTab("overview")}
        >
          Overview &amp; Timeline
        </button>
      </div>

      {error ? (
        <div style={{ fontSize: 12, color: "#ef4444", padding: "6px 0" }}>{error}</div>
      ) : null}

      {tab === "tasks" ? (
        <div className="ws-embed-body">
          {tasks.length === 0 ? (
            <p className="ws-embed-empty">No tasks yet. Add your first task or ask AI to generate steps.</p>
          ) : (
            <div className="ws-embed-task-list">
              {tasks.map((task) => {
                const phase = phases.find((p) => p.id === task.phaseId);
                const isDone = task.status === "completed";
                const isExpanded = expandedTaskId === task.id;
                return (
                  <div key={task.id} className={`ws-embed-task ${isDone ? "done" : ""}`}>
                    <div className="ws-embed-task-row">
                      <button
                        type="button"
                        className={`ws-task-check ${isDone ? "checked" : ""}`}
                        aria-label={isDone ? `Mark "${task.title}" incomplete` : `Mark "${task.title}" complete`}
                        onClick={() => void toggleTaskComplete(task)}
                      >
                        {isDone ? "✓" : ""}
                      </button>

                      <button
                        type="button"
                        className="ws-embed-task-main"
                        onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                      >
                        <span className="ws-embed-task-title">{task.title}</span>
                        <span className="ws-embed-task-meta">
                          {phase ? <span>{phase.title}</span> : null}
                          {task.dueDate ? <span>Due {task.dueDate}</span> : null}
                          {task.estimatedMinutes ? <span>{task.estimatedMinutes}m</span> : null}
                        </span>
                      </button>

                      <PriorityPill priority={task.priority} />
                    </div>

                    {isExpanded ? (
                      <div className="ws-embed-task-details">
                        {task.description ? <p className="ws-embed-task-desc">{task.description}</p> : null}
                        <div className="ws-embed-task-controls">
                          <label className="ws-inline-field">
                            <span>Deadline</span>
                            <input
                              type="date"
                              className="ws-input ws-input-sm"
                              value={task.dueDate || ""}
                              onChange={(e) => void updateTaskDeadline(task, e.target.value)}
                            />
                          </label>
                          {onAskAiToModify ? (
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm"
                              onClick={() =>
                                onAskAiToModify(`Help me break down or adjust the task "${task.title}" in my plan.`)
                              }
                            >
                              Discuss with AI
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}

          {addingTask ? (
            <form className="ws-embed-add-form" onSubmit={handleAddTask}>
              <input
                type="text"
                className="ws-input"
                placeholder="New task title…"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                autoFocus
              />
              <div className="ws-embed-add-row">
                <select
                  className="ws-input"
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                >
                  <option value="low">Low priority</option>
                  <option value="medium">Medium priority</option>
                  <option value="high">High priority</option>
                  <option value="urgent">Urgent</option>
                </select>
                {phases.length > 0 ? (
                  <select
                    className="ws-input"
                    value={newPhaseId}
                    onChange={(e) => setNewPhaseId(e.target.value)}
                  >
                    <option value="">No phase</option>
                    {phases.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                ) : null}
                <input
                  type="date"
                  className="ws-input"
                  value={newDue}
                  onChange={(e) => setNewDue(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="submit" className="ws-btn ws-btn-sm ws-btn-primary" disabled={saving}>
                  {saving ? "Adding…" : "Add Task"}
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => setAddingTask(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              style={{ marginTop: 10 }}
              onClick={() => setAddingTask(true)}
            >
              + Add Task
            </button>
          )}
        </div>
      ) : null}

      {tab === "milestones" ? (
        <div className="ws-embed-body">
          {milestones.length === 0 ? (
            <p className="ws-embed-empty">No milestones defined yet.</p>
          ) : (
            <div className="ws-embed-task-list">
              {milestones.map((ms) => {
                const isDone = ms.status === "completed";
                return (
                  <div key={ms.id} className={`ws-embed-task ${isDone ? "done" : ""}`}>
                    <div className="ws-embed-task-row">
                      <button
                        type="button"
                        className={`ws-task-check ${isDone ? "checked" : ""}`}
                        onClick={() => void toggleMilestoneComplete(ms)}
                        aria-label={`Toggle milestone ${ms.title}`}
                      >
                        {isDone ? "✓" : ""}
                      </button>
                      <div className="ws-embed-task-main">
                        <span className="ws-embed-task-title">{ms.title}</span>
                        <span className="ws-embed-task-meta">
                          {ms.dueDate ? <span>Target: {ms.dueDate}</span> : null}
                          {ms.criteria ? <span>Criteria: {ms.criteria}</span> : null}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {tab === "overview" ? (
        <div className="ws-embed-body">
          {phases.length > 0 ? (
            <div className="ws-embed-phases">
              {phases.map((p, idx) => (
                <div key={p.id} className="ws-embed-phase-item">
                  <div className="ws-embed-phase-num">{idx + 1}</div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{p.title}</div>
                    {p.description ? (
                      <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 2 }}>
                        {p.description}
                      </div>
                    ) : null}
                    {p.startDate || p.endDate ? (
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 3 }}>
                        {[p.startDate, p.endDate].filter(Boolean).join(" → ")}
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {plan.strategyMetadata?.risks?.length ? (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                Key Risks &amp; Mitigations
              </div>
              {plan.strategyMetadata.risks.map((r, i) => (
                <div key={i} style={{ fontSize: 12.5, marginBottom: 4 }}>
                  <strong>{r.risk}:</strong> {r.mitigation}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="ws-embed-foot">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {onAskAiToModify ? (
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              onClick={() =>
                onAskAiToModify(`Update my plan "${plan.name}": `)
              }
            >
              Ask AI to Modify
            </button>
          ) : null}
          <button
            type="button"
            className="ws-btn ws-btn-sm"
            disabled={regenerating}
            onClick={() => void handleRegenerate()}
          >
            {regenerating ? "Regenerating…" : "Regenerate Plan"}
          </button>
        </div>
        <Link href={`/planning/${plan.id}`} className="ws-embed-link">
          Full Workspace ↗
        </Link>
      </div>
    </section>
  );
}
