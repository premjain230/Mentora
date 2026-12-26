"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import {
  CONTINUITY_CATEGORIES,
  type ContinuityPlan,
  type ContinuityPlanCategory,
  type LinkableSourceItem,
  type PlanActivity,
  type PlanContextReference,
  type PlanDecision,
  type PlanMilestone,
  type ReferenceSourceType,
  type ReminderFrequency,
} from "@/lib/workspace/continuity-types";
import {
  ConfirmDialog,
  ErrorBanner,
  LoadingBlock,
  StatusPill,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";
import { PlansJarvisPanel } from "@/components/jarvis/PlansJarvisPanel";

const SOURCE_LABELS: Record<ReferenceSourceType, string> = {
  research: "Research Workspace",
  chat: "General AI Chat",
  library: "Knowledge Library",
  skills: "Courses",
  arena: "Arena",
};

function SourceIcon({ type }: { type: ReferenceSourceType }) {
  if (type === "research") {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.35-4.35" />
      </svg>
    );
  }
  if (type === "chat") {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20.5 12a8.5 8.5 0 0 1-12.3 7.6L3.5 20.5l1-4.3A8.5 8.5 0 1 1 20.5 12z" />
      </svg>
    );
  }
  if (type === "skills") {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m8 7-5 5 5 5" />
        <path d="m16 7 5 5-5 5" />
      </svg>
    );
  }
  if (type === "arena") {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2 4 6v6c0 5.2 3.4 9.7 8 11 4.6-1.3 8-5.8 8-11V6l-8-4z" />
      </svg>
    );
  }
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </svg>
  );
}

function CheckMarkIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function PlanDetailView({ planId }: { planId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const openedAtRef = useRef<number>(Date.now());

  const [plan, setPlan] = useState<ContinuityPlan | null>(null);
  const [milestones, setMilestones] = useState<PlanMilestone[]>([]);
  const [decisions, setDecisions] = useState<PlanDecision[]>([]);
  const [activities, setActivities] = useState<PlanActivity[]>([]);
  const [references, setReferences] = useState<PlanContextReference[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyAction, setBusyAction] = useState("");

  // Resumption banner
  const [resumeDismissed, setResumeDismissed] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false);

  // Inline edits
  const [editingNextAction, setEditingNextAction] = useState(false);
  const [nextActionDraft, setNextActionDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [notesDirty, setNotesDirty] = useState(false);

  // Edit Plan Modal
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editOutcome, setEditOutcome] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editCategory, setEditCategory] = useState<ContinuityPlanCategory>("personal");
  const [editTargetDate, setEditTargetDate] = useState("");

  // Milestone / Decision inputs
  const [newMilestoneTitle, setNewMilestoneTitle] = useState("");
  const [togglingMilestoneIds, setTogglingMilestoneIds] = useState<Record<string, boolean>>({});
  const [newDecisionTitle, setNewDecisionTitle] = useState("");
  const [newDecisionRationale, setNewDecisionRationale] = useState("");

  // Summary edit
  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState("");

  // Link Platform Material Modal
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkSources, setLinkSources] = useState<Record<ReferenceSourceType, LinkableSourceItem[]> | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const [activeLinkTab, setActiveLinkTab] = useState<ReferenceSourceType>("research");

  // Email Preview Modal
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState("plan_inactivity_reminder");
  const [previewData, setPreviewData] = useState<{ subject: string; preheader: string; htmlContent: string } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Delete confirm
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const loadPlan = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await workspaceRequest<{
        plan: ContinuityPlan;
        milestones: PlanMilestone[];
        decisions: PlanDecision[];
        activities: PlanActivity[];
        references: PlanContextReference[];
      }>("continuity", {
        query: { planId },
      });
      setPlan(res.plan);
      setMilestones(res.milestones || []);
      setDecisions(res.decisions || []);
      setActivities(res.activities || []);
      setReferences(res.references || []);
      setNextActionDraft(res.plan.nextAction || "");
      setNotesDraft(res.plan.notes || "");
      setNotesDirty(false);
      setSummaryDraft(res.plan.continuitySummary?.text || "");
    } catch (err: any) {
      setError(err?.message || "Could not load plan.");
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    openedAtRef.current = Date.now();
    void loadPlan();
  }, [loadPlan]);

  const showResumeBriefing = useMemo(() => {
    if (!plan || resumeDismissed) return false;
    if (searchParams?.get("fromReminder") === "1") return true;
    return (plan.hoursSinceActivity ?? 0) >= 24 || plan.status === "paused";
  }, [plan, resumeDismissed, searchParams]);

  const pendingMilestones = useMemo(
    () => milestones.filter((m) => m.status !== "completed"),
    [milestones]
  );
  const completedMilestones = useMemo(
    () => milestones.filter((m) => m.status === "completed"),
    [milestones]
  );

  const runPost = async (actionName: string, payload: Record<string, any>) => {
    setBusyAction(actionName);
    try {
      await workspaceRequest("continuity", {
        method: "POST",
        body: { action: actionName, planId, ...payload },
      });
      await loadPlan();
    } catch (err: any) {
      setError(err?.message || "Action failed.");
    } finally {
      setBusyAction("");
    }
  };

  const handleContinueSession = async () => {
    const elapsed = Math.max(0, Date.now() - openedAtRef.current);
    const lid = searchParams?.get("lid") || undefined;
    setResumeDismissed(true);
    await runPost("record_resumption", {
      timeToResumeMs: elapsed,
      fromReminder: searchParams?.get("fromReminder") === "1",
      reminderLogId: lid,
    });
  };

  const handleToggleMilestone = async (ms: PlanMilestone) => {
    if (togglingMilestoneIds[ms.id]) return;
    const previousStatus = ms.status;
    const nextStatus = previousStatus === "completed" ? "pending" : "completed";
    const lid = searchParams?.get("lid") || undefined;
    setError("");
    setTogglingMilestoneIds((prev) => ({ ...prev, [ms.id]: true }));
    setMilestones((prev) =>
      prev.map((m) => (m.id === ms.id ? { ...m, status: nextStatus } : m))
    );
    try {
      const res = await workspaceRequest<{
        milestone: PlanMilestone;
        stats?: { total: number; doneCount: number; progressPct: number; lastCompletedTitle: string | null };
      }>("continuity", {
        method: "POST",
        body: {
          action: "toggle_milestone",
          planId,
          milestoneId: ms.id,
          status: nextStatus,
          reminderLogId: lid,
        },
      });
      if (res.milestone) {
        setMilestones((prev) => prev.map((m) => (m.id === ms.id ? res.milestone : m)));
      }
      if (res.stats) {
        setPlan((prev) =>
          prev
            ? {
                ...prev,
                milestoneCount: res.stats!.total,
                completedMilestoneCount: res.stats!.doneCount,
                progressPct: res.stats!.progressPct,
                lastCompletedMilestoneTitle: res.stats!.lastCompletedTitle,
              }
            : prev
        );
      }
    } catch (err: any) {
      setMilestones((prev) =>
        prev.map((m) => (m.id === ms.id ? { ...m, status: previousStatus } : m))
      );
      setError(err?.message || "Could not update milestone.");
    } finally {
      setTogglingMilestoneIds((prev) => {
        const next = { ...prev };
        delete next[ms.id];
        return next;
      });
    }
  };

  const handleSaveNextAction = async (e: React.FormEvent) => {
    e.preventDefault();
    await runPost("update_plan", { nextAction: nextActionDraft.trim() });
    setEditingNextAction(false);
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestoneTitle.trim()) return;
    const title = newMilestoneTitle.trim();
    setNewMilestoneTitle("");
    await runPost("add_milestone", { title });
  };

  const handleAddDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDecisionTitle.trim()) return;
    const title = newDecisionTitle.trim();
    const rationale = newDecisionRationale.trim();
    setNewDecisionTitle("");
    setNewDecisionRationale("");
    await runPost("add_decision", { title, rationale });
  };

  const openLinkModal = async () => {
    setLinkModalOpen(true);
    setLinkLoading(true);
    try {
      const res = await workspaceRequest<{
        sources: Record<ReferenceSourceType, LinkableSourceItem[]>;
      }>("continuity", { query: { action: "linkable_sources" } });
      setLinkSources(res.sources);
    } catch (err: any) {
      setError(err?.message || "Could not load workspace items.");
    } finally {
      setLinkLoading(false);
    }
  };

  const loadEmailPreview = async (templateType: string) => {
    setPreviewOpen(true);
    setPreviewTemplate(templateType);
    setPreviewLoading(true);
    try {
      const res = await workspaceRequest<{
        subject: string;
        preheader: string;
        htmlContent: string;
      }>("continuity", {
        query: { action: "preview_email", planId, template: templateType },
      });
      setPreviewData(res);
    } catch (err: any) {
      setError(err?.message || "Could not load email preview.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const openEditModal = () => {
    if (!plan) return;
    setEditTitle(plan.title);
    setEditOutcome(plan.desiredOutcome);
    setEditDesc(plan.description);
    setEditCategory(plan.category);
    setEditTargetDate(plan.targetDate || "");
    setEditOpen(true);
  };

  const handleSaveEditModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim()) return;
    await runPost("update_plan", {
      title: editTitle.trim(),
      desiredOutcome: editOutcome.trim(),
      description: editDesc.trim(),
      category: editCategory,
      targetDate: editTargetDate || null,
    });
    setEditOpen(false);
  };

  const handleDeletePlan = async () => {
    setBusyAction("delete_plan");
    try {
      await workspaceRequest("continuity", {
        method: "POST",
        body: { action: "delete_plan", planId },
      });
      router.push("/plan");
    } catch (err: any) {
      setError(err?.message || "Could not delete plan.");
      setBusyAction("");
    }
  };

  if (loading && !plan) {
    return (
      <div className="ws-shell">
        <WorkspaceTopbar breadcrumbs={[{ label: "My Plans", href: "/plan" }, { label: "Loading…" }]} />
        <div className="ws-scroll">
          <div className="ws-container">
            <LoadingBlock rows={5} />
          </div>
        </div>
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="ws-shell">
        <WorkspaceTopbar breadcrumbs={[{ label: "My Plans", href: "/plan" }, { label: "Not found" }]} />
        <div className="ws-scroll">
          <div className="ws-container">
            <ErrorBanner message={error || "Plan not found."} />
            <div style={{ marginTop: 14 }}>
              <Link href="/plan" className="ws-btn">
                Back to My Plans
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const rs = plan.reminderSettings;
  const catLabel =
    plan.category === "custom" && plan.customCategoryLabel
      ? plan.customCategoryLabel
      : CONTINUITY_CATEGORIES.find((c) => c.id === plan.category)?.label || plan.category;

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Workspace", href: "/home" },
          { label: "My Plans", href: "/plan" },
          { label: plan.title },
        ]}
        actions={
          <>
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              onClick={openEditModal}
              aria-label="Edit Plan"
              title="Edit Plan"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
              <span className="ws-btn-label">Edit</span>
            </button>
            {plan.status === "paused" || plan.status === "upcoming" ? (
              <button
                type="button"
                className="ws-btn ws-btn-primary ws-btn-sm"
                disabled={Boolean(busyAction)}
                onClick={() => runPost("resume_plan", {})}
                aria-label="Resume Plan"
                title="Resume Plan"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="6 3 20 12 6 21 6 3" />
                </svg>
                <span className="ws-btn-label">Resume</span>
              </button>
            ) : plan.status === "active" ? (
              <button
                type="button"
                className="ws-btn ws-btn-sm"
                disabled={Boolean(busyAction)}
                onClick={() => runPost("pause_plan", {})}
                aria-label="Pause Plan"
                title="Pause Plan"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="6" y="4" width="4" height="16" />
                  <rect x="14" y="4" width="4" height="16" />
                </svg>
                <span className="ws-btn-label">Pause</span>
              </button>
            ) : null}
          </>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {error && <ErrorBanner message={error} onRetry={loadPlan} />}

          {/* Welcome Back / Resumption Briefing */}
          {showResumeBriefing && (
            <section className="pc-resume" aria-label="Resume briefing">
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <div className="pc-eyebrow" style={{ marginBottom: 4 }}>Continuity Briefing</div>
                  <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, fontFamily: "var(--font-display)", letterSpacing: "-0.02em" }}>
                    Welcome back. Here is where you left off.
                  </h2>
                </div>
                <button
                  type="button"
                  className="ws-btn ws-btn-ghost ws-btn-sm"
                  onClick={() => setResumeDismissed(true)}
                >
                  Dismiss
                </button>
              </div>

              <div className="pc-resume-grid">
                <div>
                  <div className="pc-eyebrow" style={{ marginBottom: 4 }}>Original objective</div>
                  <div style={{ fontSize: 13, lineHeight: 1.5, color: "var(--text-primary)" }}>
                    {plan.desiredOutcome || plan.description || plan.title}
                  </div>
                </div>
                <div>
                  <div className="pc-eyebrow" style={{ marginBottom: 4 }}>Last completed / activity</div>
                  <div style={{ fontSize: 13, lineHeight: 1.5, color: "var(--text-primary)" }}>
                    {plan.lastCompletedMilestoneTitle
                      ? `Milestone: ${plan.lastCompletedMilestoneTitle}`
                      : plan.effectiveActivitySummary || plan.lastActivitySummary || "No completed items yet"}
                  </div>
                </div>
                <div>
                  <div className="pc-eyebrow" style={{ marginBottom: 4 }}>Outstanding work</div>
                  <div style={{ fontSize: 13, lineHeight: 1.5, color: "var(--text-primary)" }}>
                    {pendingMilestones.length > 0
                      ? `${pendingMilestones.length} milestone${pendingMilestones.length === 1 ? "" : "s"} remaining — next: ${pendingMilestones[0].title}`
                      : "All milestones completed"}
                  </div>
                </div>
                <div>
                  <div className="pc-eyebrow" style={{ marginBottom: 4 }}>Next practical action</div>
                  <div style={{ fontSize: 13, lineHeight: 1.5, color: "var(--text-primary)", fontWeight: 600 }}>
                    {plan.nextAction || "Set your next action below"}
                  </div>
                </div>
              </div>

              {decisions.length > 0 && (
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginBottom: 14 }}>
                  <strong style={{ color: "var(--text-primary)" }}>Recent decision:</strong> {decisions[0].title}
                  {decisions[0].rationale ? ` — ${decisions[0].rationale}` : ""}
                </div>
              )}

              {references.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
                  {references.slice(0, 3).map((r) => (
                    <Link key={r.id} href={r.href} className="ws-pill" style={{ textDecoration: "none" }}>
                      <SourceIcon type={r.sourceType} />
                      <span>{r.title}</span>
                    </Link>
                  ))}
                </div>
              )}

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                <button
                  type="button"
                  className="ws-btn ws-btn-primary ws-btn-sm"
                  onClick={handleContinueSession}
                  disabled={busyAction === "record_resumption"}
                >
                  Continue
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => setEditingNextAction(true)}
                >
                  Change next action
                </button>
                <a href="#activity-history" className="ws-btn ws-btn-sm">
                  Review previous activity
                </a>
                {plan.status === "active" && (
                  <button
                    type="button"
                    className="ws-btn ws-btn-sm"
                    onClick={() => runPost("pause_plan", {})}
                  >
                    Pause plan
                  </button>
                )}

                {!feedbackSent && (
                  <div
                    style={{
                      marginLeft: "auto",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 12,
                      color: "var(--text-muted)",
                    }}
                  >
                    <span>Helpful briefing?</span>
                    <button
                      type="button"
                      className="ws-btn ws-btn-ghost ws-btn-sm"
                      onClick={() => {
                        setFeedbackSent(true);
                        void runPost("usefulness_feedback", { score: 5 });
                      }}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      className="ws-btn ws-btn-ghost ws-btn-sm"
                      onClick={() => {
                        setFeedbackSent(true);
                        void runPost("usefulness_feedback", { score: 2 });
                      }}
                    >
                      Not really
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Plan Header & Overview */}
          <section className="pc-detail-header">
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <StatusPill status={plan.status} />
              <span className="pc-cat-label">{catLabel}</span>
              {plan.targetDate && (
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  · Target {plan.targetDate}
                </span>
              )}
              <span style={{ fontSize: 12, color: "var(--text-muted)", marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>
                Updated {formatRelativeDate(plan.effectiveLastActivityAt || plan.updatedAt)}
              </span>
            </div>

            <h1 className="pc-display-title" style={{ marginBottom: 8 }}>{plan.title}</h1>
            {plan.desiredOutcome && (
              <p style={{ margin: "0 0 8px", fontSize: 14.5, color: "var(--text-primary)", fontWeight: 500, lineHeight: 1.5 }}>
                {plan.desiredOutcome}
              </p>
            )}
            {plan.description && (
              <p style={{ margin: "0 0 14px", fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.6, maxWidth: "72ch" }}>
                {plan.description}
              </p>
            )}

            <div className="pc-progress-wrap" style={{ marginTop: 12 }}>
              <div className="pc-progress-meta">
                <span>
                  {completedMilestones.length} of {milestones.length} milestones completed
                </span>
                <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{plan.progressPct}%</span>
              </div>
              <div className="pc-progress-track" style={{ height: 6 }}>
                <div
                  className={`pc-progress-fill ${plan.progressPct === 100 ? "is-done" : ""}`}
                  style={{ width: `${plan.progressPct}%` }}
                />
              </div>
            </div>

            <div className="pc-detail-actions-bar">
              <button type="button" className="ws-btn ws-btn-sm" onClick={openEditModal}>
                Edit details
              </button>
              {plan.status === "paused" || plan.status === "upcoming" ? (
                <button
                  type="button"
                  className="ws-btn ws-btn-primary ws-btn-sm"
                  disabled={Boolean(busyAction)}
                  onClick={() => runPost("resume_plan", {})}
                >
                  Resume plan
                </button>
              ) : plan.status === "active" ? (
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  disabled={Boolean(busyAction)}
                  onClick={() => runPost("pause_plan", {})}
                >
                  Pause
                </button>
              ) : null}
              {plan.status !== "completed" && (
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  disabled={Boolean(busyAction)}
                  onClick={() => runPost("complete_plan", {})}
                >
                  Mark completed
                </button>
              )}
              {plan.status !== "archived" ? (
                <button
                  type="button"
                  className="ws-btn ws-btn-ghost ws-btn-sm"
                  disabled={Boolean(busyAction)}
                  onClick={() => runPost("archive_plan", {})}
                >
                  Archive
                </button>
              ) : (
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  disabled={Boolean(busyAction)}
                  onClick={() => runPost("activate_plan", {})}
                >
                  Restore plan
                </button>
              )}
            </div>
          </section>

          {/* Obvious Next Action Focus Card */}
          <section className="pc-next-focus">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 10,
              }}
            >
              <div className="pc-eyebrow" style={{ margin: 0 }}>Next Practical Action</div>
              {!editingNextAction && (
                <button
                  type="button"
                  className="ws-btn ws-btn-ghost ws-btn-sm"
                  onClick={() => {
                    setNextActionDraft(plan.nextAction || "");
                    setEditingNextAction(true);
                  }}
                >
                  Change
                </button>
              )}
            </div>

            {editingNextAction ? (
              <form onSubmit={handleSaveNextAction} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <input
                  className="ws-input"
                  style={{ flex: "1 1 260px" }}
                  placeholder="What is the single next step?"
                  value={nextActionDraft}
                  onChange={(e) => setNextActionDraft(e.target.value)}
                  autoFocus
                />
                <button type="submit" className="ws-btn ws-btn-primary ws-btn-sm" disabled={Boolean(busyAction)}>
                  Save
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => setEditingNextAction(false)}
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={plan.nextActionCompleted}
                  aria-label="Mark next action complete"
                  disabled={!plan.nextAction || Boolean(busyAction)}
                  className={`pc-check-btn ${plan.nextActionCompleted ? "is-checked" : ""}`}
                  onClick={() =>
                    runPost("update_plan", { nextActionCompleted: !plan.nextActionCompleted })
                  }
                >
                  {plan.nextActionCompleted && <CheckMarkIcon />}
                </button>
                <span
                  style={{
                    fontSize: 15.5,
                    fontWeight: 500,
                    lineHeight: 1.45,
                    textDecoration: plan.nextActionCompleted ? "line-through" : "none",
                    color: plan.nextAction
                      ? plan.nextActionCompleted
                        ? "var(--text-muted)"
                        : "var(--text-primary)"
                      : "var(--text-muted)",
                  }}
                >
                  {plan.nextAction || "No next action defined yet. Click Change to set one."}
                </span>
              </div>
            )}
          </section>

          {/* 2-Column Workspace Grid */}
          <PlansJarvisPanel planId={plan.id} planTitle={plan.title} onPlansMutated={loadPlan} />

          <div className="pc-detail-grid">
            {/* Left Column */}
            <div className="pc-col">
              {/* Milestones */}
              <section className="ws-panel">
                <div className="pc-section-head">
                  <h2 className="pc-section-title">
                    <span>Milestones</span>
                    <span className="pc-count-chip">
                      {completedMilestones.length}/{milestones.length}
                    </span>
                  </h2>
                </div>

                {milestones.length === 0 ? (
                  <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)" }}>
                    Break your plan into clear, verifiable checkpoints.
                  </p>
                ) : (
                  <ul
                    style={{
                      margin: "0 0 14px",
                      padding: 0,
                      listStyle: "none",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    {milestones.map((ms) => {
                      const done = ms.status === "completed";
                      return (
                        <li key={ms.id} className={`pc-milestone-row ${done ? "is-done" : ""}`}>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={done}
                            aria-label={`Toggle milestone ${ms.title}`}
                            disabled={Boolean(busyAction) || Boolean(togglingMilestoneIds[ms.id])}
                            className={`pc-check-btn ${done ? "is-checked" : ""}`}
                            onClick={() => handleToggleMilestone(ms)}
                          >
                            {done && <CheckMarkIcon />}
                          </button>
                          <span className="pc-milestone-title">{ms.title}</span>
                          <button
                            type="button"
                            className="ws-btn ws-btn-ghost ws-btn-sm"
                            onClick={() => runPost("delete_milestone", { milestoneId: ms.id })}
                            aria-label={`Delete milestone ${ms.title}`}
                          >
                            Remove
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <form onSubmit={handleAddMilestone} style={{ display: "flex", gap: 8 }}>
                  <input
                    className="ws-input"
                    style={{ flex: 1 }}
                    placeholder="Add a milestone…"
                    value={newMilestoneTitle}
                    onChange={(e) => setNewMilestoneTitle(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="ws-btn ws-btn-sm"
                    disabled={!newMilestoneTitle.trim() || Boolean(busyAction)}
                  >
                    Add
                  </button>
                </form>
              </section>

              {/* Continuity Summary */}
              <section className="ws-panel">
                <div className="pc-section-head">
                  <h2 className="pc-section-title">Continuity Summary</h2>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="ws-btn ws-btn-sm"
                      disabled={Boolean(busyAction)}
                      onClick={() => runPost("generate_summary", { useAi: true })}
                    >
                      {busyAction === "generate_summary" ? "Refreshing…" : "Refresh AI"}
                    </button>
                    <button
                      type="button"
                      className="ws-btn ws-btn-ghost ws-btn-sm"
                      onClick={() => {
                        setSummaryDraft(plan.continuitySummary?.text || "");
                        setEditingSummary((v) => !v);
                      }}
                    >
                      {editingSummary ? "Cancel" : "Edit"}
                    </button>
                  </div>
                </div>

                {editingSummary ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <textarea
                      className="ws-textarea"
                      rows={4}
                      value={summaryDraft}
                      onChange={(e) => setSummaryDraft(e.target.value)}
                    />
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                      <button
                        type="button"
                        className="ws-btn ws-btn-primary ws-btn-sm"
                        disabled={Boolean(busyAction)}
                        onClick={async () => {
                          await runPost("save_summary", { text: summaryDraft });
                          setEditingSummary(false);
                        }}
                      >
                        Save Summary
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65, color: "var(--text-primary)" }}>
                      {plan.continuitySummary?.text || "No summary generated yet."}
                    </p>

                    {plan.continuitySummary?.confirmedFacts &&
                      plan.continuitySummary.confirmedFacts.length > 0 && (
                        <div style={{ padding: "10px 12px", borderRadius: 10, background: "var(--bg-input)", border: "1px solid var(--border-subtle)" }}>
                          <div className="pc-eyebrow" style={{ marginBottom: 6 }}>Confirmed facts</div>
                          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                            {plan.continuitySummary.confirmedFacts.map((f, idx) => (
                              <li key={idx}>{f}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                    {plan.continuitySummary?.aiSuggestions &&
                      plan.continuitySummary.aiSuggestions.length > 0 && (
                        <div style={{ padding: "10px 12px", borderRadius: 10, background: "var(--bg-input)", border: "1px solid var(--border-subtle)" }}>
                          <div className="pc-eyebrow" style={{ marginBottom: 6 }}>AI suggestions (optional)</div>
                          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                            {plan.continuitySummary.aiSuggestions.map((s, idx) => (
                              <li key={idx}>{s}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>
                )}
              </section>

              {/* Notes */}
              <section className="ws-panel">
                <div className="pc-section-head">
                  <h2 className="pc-section-title">Notes</h2>
                  {notesDirty && (
                    <button
                      type="button"
                      className="ws-btn ws-btn-primary ws-btn-sm"
                      disabled={Boolean(busyAction)}
                      onClick={() => runPost("update_plan", { notes: notesDraft })}
                    >
                      Save notes
                    </button>
                  )}
                </div>
                <textarea
                  className="ws-textarea"
                  rows={5}
                  placeholder="Keep working notes, constraints, or reference ideas here…"
                  value={notesDraft}
                  onChange={(e) => {
                    setNotesDraft(e.target.value);
                    setNotesDirty(true);
                  }}
                />
              </section>
            </div>

            {/* Right Column */}
            <div className="pc-col">
              {/* Linked Material */}
              <section className="ws-panel">
                <div className="pc-section-head">
                  <h2 className="pc-section-title">Linked Material</h2>
                  <button type="button" className="ws-btn ws-btn-sm" onClick={openLinkModal}>
                    Attach item
                  </button>
                </div>

                {references.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                    Connect relevant Research projects, AI Chats, Library resources, Skills paths, or Arena subjects so your work stays connected.
                  </p>
                ) : (
                  <ul
                    style={{
                      margin: 0,
                      padding: 0,
                      listStyle: "none",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    {references.map((ref) => (
                      <li key={ref.id} className="pc-ref-row">
                        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0 }}>
                          <span style={{ color: "var(--text-muted)", marginTop: 2, flexShrink: 0 }}>
                            <SourceIcon type={ref.sourceType} />
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div className="pc-eyebrow" style={{ marginBottom: 2 }}>
                              {SOURCE_LABELS[ref.sourceType] || ref.sourceType}
                            </div>
                            <Link
                              href={ref.href}
                              style={{
                                fontSize: 13.5,
                                fontWeight: 600,
                                color: "var(--text-primary)",
                                textDecoration: "none",
                                display: "block",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {ref.title}
                            </Link>
                            {ref.subtitle && (
                              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 1 }}>
                                {ref.subtitle}
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="ws-btn ws-btn-ghost ws-btn-sm"
                          onClick={() => runPost("detach_reference", { referenceId: ref.id })}
                        >
                          Unlink
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Important Decisions */}
              <section className="ws-panel">
                <div className="pc-section-head">
                  <h2 className="pc-section-title">Important Decisions</h2>
                </div>

                {decisions.length > 0 && (
                  <ul
                    style={{
                      margin: "0 0 14px",
                      padding: 0,
                      listStyle: "none",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    {decisions.map((d) => (
                      <li key={d.id} className="pc-ref-row" style={{ alignItems: "flex-start" }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--text-primary)" }}>{d.title}</div>
                          {d.rationale && (
                            <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 3, lineHeight: 1.45 }}>
                              {d.rationale}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          className="ws-btn ws-btn-ghost ws-btn-sm"
                          onClick={() => runPost("delete_decision", { decisionId: d.id })}
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <form onSubmit={handleAddDecision} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <input
                    className="ws-input"
                    placeholder="Record a key decision…"
                    value={newDecisionTitle}
                    onChange={(e) => setNewDecisionTitle(e.target.value)}
                  />
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      className="ws-input"
                      style={{ flex: 1 }}
                      placeholder="Optional rationale / why…"
                      value={newDecisionRationale}
                      onChange={(e) => setNewDecisionRationale(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="ws-btn ws-btn-sm"
                      disabled={!newDecisionTitle.trim() || Boolean(busyAction)}
                    >
                      Save
                    </button>
                  </div>
                </form>
              </section>

              {/* Email Reminder Preferences */}
              <section className="ws-panel">
                <div className="pc-section-head">
                  <h2 className="pc-section-title">Email Reminders</h2>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rs.enabled}
                    aria-label="Toggle email reminders for this plan"
                    className="pc-switch"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runPost("update_plan", {
                        reminderSettings: { enabled: !rs.enabled },
                      })
                    }
                  >
                    <span className="pc-switch-thumb" />
                  </button>
                </div>

                <p style={{ margin: "0 0 12px", fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                  Opt-in only. Sent only to verified email addresses when both this plan and linked Learning Allied work have been inactive past your threshold.
                </p>

                {rs.enabled && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                      <div className="ws-field-group">
                        <label className="ws-label" htmlFor="rem-thresh">
                          Inactivity threshold
                        </label>
                        <select
                          id="rem-thresh"
                          className="ws-select"
                          value={rs.inactivityThresholdHours}
                          onChange={(e) =>
                            runPost("update_plan", {
                              reminderSettings: {
                                inactivityThresholdHours: Number(e.target.value),
                              },
                            })
                          }
                        >
                          <option value={48}>48 hours</option>
                          <option value={72}>72 hours</option>
                          <option value={120}>5 days</option>
                          <option value={168}>7 days</option>
                        </select>
                      </div>
                      <div className="ws-field-group">
                        <label className="ws-label" htmlFor="rem-freq">
                          Frequency
                        </label>
                        <select
                          id="rem-freq"
                          className="ws-select"
                          value={rs.frequency}
                          onChange={(e) =>
                            runPost("update_plan", {
                              reminderSettings: {
                                frequency: e.target.value as ReminderFrequency,
                              },
                            })
                          }
                        >
                          <option value="48h">Every 48h</option>
                          <option value="72h">Every 72h</option>
                          <option value="weekly">Weekly</option>
                        </select>
                      </div>
                    </div>

                    <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-secondary)", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={rs.includeTitleInEmail !== false}
                        onChange={(e) =>
                          runPost("update_plan", {
                            reminderSettings: { includeTitleInEmail: e.target.checked },
                          })
                        }
                      />
                      Show plan title in email subject &amp; body
                    </label>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm"
                        onClick={() => runPost("snooze_reminders", { hours: 72 })}
                      >
                        Snooze 3 days
                      </button>
                      <button
                        type="button"
                        className="ws-btn ws-btn-ghost ws-btn-sm"
                        onClick={() => loadEmailPreview("plan_inactivity_reminder")}
                      >
                        Preview email
                      </button>
                      {rs.snoozedUntil && new Date(rs.snoozedUntil).getTime() > Date.now() && (
                        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                          Snoozed until {new Date(rs.snoozedUntil).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {!rs.enabled && (
                  <button
                    type="button"
                    className="ws-btn ws-btn-ghost ws-btn-sm"
                    onClick={() => loadEmailPreview("plan_inactivity_reminder")}
                  >
                    Preview reminder email design
                  </button>
                )}
              </section>

              {/* Progress History Timeline */}
              <section id="activity-history" className="ws-panel">
                <div className="pc-section-head">
                  <h2 className="pc-section-title">Progress History</h2>
                </div>

                {activities.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
                    No activity logged yet.
                  </p>
                ) : (
                  <ul className="pc-timeline">
                    {activities.slice(0, 15).map((act) => (
                      <li key={act.id} className="pc-timeline-item">
                        <span style={{ color: "var(--text-primary)" }}>{act.summary}</span>
                        <span style={{ color: "var(--text-muted)", flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                          {formatRelativeDate(act.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--border-subtle)" }}>
                  <button
                    type="button"
                    className="ws-btn ws-btn-danger ws-btn-sm"
                    onClick={() => setDeleteConfirmOpen(true)}
                  >
                    Delete Plan
                  </button>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>

      {/* Edit Plan Modal */}
      {editOpen && (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditOpen(false);
          }}
        >
          <div className="ws-modal" style={{ maxWidth: 540 }}>
            <h3 style={{ margin: "0 0 14px", fontSize: 17, fontFamily: "var(--font-display)" }}>Edit Plan</h3>
            <form onSubmit={handleSaveEditModal} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="ws-field-group">
                <label className="ws-label" htmlFor="ep-title">Plan name</label>
                <input
                  id="ep-title"
                  className="ws-input"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                />
              </div>
              <div className="ws-field-group">
                <label className="ws-label" htmlFor="ep-outcome">Desired outcome</label>
                <input
                  id="ep-outcome"
                  className="ws-input"
                  value={editOutcome}
                  onChange={(e) => setEditOutcome(e.target.value)}
                />
              </div>
              <div className="ws-field-group">
                <label className="ws-label" htmlFor="ep-desc">Description</label>
                <textarea
                  id="ep-desc"
                  className="ws-textarea"
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="ws-field-group">
                  <label className="ws-label" htmlFor="ep-cat">Category</label>
                  <select
                    id="ep-cat"
                    className="ws-select"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as ContinuityPlanCategory)}
                  >
                    {CONTINUITY_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div className="ws-field-group">
                  <label className="ws-label" htmlFor="ep-date">Target date</label>
                  <input
                    id="ep-date"
                    type="date"
                    className="ws-input"
                    value={editTargetDate}
                    onChange={(e) => setEditTargetDate(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
                <button type="button" className="ws-btn" onClick={() => setEditOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="ws-btn ws-btn-primary" disabled={Boolean(busyAction)}>
                  Save changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Attach Workspace Material Modal */}
      {linkModalOpen && (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLinkModalOpen(false);
          }}
        >
          <div className="ws-modal" style={{ maxWidth: 620, maxHeight: "86dvh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontFamily: "var(--font-display)" }}>Attach Learning Allied Material</h3>
              <button type="button" className="ws-btn ws-btn-ghost ws-btn-sm" onClick={() => setLinkModalOpen(false)}>
                Close
              </button>
            </div>
            <div className="pc-chip-group" style={{ marginBottom: 14 }}>
              {(Object.keys(SOURCE_LABELS) as ReferenceSourceType[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`pc-chip-btn ${activeLinkTab === st ? "active" : ""}`}
                  onClick={() => setActiveLinkTab(st)}
                >
                  {SOURCE_LABELS[st]}
                </button>
              ))}
            </div>
            {linkLoading ? (
              <LoadingBlock rows={3} />
            ) : !linkSources || (linkSources[activeLinkTab] || []).length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                No items found in {SOURCE_LABELS[activeLinkTab]} yet.
              </p>
            ) : (
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 8 }}>
                {linkSources[activeLinkTab].map((item) => {
                  const alreadyAttached = references.some(
                    (r) => r.sourceType === item.sourceType && r.sourceId === item.sourceId
                  );
                  return (
                    <li key={`${item.sourceType}-${item.sourceId}`} className="pc-ref-row">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--text-primary)" }}>{item.title}</div>
                        <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{item.subtitle}</div>
                      </div>
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm"
                        disabled={alreadyAttached || Boolean(busyAction)}
                        onClick={async () => {
                          await runPost("attach_reference", {
                            sourceType: item.sourceType,
                            sourceId: item.sourceId,
                            title: item.title,
                            subtitle: item.subtitle,
                            href: item.href,
                          });
                        }}
                      >
                        {alreadyAttached ? "Attached" : "Attach"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Email Template Preview Modal */}
      {previewOpen && (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewOpen(false);
          }}
        >
          <div className="ws-modal" style={{ maxWidth: 680, maxHeight: "90dvh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div>
                <div className="pc-eyebrow" style={{ marginBottom: 2 }}>Learning Allied Email Design System</div>
                <h3 style={{ margin: 0, fontSize: 17, fontFamily: "var(--font-display)" }}>Email Template Preview</h3>
              </div>
              <button type="button" className="ws-btn ws-btn-ghost ws-btn-sm" onClick={() => setPreviewOpen(false)}>
                Close
              </button>
            </div>

            <div className="pc-chip-group" style={{ marginBottom: 14 }}>
              {[
                { id: "plan_inactivity_reminder", label: "A. Inactivity" },
                { id: "weekly_progress_digest", label: "B. Weekly Digest" },
                { id: "milestone_completed_ack", label: "C. Milestone" },
                { id: "upcoming_deadline_reminder", label: "D. Deadline" },
                { id: "project_continuation_reminder", label: "E. Continuation" },
                { id: "plan_setup_welcome", label: "F. Welcome" },
                { id: "plan_resumption_confirmation", label: "G. Resumed" },
              ].map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className={`pc-chip-btn ${previewTemplate === tpl.id ? "active" : ""}`}
                  onClick={() => loadEmailPreview(tpl.id)}
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            {previewLoading ? (
              <LoadingBlock rows={3} />
            ) : previewData ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="ws-panel" style={{ padding: "10px 14px", fontSize: 12.5 }}>
                  <div><strong>Subject:</strong> {previewData.subject}</div>
                  <div style={{ color: "var(--text-secondary)", marginTop: 3 }}>
                    <strong>Preview:</strong> {previewData.preheader}
                  </div>
                </div>
                <iframe
                  title="Email template preview"
                  srcDoc={previewData.htmlContent}
                  sandbox=""
                  style={{
                    width: "100%",
                    height: 440,
                    border: "1px solid var(--border)",
                    borderRadius: 12,
                    background: "#f7f7f8",
                  }}
                />
              </div>
            ) : null}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete this plan?"
        description="This permanently removes the plan and its milestones. Linked Research, Chats, Library items, and Skills progress remain intact."
        confirmLabel="Delete Plan"
        busy={busyAction === "delete_plan"}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDeletePlan}
      />
    </div>
  );
}
