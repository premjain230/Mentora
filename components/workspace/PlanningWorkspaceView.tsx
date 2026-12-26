"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import {
  PLAN_CATEGORY_REGISTRY,
  PLAN_TYPES_LIST,
  getPlanTypeDefinition,
  type PlanHistoryEntry,
  type PlanMilestone,
  type PlanPhase,
  type PlanSubtask,
  type PlanTask,
  type PlanningMessage,
  type PlanningProject,
  type ProjectStatus,
  type TaskPriority,
  type TaskStatus,
} from "@/lib/workspace/types";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  PriorityPill,
  StatusPill,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";

type PlanTab = "workspace" | "milestones" | "overview" | "history";

interface FullPlanData {
  plan: PlanningProject;
  phases: PlanPhase[];
  milestones: PlanMilestone[];
  tasks: PlanTask[];
  messages: PlanningMessage[];
  history: PlanHistoryEntry[];
}

export function PlanningWorkspaceView({ planId }: { planId: string }) {
  const router = useRouter();
  const [data, setData] = useState<FullPlanData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeTab, setActiveTab] = useState<PlanTab>("workspace");
  const [assistantOpen, setAssistantOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth > 960) {
      setAssistantOpen(true);
    }
  }, []);

  // Generation & AI Assistant state
  const [generating, setGenerating] = useState(false);
  const [assistantInput, setAssistantInput] = useState("");
  const [askingAssistant, setAskingAssistant] = useState(false);
  const [applyingProposalId, setApplyingProposalId] = useState<string | null>(null);

  // Quick Task creation state
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDesc, setNewTaskDesc] = useState("");
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>("medium");
  const [newTaskDue, setNewTaskDue] = useState("");
  const [newTaskScheduled, setNewTaskScheduled] = useState("");
  const [newTaskPhaseId, setNewTaskPhaseId] = useState("");
  const [savingTask, setSavingTask] = useState(false);

  // Edit task modal state
  const [editingTask, setEditingTask] = useState<PlanTask | null>(null);
  const [subtaskDraft, setSubtaskDraft] = useState<Record<string, string>>({});

  // Quick Phase / Milestone creation
  const [newPhaseTitle, setNewPhaseTitle] = useState("");
  const [newMsTitle, setNewMsTitle] = useState("");
  const [newMsDue, setNewMsDue] = useState("");
  const [newMsCriteria, setNewMsCriteria] = useState("");
  const [togglingMilestoneIds, setTogglingMilestoneIds] = useState<Record<string, boolean>>({});

  // Overview edit
  const [editName, setEditName] = useState("");
  const [editObjective, setEditObjective] = useState("");
  const [editOverview, setEditOverview] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editInstructions, setEditInstructions] = useState("");
  const [editType, setEditType] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editStatus, setEditStatus] = useState<ProjectStatus>("active");
  const [editTimeframe, setEditTimeframe] = useState("");
  const [editTargetDate, setEditTargetDate] = useState("");
  const [savingPlan, setSavingPlan] = useState(false);

  // Delete confirmation
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pendingItemDelete, setPendingItemDelete] = useState<{ kind: "task" | "milestone"; id: string; title: string } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const loadPlan = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await workspaceRequest<FullPlanData>("planning", {
        query: { id: planId },
      });
      setData(res);
      setEditName(res.plan.name);
      setEditObjective(res.plan.objective);
      setEditOverview(res.plan.overview);
      setEditDescription(res.plan.description);
      setEditInstructions(res.plan.projectInstructions);
      setEditType(res.plan.planType);
      setEditCategory(res.plan.category);
      setEditStatus(res.plan.status);
      setEditTimeframe(res.plan.timeframe || "");
      setEditTargetDate(res.plan.targetDate || "");
    } catch (err: any) {
      setError(err?.message || "Could not load plan.");
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    void loadPlan();
  }, [loadPlan]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(""), 4000);
  };

  const handleGeneratePlan = async (replaceExisting = false) => {
    if (generating) return;
    setGenerating(true);
    setError("");
    try {
      const full = await workspaceRequest<FullPlanData>("planning", {
        method: "POST",
        body: {
          action: "generate_ai_plan",
          planId,
          replaceExisting,
        },
      });
      setData(full);
      showTempNotice("Structured plan generated.");
    } catch (err: any) {
      setError(err?.message || "Plan generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleTaskStatus = async (task: PlanTask) => {
    const nextStatus: TaskStatus = task.status === "completed" ? "todo" : "completed";
    try {
      const res = await workspaceRequest<{ task: PlanTask; plan: PlanningProject }>("planning", {
        method: "POST",
        body: {
          action: "upsert_task",
          planId,
          taskId: task.id,
          status: nextStatus,
        },
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              plan: res.plan,
              tasks: prev.tasks.map((t) => (t.id === task.id ? res.task : t)),
            }
          : prev
      );
    } catch (err: any) {
      setError(err?.message || "Failed to update task.");
    }
  };

  const handleToggleSubtask = async (task: PlanTask, subtaskId: string) => {
    const nextSubtasks: PlanSubtask[] = task.subtasks.map((st) =>
      st.id === subtaskId ? { ...st, completed: !st.completed } : st
    );
    try {
      const res = await workspaceRequest<{ task: PlanTask; plan: PlanningProject }>("planning", {
        method: "POST",
        body: {
          action: "upsert_task",
          planId,
          taskId: task.id,
          subtasks: nextSubtasks,
        },
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              plan: res.plan,
              tasks: prev.tasks.map((t) => (t.id === task.id ? res.task : t)),
            }
          : prev
      );
    } catch (err: any) {
      setError(err?.message || "Failed to update subtask.");
    }
  };

  const handleAddSubtask = async (task: PlanTask) => {
    const title = (subtaskDraft[task.id] || "").trim();
    if (!title) return;
    const nextSubtasks: PlanSubtask[] = [
      ...task.subtasks,
      { id: `sub_${Date.now().toString(36)}`, title, completed: false },
    ];
    try {
      const res = await workspaceRequest<{ task: PlanTask; plan: PlanningProject }>("planning", {
        method: "POST",
        body: {
          action: "upsert_task",
          planId,
          taskId: task.id,
          subtasks: nextSubtasks,
        },
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              plan: res.plan,
              tasks: prev.tasks.map((t) => (t.id === task.id ? res.task : t)),
            }
          : prev
      );
      setSubtaskDraft((prev) => ({ ...prev, [task.id]: "" }));
    } catch (err: any) {
      setError(err?.message || "Could not add subtask.");
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || savingTask) return;
    setSavingTask(true);
    try {
      const res = await workspaceRequest<{ task: PlanTask; plan: PlanningProject }>("planning", {
        method: "POST",
        body: {
          action: "upsert_task",
          planId,
          title: newTaskTitle.trim(),
          description: newTaskDesc.trim(),
          priority: newTaskPriority,
          dueDate: newTaskDue || undefined,
          scheduledDate: newTaskScheduled || undefined,
          phaseId: newTaskPhaseId || undefined,
          order: (data?.tasks.length || 0) + 1,
        },
      });
      setData((prev) =>
        prev ? { ...prev, plan: res.plan, tasks: [...prev.tasks, res.task] } : prev
      );
      setNewTaskTitle("");
      setNewTaskDesc("");
      setNewTaskDue("");
      setNewTaskScheduled("");
      setShowAddTask(false);
    } catch (err: any) {
      setError(err?.message || "Failed to create task.");
    } finally {
      setSavingTask(false);
    }
  };

  const handleSaveTaskEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask) return;
    try {
      const res = await workspaceRequest<{ task: PlanTask; plan: PlanningProject }>("planning", {
        method: "POST",
        body: {
          action: "upsert_task",
          planId,
          taskId: editingTask.id,
          title: editingTask.title,
          description: editingTask.description,
          priority: editingTask.priority,
          status: editingTask.status,
          dueDate: editingTask.dueDate,
          scheduledDate: editingTask.scheduledDate,
          timeBlock: editingTask.timeBlock,
          phaseId: editingTask.phaseId,
          milestoneId: editingTask.milestoneId,
        },
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              plan: res.plan,
              tasks: prev.tasks.map((t) => (t.id === editingTask.id ? res.task : t)),
            }
          : prev
      );
      setEditingTask(null);
      showTempNotice("Task updated.");
    } catch (err: any) {
      setError(err?.message || "Could not update task.");
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      const res = await workspaceRequest<{ plan: PlanningProject }>("planning", {
        method: "POST",
        body: { action: "delete_task", planId, taskId },
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              plan: res.plan,
              tasks: prev.tasks.filter((t) => t.id !== taskId),
            }
          : prev
      );
    } catch (err: any) {
      setError(err?.message || "Could not delete task.");
    }
  };

  const handleAddPhase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhaseTitle.trim()) return;
    try {
      const res = await workspaceRequest<{ phase: PlanPhase }>("planning", {
        method: "POST",
        body: {
          action: "upsert_phase",
          planId,
          title: newPhaseTitle.trim(),
          order: (data?.phases.length || 0) + 1,
        },
      });
      setData((prev) =>
        prev ? { ...prev, phases: [...prev.phases, res.phase] } : prev
      );
      setNewPhaseTitle("");
    } catch (err: any) {
      setError(err?.message || "Failed to add phase.");
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMsTitle.trim()) return;
    try {
      const res = await workspaceRequest<{ milestone: PlanMilestone }>("planning", {
        method: "POST",
        body: {
          action: "upsert_milestone",
          planId,
          title: newMsTitle.trim(),
          dueDate: newMsDue || undefined,
          criteria: newMsCriteria.trim() || undefined,
          order: (data?.milestones.length || 0) + 1,
        },
      });
      setData((prev) =>
        prev ? { ...prev, milestones: [...prev.milestones, res.milestone] } : prev
      );
      setNewMsTitle("");
      setNewMsDue("");
      setNewMsCriteria("");
    } catch (err: any) {
      setError(err?.message || "Failed to add milestone.");
    }
  };

  const handleToggleMilestone = async (ms: PlanMilestone) => {
    if (togglingMilestoneIds[ms.id]) return;
    const previousStatus = ms.status;
    const nextStatus = previousStatus === "completed" ? "pending" : "completed";
    setError("");
    setTogglingMilestoneIds((prev) => ({ ...prev, [ms.id]: true }));
    setData((prev) =>
      prev
        ? {
            ...prev,
            milestones: prev.milestones.map((m) =>
              m.id === ms.id ? { ...m, status: nextStatus } : m
            ),
          }
        : prev
    );
    try {
      const res = await workspaceRequest<{ milestone: PlanMilestone; plan?: PlanningProject }>("planning", {
        method: "POST",
        body: {
          action: "upsert_milestone",
          planId,
          milestoneId: ms.id,
          status: nextStatus,
        },
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              ...(res.plan ? { plan: res.plan } : {}),
              milestones: prev.milestones.map((m) => (m.id === ms.id ? res.milestone : m)),
            }
          : prev
      );
    } catch (err: any) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              milestones: prev.milestones.map((m) =>
                m.id === ms.id ? { ...m, status: previousStatus } : m
              ),
            }
          : prev
      );
      setError(err?.message || "Failed to update milestone.");
    } finally {
      setTogglingMilestoneIds((prev) => {
        const next = { ...prev };
        delete next[ms.id];
        return next;
      });
    }
  };

  const handleDeleteMilestone = async (milestoneId: string) => {
    try {
      await workspaceRequest("planning", {
        method: "POST",
        body: { action: "delete_milestone", planId, milestoneId },
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              milestones: prev.milestones.filter((m) => m.id !== milestoneId),
            }
          : prev
      );
    } catch (err: any) {
      setError(err?.message || "Could not delete milestone.");
    }
  };

  const handleAskAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = assistantInput.trim();
    if (!msg || askingAssistant) return;
    setAskingAssistant(true);
    setError("");
    setAssistantInput("");
    try {
      const res = await workspaceRequest<{
        userMessage: PlanningMessage;
        assistantMessage: PlanningMessage;
      }>("planning", {
        method: "POST",
        body: {
          action: "ask_assistant",
          planId,
          message: msg,
        },
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              messages: [...prev.messages, res.userMessage, res.assistantMessage],
            }
          : prev
      );
    } catch (err: any) {
      setError(err?.message || "AI Plan Assistant failed.");
      setAssistantInput(msg);
    } finally {
      setAskingAssistant(false);
    }
  };

  const handleProposalAction = async (
    messageId: string,
    op: "apply_proposal" | "discard_proposal"
  ) => {
    setApplyingProposalId(messageId);
    setError("");
    try {
      const res = await workspaceRequest<FullPlanData | { status: string }>("planning", {
        method: "POST",
        body: { action: op, planId, messageId },
      });
      if ("plan" in res) {
        setData(res);
        showTempNotice("Approved changes applied to plan.");
      } else {
        setData((prev) =>
          prev
            ? {
                ...prev,
                messages: prev.messages.map((m) =>
                  m.id === messageId && m.proposedDiff
                    ? { ...m, proposedDiff: { ...m.proposedDiff, status: "discarded" } }
                    : m
                ),
              }
            : prev
        );
      }
    } catch (err: any) {
      setError(err?.message || "Could not process proposal.");
    } finally {
      setApplyingProposalId(null);
    }
  };

  const handleSaveOverview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || savingPlan) return;
    setSavingPlan(true);
    try {
      const res = await workspaceRequest<{ plan: PlanningProject }>("planning", {
        method: "POST",
        body: {
          action: "update_plan",
          planId,
          name: editName.trim(),
          objective: editObjective.trim(),
          overview: editOverview.trim(),
          description: editDescription.trim(),
          projectInstructions: editInstructions.trim(),
          planType: editType,
          category: editCategory,
          status: editStatus,
          timeframe: editTimeframe.trim(),
          targetDate: editTargetDate,
        },
      });
      setData((prev) => (prev ? { ...prev, plan: res.plan } : prev));
      showTempNotice("Plan details saved.");
    } catch (err: any) {
      setError(err?.message || "Could not update plan.");
    } finally {
      setSavingPlan(false);
    }
  };

  const handleDeletePlan = async () => {
    setDeleting(true);
    try {
      await workspaceRequest("planning", {
        method: "POST",
        body: { action: "delete_plan", planId },
      });
      router.push("/planning");
    } catch (err: any) {
      setError(err?.message || "Could not delete plan.");
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="ws-shell">
        <WorkspaceTopbar
          breadcrumbs={[
            { label: "Planning", href: "/planning" },
            { label: "Loading…" },
          ]}
        />
        <div className="ws-scroll">
          <div className="ws-container">
            <LoadingBlock rows={4} />
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="ws-shell">
        <WorkspaceTopbar breadcrumbs={[{ label: "Planning", href: "/planning" }]} />
        <div className="ws-scroll">
          <div className="ws-container">
            <ErrorBanner message={error || "Plan not found."} onRetry={loadPlan} />
          </div>
        </div>
      </div>
    );
  }

  const { plan, phases, milestones, tasks, messages, history } = data;
  const typeDef = getPlanTypeDefinition(plan.planType);

  const renderTaskCard = (task: PlanTask) => (
    <div
      key={task.id}
      className="ws-panel"
      style={{
        padding: "12px 14px",
        opacity: task.status === "completed" ? 0.72 : 1,
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10, justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0, flex: 1 }}>
          <input
            type="checkbox"
            checked={task.status === "completed"}
            onChange={() => handleToggleTaskStatus(task)}
            aria-label={`Mark "${task.title}" complete`}
            style={{ marginTop: 3, cursor: "pointer" }}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: 13.5,
                fontWeight: 600,
                textDecoration: task.status === "completed" ? "line-through" : "none",
              }}
            >
              {task.title}
            </div>
            {task.description ? (
              <p style={{ margin: "3px 0 6px", fontSize: 12.5, color: "var(--text-secondary)" }}>
                {task.description}
              </p>
            ) : null}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 4 }}>
              <PriorityPill priority={task.priority} />
              {task.status !== "todo" && task.status !== "completed" ? (
                <StatusPill status={task.status} />
              ) : null}
              {task.dueDate ? <span className="ws-pill">Due {task.dueDate}</span> : null}
              {task.scheduledDate ? <span className="ws-pill">Scheduled {task.scheduledDate}</span> : null}
              {task.timeBlock ? <span className="ws-pill ws-pill-accent">{task.timeBlock}</span> : null}
              {task.estimatedMinutes ? (
                <span className="ws-pill">{task.estimatedMinutes}m</span>
              ) : null}
            </div>

            {/* Subtasks */}
            {task.subtasks.length > 0 ? (
              <div style={{ marginTop: 8, paddingLeft: 6, borderLeft: "2px solid var(--border)", display: "flex", flexDirection: "column", gap: 4 }}>
                {task.subtasks.map((st) => (
                  <label
                    key={st.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                      fontSize: 12,
                      color: st.completed ? "var(--text-muted)" : "var(--text-secondary)",
                      textDecoration: st.completed ? "line-through" : "none",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={st.completed}
                      onChange={() => handleToggleSubtask(task, st.id)}
                    />
                    <span>{st.title}</span>
                  </label>
                ))}
              </div>
            ) : null}

            {/* Inline add subtask */}
            <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
              <input
                type="text"
                className="ws-input"
                style={{ padding: "4px 8px", fontSize: 12, maxWidth: 240 }}
                placeholder="+ Add subtask…"
                value={subtaskDraft[task.id] || ""}
                onChange={(e) =>
                  setSubtaskDraft((prev) => ({ ...prev, [task.id]: e.target.value }))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddSubtask(task);
                  }
                }}
              />
              {subtaskDraft[task.id]?.trim() ? (
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => handleAddSubtask(task)}
                >
                  Add
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            className="ws-btn ws-btn-sm"
            onClick={() => setEditingTask(task)}
          >
            Edit
          </button>
          <button
            type="button"
            className="ws-btn ws-btn-sm ws-btn-danger"
            onClick={() => setPendingItemDelete({ kind: "task", id: task.id, title: task.title })}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Planning", href: "/planning" },
          { label: plan.name },
        ]}
        actions={
          <>
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              disabled={generating}
              onClick={() => handleGeneratePlan(tasks.length === 0)}
            >
              {generating ? "Generating…" : tasks.length === 0 ? "Generate with AI" : "AI Expand Plan"}
            </button>
            <a
              href={`/chat?prompt=${encodeURIComponent(
                `Create a "Bad-Week Survival Plan" (Minimum Viable Week) for "${plan.name}". Pick ONLY the highest-leverage 20% of tasks that keep momentum alive if I only have 2–3 low-energy hours this week, and explain what I'm safely pausing.`
              )}`}
              className="ws-btn ws-btn-sm"
            >
              Bad-Week Plan
            </a>
            <button
              type="button"
              className={`ws-btn ws-btn-sm ${assistantOpen ? "ws-btn-accent" : ""}`}
              onClick={() => setAssistantOpen((v) => !v)}
            >
              AI Plan Assistant
            </button>
          </>
        }
      />

      <div className="ws-split">
        <div className="ws-split-main">
          <div
            style={{
              padding: "14px 24px 0",
              borderBottom: "1px solid var(--border)",
              background: "var(--bg-base)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 10 }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                  <span className="ws-pill ws-pill-accent">{typeDef.label}</span>
                  <span className="ws-pill">{plan.category}</span>
                  <StatusPill status={plan.status} />
                  {plan.timeframe ? <span className="ws-pill">{plan.timeframe}</span> : null}
                </div>
                <h1 className="ws-h1" style={{ fontSize: 20 }}>
                  {plan.name}
                </h1>
              </div>

              <div style={{ minWidth: 160 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--text-muted)", marginBottom: 4 }}>
                  <span>
                    {plan.completedTaskCount}/{plan.taskCount} tasks
                  </span>
                  <strong>{plan.progressPct}%</strong>
                </div>
                <div className="ws-progress-track">
                  <div className="ws-progress-fill" style={{ width: `${plan.progressPct}%` }} />
                </div>
              </div>
            </div>

            <div className="ws-tabs" role="tablist">
              {(
                [
                  { id: "workspace", label: `${typeDef.label} & Tasks (${tasks.length})` },
                  { id: "milestones", label: `Phases & Milestones (${milestones.length})` },
                  { id: "overview", label: "Overview & Settings" },
                  { id: "history", label: `History (${history.length})` },
                ] as { id: PlanTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  className={`ws-tab ${activeTab === tab.id ? "active" : ""}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ws-scroll">
            <div style={{ maxWidth: 880, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
              {error ? <ErrorBanner message={error} onRetry={loadPlan} /> : null}
              {notice ? (
                <div
                  role="status"
                  style={{
                    padding: "10px 14px",
                    borderRadius: 8,
                    background: "var(--green-soft)",
                    border: "1px solid color-mix(in srgb, var(--green) 35%, transparent)",
                    color: "var(--green)",
                    fontSize: 13,
                  }}
                >
                  {notice}
                </div>
              ) : null}

              {/* ── TAB 1: PLAN-TYPE WORKSPACE & TASKS ── */}
              {activeTab === "workspace" ? (
                <>
                  {plan.objective ? (
                    <div className="ws-panel" style={{ padding: "12px 16px" }}>
                      <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                        Objective
                      </div>
                      <div style={{ fontSize: 13.5, fontWeight: 500, marginTop: 3 }}>
                        {plan.objective}
                      </div>
                    </div>
                  ) : null}

                  {/* Strategy-specific structured blocks */}
                  {plan.planType === "strategy" && plan.strategyMetadata ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      <div className="ws-grid-2">
                        {plan.strategyMetadata.coreObjectives?.length ? (
                          <div className="ws-panel">
                            <h3 className="ws-section-title" style={{ marginBottom: 8 }}>
                              Core Strategic Objectives
                            </h3>
                            <ul style={{ margin: "0 0 0 18px", padding: 0, fontSize: 13, display: "flex", flexDirection: "column", gap: 5 }}>
                              {plan.strategyMetadata.coreObjectives.map((obj, idx) => (
                                <li key={idx}>{obj}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}

                        {plan.strategyMetadata.recommendedActions?.length ? (
                          <div className="ws-panel">
                            <h3 className="ws-section-title" style={{ marginBottom: 8 }}>
                              Recommended Actions
                            </h3>
                            <ul style={{ margin: "0 0 0 18px", padding: 0, fontSize: 13, display: "flex", flexDirection: "column", gap: 5 }}>
                              {plan.strategyMetadata.recommendedActions.map((act, idx) => (
                                <li key={idx}>{act}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </div>

                      {plan.strategyMetadata.approaches?.length ? (
                        <div className="ws-panel">
                          <h3 className="ws-section-title" style={{ marginBottom: 10 }}>
                            Strategic Approaches &amp; Trade-offs
                          </h3>
                          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                            {plan.strategyMetadata.approaches.map((ap, idx) => (
                              <div key={idx} style={{ padding: 10, borderRadius: 8, background: "var(--bg-elevated)" }}>
                                <strong style={{ fontSize: 13.5 }}>{ap.title}</strong>
                                <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                                  {ap.rationale}
                                </p>
                                {ap.tradeOffs ? (
                                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                                    Trade-off: {ap.tradeOffs}
                                  </div>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {plan.strategyMetadata.risks?.length ? (
                        <div className="ws-panel">
                          <h3 className="ws-section-title" style={{ marginBottom: 10 }}>
                            Risks &amp; Mitigations
                          </h3>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            {plan.strategyMetadata.risks.map((rk, idx) => (
                              <div
                                key={idx}
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  gap: 12,
                                  padding: 10,
                                  borderRadius: 8,
                                  border: "1px solid var(--border)",
                                }}
                              >
                                <div>
                                  <div style={{ fontSize: 13, fontWeight: 600 }}>{rk.risk}</div>
                                  <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 2 }}>
                                    Mitigation: {rk.mitigation}
                                  </div>
                                </div>
                                <PriorityPill priority={rk.impact} />
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Schedule-specific structured blocks */}
                  {plan.planType === "schedule" && plan.scheduleMetadata ? (
                    <div className="ws-panel">
                      <div className="ws-section-head">
                        <h3 className="ws-section-title">Schedule Structure &amp; Time Blocks</h3>
                        {plan.scheduleMetadata.cadence ? (
                          <span className="ws-pill ws-pill-accent">{plan.scheduleMetadata.cadence}</span>
                        ) : null}
                      </div>
                      <div className="ws-grid-3">
                        {(plan.scheduleMetadata.timeBlocks || []).map((blk, idx) => (
                          <div
                            key={idx}
                            style={{
                              padding: 10,
                              borderRadius: 8,
                              background: "var(--bg-elevated)",
                              border: "1px solid var(--border)",
                            }}
                          >
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{blk.label}</div>
                            <div style={{ fontSize: 11.5, color: "var(--accent)", marginTop: 2 }}>{blk.window}</div>
                            <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>{blk.focus}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Add Task Bar */}
                  <div className="ws-section-head" style={{ marginTop: 4 }}>
                    <h2 className="ws-section-title">
                      {phases.length > 0 ? "Execution Breakdown by Phase" : "Tasks & Deliverables"}
                    </h2>
                    <button
                      type="button"
                      className="ws-btn ws-btn-sm ws-btn-primary"
                      onClick={() => setShowAddTask((v) => !v)}
                    >
                      + Add Task
                    </button>
                  </div>

                  {showAddTask ? (
                    <form onSubmit={handleCreateTask} className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <div className="ws-grid-2">
                        <div className="ws-field-group">
                          <label className="ws-label">Task Title *</label>
                          <input
                            className="ws-input"
                            value={newTaskTitle}
                            onChange={(e) => setNewTaskTitle(e.target.value)}
                            placeholder="What needs to get done?"
                            required
                          />
                        </div>
                        <div className="ws-field-group">
                          <label className="ws-label">Priority</label>
                          <select
                            className="ws-select"
                            value={newTaskPriority}
                            onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                          >
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High</option>
                            <option value="urgent">Urgent</option>
                          </select>
                        </div>
                      </div>
                      <div className="ws-grid-3">
                        <div className="ws-field-group">
                          <label className="ws-label">Phase</label>
                          <select
                            className="ws-select"
                            value={newTaskPhaseId}
                            onChange={(e) => setNewTaskPhaseId(e.target.value)}
                          >
                            <option value="">Unassigned</option>
                            {phases.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="ws-field-group">
                          <label className="ws-label">Due Date</label>
                          <input
                            type="date"
                            className="ws-input"
                            value={newTaskDue}
                            onChange={(e) => setNewTaskDue(e.target.value)}
                          />
                        </div>
                        <div className="ws-field-group">
                          <label className="ws-label">Scheduled Date</label>
                          <input
                            type="date"
                            className="ws-input"
                            value={newTaskScheduled}
                            onChange={(e) => setNewTaskScheduled(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="ws-field-group">
                        <label className="ws-label">Notes / Details</label>
                        <input
                          className="ws-input"
                          value={newTaskDesc}
                          onChange={(e) => setNewTaskDesc(e.target.value)}
                          placeholder="Optional acceptance criteria or details"
                        />
                      </div>
                      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                        <button type="button" className="ws-btn ws-btn-sm" onClick={() => setShowAddTask(false)}>
                          Cancel
                        </button>
                        <button type="submit" className="ws-btn ws-btn-sm ws-btn-primary" disabled={savingTask}>
                          {savingTask ? "Adding…" : "Add Task"}
                        </button>
                      </div>
                    </form>
                  ) : null}

                  {tasks.length === 0 && phases.length === 0 ? (
                    <EmptyState
                      title={`No items in this ${typeDef.label} yet`}
                      description="Generate a structured plan with AI or add tasks and phases manually."
                      action={
                        <button
                          type="button"
                          className="ws-btn ws-btn-primary"
                          disabled={generating}
                          onClick={() => handleGeneratePlan(false)}
                        >
                          {generating ? "Generating…" : `Generate ${typeDef.label} with AI`}
                        </button>
                      }
                    />
                  ) : phases.length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                      {phases.map((phase) => {
                        const phaseTasks = tasks.filter((t) => t.phaseId === phase.id);
                        return (
                          <div key={phase.id} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                              <div>
                                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{phase.title}</h3>
                                {phase.description ? (
                                  <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                                    {phase.description}
                                  </p>
                                ) : null}
                              </div>
                              {phase.startDate || phase.endDate ? (
                                <span className="ws-pill">
                                  {phase.startDate || "Start"} → {phase.endDate || "End"}
                                </span>
                              ) : null}
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                              {phaseTasks.map(renderTaskCard)}
                            </div>
                          </div>
                        );
                      })}

                      {tasks.some((t) => !t.phaseId || !phases.some((p) => p.id === t.phaseId)) ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                          <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 600, color: "var(--text-secondary)" }}>
                            Additional Tasks
                          </h3>
                          {tasks
                            .filter((t) => !t.phaseId || !phases.some((p) => p.id === t.phaseId))
                            .map(renderTaskCard)}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {tasks.map(renderTaskCard)}
                    </div>
                  )}
                </>
              ) : null}

              {/* ── TAB 2: PHASES & MILESTONES ── */}
              {activeTab === "milestones" ? (
                <div className="ws-grid-2" style={{ alignItems: "start" }}>
                  <div className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <h2 className="ws-section-title">Phases ({phases.length})</h2>
                    <form onSubmit={handleAddPhase} style={{ display: "flex", gap: 8 }}>
                      <input
                        className="ws-input"
                        value={newPhaseTitle}
                        onChange={(e) => setNewPhaseTitle(e.target.value)}
                        placeholder="New phase title…"
                      />
                      <button type="submit" className="ws-btn ws-btn-primary ws-btn-sm">
                        Add
                      </button>
                    </form>
                    {phases.map((p) => (
                      <div key={p.id} style={{ padding: 10, borderRadius: 8, border: "1px solid var(--border)" }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600 }}>{p.title}</div>
                        {p.description ? (
                          <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 3 }}>
                            {p.description}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  <div className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <h2 className="ws-section-title">Milestones ({milestones.length})</h2>
                    <form onSubmit={handleAddMilestone} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <input
                        className="ws-input"
                        value={newMsTitle}
                        onChange={(e) => setNewMsTitle(e.target.value)}
                        placeholder="Milestone title…"
                      />
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <input
                          type="date"
                          className="ws-input"
                          style={{ flex: "1 1 130px", minWidth: 0 }}
                          value={newMsDue}
                          onChange={(e) => setNewMsDue(e.target.value)}
                        />
                        <input
                          className="ws-input"
                          style={{ flex: "1 1 160px", minWidth: 0 }}
                          value={newMsCriteria}
                          onChange={(e) => setNewMsCriteria(e.target.value)}
                          placeholder="Completion criteria…"
                        />
                      </div>
                      <button type="submit" className="ws-btn ws-btn-primary ws-btn-sm" style={{ alignSelf: "flex-end" }}>
                        Add Milestone
                      </button>
                    </form>

                    {milestones.map((ms) => (
                      <div
                        key={ms.id}
                        style={{
                          padding: 10,
                          borderRadius: 8,
                          border: "1px solid var(--border)",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 10,
                        }}
                      >
                        <label style={{ display: "flex", alignItems: "flex-start", gap: 8, cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={ms.status === "completed"}
                            disabled={Boolean(togglingMilestoneIds[ms.id])}
                            onChange={() => handleToggleMilestone(ms)}
                            style={{ marginTop: 3 }}
                          />
                          <div>
                            <div
                              style={{
                                fontSize: 13.5,
                                fontWeight: 600,
                                textDecoration: ms.status === "completed" ? "line-through" : "none",
                              }}
                            >
                              {ms.title}
                            </div>
                            {ms.criteria ? (
                              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                                {ms.criteria}
                              </div>
                            ) : null}
                            {ms.dueDate ? (
                              <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                                Target: {ms.dueDate}
                              </div>
                            ) : null}
                          </div>
                        </label>
                        <button
                          type="button"
                          className="ws-btn ws-btn-sm ws-btn-danger"
                          onClick={() => setPendingItemDelete({ kind: "milestone", id: ms.id, title: ms.title })}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* ── TAB 3: OVERVIEW & SETTINGS ── */}
              {activeTab === "overview" ? (
                <form onSubmit={handleSaveOverview} className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <h2 className="ws-section-title" style={{ fontSize: 16 }}>
                    Plan Settings &amp; Instructions
                  </h2>
                  <div className="ws-grid-2">
                    <div className="ws-field-group">
                      <label className="ws-label">Plan Name *</label>
                      <input
                        className="ws-input"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="ws-field-group">
                      <label className="ws-label">Status</label>
                      <select
                        className="ws-select"
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as ProjectStatus)}
                      >
                        <option value="active">Active</option>
                        <option value="paused">Paused</option>
                        <option value="completed">Completed</option>
                        <option value="archived">Archived</option>
                      </select>
                    </div>
                    <div className="ws-field-group">
                      <label className="ws-label">Plan Type</label>
                      <select
                        className="ws-select"
                        value={editType}
                        onChange={(e) => setEditType(e.target.value)}
                      >
                        {PLAN_TYPES_LIST.map((pt) => (
                          <option key={pt.id} value={pt.id}>
                            {pt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="ws-field-group">
                      <label className="ws-label">Category</label>
                      <select
                        className="ws-select"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                      >
                        {PLAN_CATEGORY_REGISTRY.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="ws-field-group">
                      <label className="ws-label">Timeframe</label>
                      <input
                        className="ws-input"
                        value={editTimeframe}
                        onChange={(e) => setEditTimeframe(e.target.value)}
                      />
                    </div>
                    <div className="ws-field-group">
                      <label className="ws-label">Target Date</label>
                      <input
                        type="date"
                        className="ws-input"
                        value={editTargetDate}
                        onChange={(e) => setEditTargetDate(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="ws-field-group">
                    <label className="ws-label">Objective</label>
                    <input
                      className="ws-input"
                      value={editObjective}
                      onChange={(e) => setEditObjective(e.target.value)}
                    />
                  </div>
                  <div className="ws-field-group">
                    <label className="ws-label">Short Overview</label>
                    <input
                      className="ws-input"
                      value={editOverview}
                      onChange={(e) => setEditOverview(e.target.value)}
                    />
                  </div>
                  <div className="ws-field-group">
                    <label className="ws-label">Detailed Description</label>
                    <textarea
                      className="ws-textarea"
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                    />
                  </div>
                  <div className="ws-field-group">
                    <label className="ws-label">Project Instructions</label>
                    <textarea
                      className="ws-textarea"
                      value={editInstructions}
                      onChange={(e) => setEditInstructions(e.target.value)}
                    />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 10, borderTop: "1px solid var(--border)" }}>
                    <button
                      type="button"
                      className="ws-btn ws-btn-danger"
                      onClick={() => setDeleteOpen(true)}
                    >
                      Delete Plan
                    </button>
                    <button type="submit" className="ws-btn ws-btn-primary" disabled={savingPlan}>
                      {savingPlan ? "Saving…" : "Save Changes"}
                    </button>
                  </div>
                </form>
              ) : null}

              {/* ── TAB 4: HISTORY ── */}
              {activeTab === "history" ? (
                <div className="ws-panel" style={{ padding: 0, overflow: "hidden" }}>
                  {history.length === 0 ? (
                    <div style={{ padding: 24, textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
                      No plan changes recorded yet.
                    </div>
                  ) : (
                    history.map((h, idx) => (
                      <div
                        key={h.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 12,
                          padding: "12px 16px",
                          borderTop: idx > 0 ? "1px solid var(--border)" : "none",
                        }}
                      >
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 500 }}>{h.summary}</div>
                          <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                            {h.action} · {h.actor === "ai_user_approved" ? "User-approved AI change" : "Manual"}
                          </div>
                        </div>
                        <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                          {formatRelativeDate(h.createdAt)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* ── COLLAPSIBLE AI PLAN ASSISTANT PANEL ── */}
        {assistantOpen ? (
          <>
            <button
              type="button"
              className="ws-rail-scrim"
              aria-label="Close AI Plan Assistant"
              onClick={() => setAssistantOpen(false)}
            />
            <aside className="ws-split-aside" aria-label="AI Plan Assistant">
            <div
              style={{
                padding: "12px 16px",
                borderBottom: "1px solid var(--border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <strong style={{ fontSize: 13.5 }}>AI Plan Assistant</strong>
                <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                  Proposals require your approval before updating the plan
                </div>
              </div>
              <button
                type="button"
                className="ws-btn ws-btn-sm"
                onClick={() => setAssistantOpen(false)}
              >
                Close
              </button>
            </div>

            <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
              {messages.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.55, padding: 8 }}>
                  Ask to adjust timelines, reprioritize tasks, or restructure phases. Example:
                  <div style={{ marginTop: 8, padding: 8, borderRadius: 6, background: "var(--bg-elevated)", fontSize: 12 }}>
                    &ldquo;Change my roadmap because I now have three months instead of six.&rdquo;
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      border: "1px solid var(--border)",
                      background: m.role === "user" ? "var(--bg-elevated)" : "var(--bg-card)",
                      fontSize: 12.5,
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", marginBottom: 4 }}>
                      {m.role === "user" ? "You" : "Plan Assistant"}
                    </div>
                    <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{m.content}</div>

                    {/* Reviewable Proposed Modification Diff */}
                    {m.proposedDiff ? (
                      <div
                        style={{
                          marginTop: 10,
                          padding: 10,
                          borderRadius: 8,
                          border: "1px solid var(--border-strong)",
                          background: "var(--bg-elevated)",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
                          <strong style={{ fontSize: 12 }}>{m.proposedDiff.summary}</strong>
                          <StatusPill status={m.proposedDiff.status} />
                        </div>
                        <ul style={{ margin: "0 0 8px 16px", padding: 0, fontSize: 11.5, color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: 4 }}>
                          {m.proposedDiff.changes.map((c, idx) => (
                            <li key={idx}>
                              <strong style={{ textTransform: "uppercase", fontSize: 10.5 }}>
                                {c.operation} {c.entity}:
                              </strong>{" "}
                              {c.title}
                              {c.reason ? ` — ${c.reason}` : ""}
                            </li>
                          ))}
                        </ul>
                        {m.proposedDiff.status === "pending" ? (
                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm ws-btn-primary"
                              disabled={applyingProposalId === m.id}
                              onClick={() => handleProposalAction(m.id, "apply_proposal")}
                            >
                              {applyingProposalId === m.id ? "Applying…" : "Approve & Apply"}
                            </button>
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm"
                              disabled={applyingProposalId === m.id}
                              onClick={() => handleProposalAction(m.id, "discard_proposal")}
                            >
                              Discard
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAskAssistant} style={{ padding: 12, borderTop: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 8 }}>
              <textarea
                className="ws-textarea"
                style={{ minHeight: 68 }}
                value={assistantInput}
                onChange={(e) => setAssistantInput(e.target.value)}
                placeholder="Ask to modify timelines, add milestones, or rebalance tasks…"
                disabled={askingAssistant}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleAskAssistant(e);
                  }
                }}
              />
              <button
                type="submit"
                className="ws-btn ws-btn-primary ws-btn-sm"
                disabled={askingAssistant || !assistantInput.trim()}
              >
                {askingAssistant ? "Reviewing Plan…" : "Propose Changes"}
              </button>
            </form>
          </aside>
          </>
        ) : null}
      </div>

      {/* Edit Task Modal */}
      {editingTask ? (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingTask(null);
          }}
        >
          <div className="ws-modal">
            <h3 style={{ margin: "0 0 14px", fontSize: 16 }}>Edit Task</h3>
            <form onSubmit={handleSaveTaskEdit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="ws-field-group">
                <label className="ws-label">Title</label>
                <input
                  className="ws-input"
                  value={editingTask.title}
                  onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                  required
                />
              </div>
              <div className="ws-grid-2">
                <div className="ws-field-group">
                  <label className="ws-label">Status</label>
                  <select
                    className="ws-select"
                    value={editingTask.status}
                    onChange={(e) =>
                      setEditingTask({ ...editingTask, status: e.target.value as TaskStatus })
                    }
                  >
                    <option value="todo">To do</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Completed</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </div>
                <div className="ws-field-group">
                  <label className="ws-label">Priority</label>
                  <select
                    className="ws-select"
                    value={editingTask.priority}
                    onChange={(e) =>
                      setEditingTask({ ...editingTask, priority: e.target.value as TaskPriority })
                    }
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div className="ws-field-group">
                  <label className="ws-label">Due Date</label>
                  <input
                    type="date"
                    className="ws-input"
                    value={editingTask.dueDate || ""}
                    onChange={(e) =>
                      setEditingTask({ ...editingTask, dueDate: e.target.value || null })
                    }
                  />
                </div>
                <div className="ws-field-group">
                  <label className="ws-label">Scheduled Date</label>
                  <input
                    type="date"
                    className="ws-input"
                    value={editingTask.scheduledDate || ""}
                    onChange={(e) =>
                      setEditingTask({ ...editingTask, scheduledDate: e.target.value || null })
                    }
                  />
                </div>
              </div>
              <div className="ws-field-group">
                <label className="ws-label">Description</label>
                <textarea
                  className="ws-textarea"
                  value={editingTask.description}
                  onChange={(e) => setEditingTask({ ...editingTask, description: e.target.value })}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="ws-btn" onClick={() => setEditingTask(null)}>
                  Cancel
                </button>
                <button type="submit" className="ws-btn ws-btn-primary">
                  Save Task
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteOpen}
        title={`Delete "${plan.name}"?`}
        description="This permanently deletes this plan and all of its phases, milestones, tasks, and AI assistant conversation history."
        confirmLabel="Delete Plan"
        busy={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDeletePlan}
      />

      <ConfirmDialog
        open={Boolean(pendingItemDelete)}
        title={`Delete ${pendingItemDelete?.kind === "milestone" ? "milestone" : "task"} "${pendingItemDelete?.title || ""}"?`}
        description="This action cannot be undone."
        confirmLabel={pendingItemDelete?.kind === "milestone" ? "Delete Milestone" : "Delete Task"}
        onCancel={() => setPendingItemDelete(null)}
        onConfirm={async () => {
          const target = pendingItemDelete;
          setPendingItemDelete(null);
          if (!target) return;
          if (target.kind === "milestone") await handleDeleteMilestone(target.id);
          else await handleDeleteTask(target.id);
        }}
      />
    </div>
  );
}
