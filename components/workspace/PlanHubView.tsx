"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import {
  CONTINUITY_CATEGORIES,
  type CheckInPreference,
  type ContinuityPlan,
  type ContinuityPlanCategory,
  type ContinuityPlanStatus,
  type ReminderFrequency,
} from "@/lib/workspace/continuity-types";
import {
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  StatusPill,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";
import { PlansJarvisPanel } from "@/components/jarvis/PlansJarvisPanel";

const STATUS_SECTIONS: Array<{
  status: ContinuityPlanStatus;
  label: string;
  emptyHint: string;
}> = [
  {
    status: "active",
    label: "Active Plans",
    emptyHint: "No active plans yet. Create one to keep your next action and context in one place.",
  },
  {
    status: "upcoming",
    label: "Upcoming Plans",
    emptyHint: "No upcoming plans queued.",
  },
  {
    status: "paused",
    label: "Paused Plans",
    emptyHint: "No paused plans.",
  },
  {
    status: "completed",
    label: "Completed Plans",
    emptyHint: "Completed plans will appear here.",
  },
];

const CHECKIN_OPTIONS: Array<{ id: CheckInPreference; label: string }> = [
  { id: "daily", label: "Daily" },
  { id: "every_2_days", label: "Every 2 days" },
  { id: "weekly", label: "Weekly" },
  { id: "as_needed", label: "As needed" },
];

function getCategoryLabel(plan: ContinuityPlan): string {
  if (plan.category === "custom" && plan.customCategoryLabel) {
    return plan.customCategoryLabel;
  }
  return CONTINUITY_CATEGORIES.find((c) => c.id === plan.category)?.label || "Personal";
}

function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function PlanHubView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [plans, setPlans] = useState<ContinuityPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [showArchived, setShowArchived] = useState(false);

  // Reminder Manage Modal (?manageReminders=1)
  const [remindersModalOpen, setRemindersModalOpen] = useState(false);
  const [savingRemId, setSavingRemId] = useState<string | null>(null);

  // Create Plan Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [desiredOutcome, setDesiredOutcome] = useState("");
  const [category, setCategory] = useState<ContinuityPlanCategory>("personal");
  const [customCategoryLabel, setCustomCategoryLabel] = useState("");
  const [initialStatus, setInitialStatus] = useState<"active" | "upcoming">("active");
  const [targetDate, setTargetDate] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [notes, setNotes] = useState("");
  const [milestoneDraft, setMilestoneDraft] = useState("");
  const [milestones, setMilestones] = useState<string[]>([]);
  const [checkInPreference, setCheckInPreference] = useState<CheckInPreference>("every_2_days");
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [inactivityThresholdHours, setInactivityThresholdHours] = useState(48);
  const [reminderFrequency, setReminderFrequency] = useState<ReminderFrequency>("48h");
  const [preferredHourLocal, setPreferredHourLocal] = useState(9);
  const [includeTitleInEmail, setIncludeTitleInEmail] = useState(true);
  const [timezone, setTimezone] = useState("UTC");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  useEffect(() => {
    setTimezone(getBrowserTimezone());
  }, []);

  useEffect(() => {
    if (searchParams?.get("new") === "1") {
      setCreateOpen(true);
    }
    if (searchParams?.get("manageReminders") === "1") {
      setRemindersModalOpen(true);
    }
  }, [searchParams]);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await workspaceRequest<{ plans: ContinuityPlan[] }>("continuity", {
        query: {
          includeArchived: showArchived ? "true" : "false",
        },
      });
      setPlans(res.plans || []);
    } catch (err: any) {
      setError(err?.message || "Could not load your plans.");
    } finally {
      setLoading(false);
    }
  }, [showArchived]);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: plans.length,
      active: 0,
      upcoming: 0,
      paused: 0,
      completed: 0,
      archived: 0,
    };
    for (const p of plans) {
      counts[p.status] = (counts[p.status] || 0) + 1;
    }
    return counts;
  }, [plans]);

  const filteredPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plans.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.desiredOutcome.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.nextAction.toLowerCase().includes(q) ||
        getCategoryLabel(p).toLowerCase().includes(q)
      );
    });
  }, [plans, searchQuery, statusFilter, categoryFilter]);

  const summaryStats = useMemo(() => {
    const activeCount = plans.filter((p) => p.status === "active").length;
    const completedMilestones = plans.reduce(
      (sum, p) => sum + (p.completedMilestoneCount || 0),
      0
    );
    const totalMilestones = plans.reduce((sum, p) => sum + (p.milestoneCount || 0), 0);
    const nextActionsReady = plans.filter(
      (p) => p.status === "active" && p.nextAction && !p.nextActionCompleted
    ).length;
    return { activeCount, completedMilestones, totalMilestones, nextActionsReady };
  }, [plans]);

  const openCreateModal = () => {
    setCreateError("");
    setTitle("");
    setDescription("");
    setDesiredOutcome("");
    setCategory("personal");
    setCustomCategoryLabel("");
    setInitialStatus("active");
    setTargetDate("");
    setNextAction("");
    setNotes("");
    setMilestoneDraft("");
    setMilestones([]);
    setCheckInPreference("every_2_days");
    setRemindersEnabled(false);
    setInactivityThresholdHours(48);
    setReminderFrequency("48h");
    setPreferredHourLocal(9);
    setIncludeTitleInEmail(true);
    setTimezone(getBrowserTimezone());
    setCreateOpen(true);
  };

  const addDraftMilestone = () => {
    const clean = milestoneDraft.trim();
    if (!clean || milestones.length >= 25) return;
    setMilestones((prev) => [...prev, clean]);
    setMilestoneDraft("");
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setCreateError("Please give your plan a name.");
      return;
    }
    setCreating(true);
    setCreateError("");
    try {
      const pendingMilestones = milestoneDraft.trim()
        ? [...milestones, milestoneDraft.trim()]
        : milestones;

      const res = await workspaceRequest<{ plan: ContinuityPlan }>("continuity", {
        method: "POST",
        body: {
          action: "create_plan",
          title: title.trim(),
          description: description.trim(),
          desiredOutcome: desiredOutcome.trim(),
          category,
          customCategoryLabel: category === "custom" ? customCategoryLabel.trim() : "",
          status: initialStatus,
          targetDate: targetDate || null,
          nextAction: nextAction.trim(),
          notes: notes.trim(),
          milestones: pendingMilestones,
          checkInPreference,
          reminderSettings: {
            enabled: remindersEnabled,
            inactivityThresholdHours,
            frequency: reminderFrequency,
            preferredHourLocal,
            timezone,
            includeTitleInEmail,
          },
        },
      });
      setCreateOpen(false);
      if (res.plan?.id) {
        router.push(`/plan/${res.plan.id}`);
      } else {
        await loadPlans();
      }
    } catch (err: any) {
      setCreateError(err?.message || "Could not create plan.");
    } finally {
      setCreating(false);
    }
  };

  const togglePlanReminder = async (plan: ContinuityPlan) => {
    setSavingRemId(plan.id);
    try {
      await workspaceRequest("continuity", {
        method: "POST",
        body: {
          action: "update_plan",
          planId: plan.id,
          reminderSettings: { enabled: !plan.reminderSettings?.enabled },
        },
      });
      await loadPlans();
    } catch (err: any) {
      setError(err?.message || "Could not update reminder setting.");
    } finally {
      setSavingRemId(null);
    }
  };

  const visibleSections = useMemo(() => {
    if (statusFilter !== "all") {
      const found = STATUS_SECTIONS.find((s) => s.status === statusFilter);
      return found
        ? [found]
        : [
            {
              status: statusFilter as ContinuityPlanStatus,
              label: "Archived Plans",
              emptyHint: "No archived plans.",
            },
          ];
    }
    const base = [...STATUS_SECTIONS];
    if (showArchived) {
      base.push({
        status: "archived",
        label: "Archived Plans",
        emptyHint: "No archived plans.",
      });
    }
    return base;
  }, [statusFilter, showArchived]);

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[{ label: "Workspace", href: "/home" }, { label: "My Plans" }]}
        actions={
          <>
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              onClick={() => setRemindersModalOpen(true)}
              aria-label="Reminder Preferences"
              title="Reminder Preferences"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <span className="ws-btn-label">Reminders</span>
            </button>
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              onClick={openCreateModal}
              aria-label="Create Plan"
              title="Create Plan"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span className="ws-btn-label">Create Plan</span>
            </button>
          </>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container">
          <div className="pc-page-header">
            <div>
              <div className="pc-eyebrow">Personal Continuity Engine</div>
              <h1 className="pc-display-title">My Plans</h1>
              <p className="pc-subtitle">
                Never lose the thread. Organize ongoing goals, preserve context across Learning Allied, and resume unfinished work without starting from zero.
              </p>
            </div>
          </div>

          <div style={{ marginBottom: 18 }}>
            <PlansJarvisPanel onPlansMutated={loadPlans} />
          </div>

          {/* Architectural Overview Strip */}
          {!loading && plans.length > 0 && (
            <div className="pc-overview-strip" aria-label="Plan summary">
              <div className="pc-overview-cell">
                <span className="pc-overview-label">Active plans</span>
                <span className="pc-overview-value">{summaryStats.activeCount}</span>
              </div>
              <div className="pc-overview-cell">
                <span className="pc-overview-label">Milestones completed</span>
                <span className="pc-overview-value">
                  {summaryStats.completedMilestones}
                  <span className="pc-overview-sub">/ {summaryStats.totalMilestones}</span>
                </span>
              </div>
              <div className="pc-overview-cell">
                <span className="pc-overview-label">Next actions ready</span>
                <span className="pc-overview-value">{summaryStats.nextActionsReady}</span>
              </div>
            </div>
          )}

          {/* Segmented Status Tabs + Search + Category Filter */}
          <div className="pc-toolbar">
            <div className="pc-seg-tabs" role="tablist" aria-label="Filter plans by status">
              {[
                { id: "all", label: "All" },
                { id: "active", label: "Active" },
                { id: "upcoming", label: "Upcoming" },
                { id: "paused", label: "Paused" },
                { id: "completed", label: "Completed" },
                ...(showArchived ? [{ id: "archived", label: "Archived" }] : []),
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab.id}
                  className={`pc-seg-btn ${statusFilter === tab.id ? "active" : ""}`}
                  onClick={() => setStatusFilter(tab.id)}
                >
                  <span>{tab.label}</span>
                  <span className="pc-seg-count">{statusCounts[tab.id] || 0}</span>
                </button>
              ))}
            </div>

            <div className="pc-toolbar-controls">
              <div className="pc-search-wrap">
                <svg
                  className="pc-search-icon"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.35-4.35" />
                </svg>
                <input
                  type="search"
                  className="ws-input pc-search-input"
                  placeholder="Search plans or next actions…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search plans"
                />
              </div>

              <select
                className="ws-select"
                style={{ width: "auto", minWidth: 140, height: 36, padding: "0 10px" }}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
              >
                <option value="all">All categories</option>
                {CONTINUITY_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>

              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 12.5,
                  color: "var(--text-secondary)",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                />
                Archived
              </label>
            </div>
          </div>

          {error && (
            <div style={{ marginBottom: 18 }}>
              <ErrorBanner message={error} onRetry={loadPlans} />
            </div>
          )}

          {loading ? (
            <LoadingBlock rows={4} />
          ) : plans.length === 0 ? (
            <EmptyState
              icon={
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 11l3 3L22 4" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                </svg>
              }
              title="Start your first continuous plan"
              description="Define your desired outcome, record key decisions, link Research or Chat threads, and keep your exact next action ready for whenever you return."
              action={
                <button
                  type="button"
                  className="ws-btn ws-btn-primary"
                  onClick={openCreateModal}
                >
                  Create your first plan
                </button>
              }
            />
          ) : filteredPlans.length === 0 ? (
            <EmptyState
              title="No matching plans"
              description="Adjust your search term or clear your category and status filters."
              action={
                <button
                  type="button"
                  className="ws-btn"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                    setCategoryFilter("all");
                  }}
                >
                  Reset filters
                </button>
              }
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 30 }}>
              {visibleSections.map((sec) => {
                const sectionPlans = filteredPlans.filter((p) => p.status === sec.status);
                if (sectionPlans.length === 0 && statusFilter === "all") return null;
                return (
                  <section key={sec.status} aria-labelledby={`sec-${sec.status}`}>
                    <div className="pc-section-head">
                      <h2 id={`sec-${sec.status}`} className="pc-section-title">
                        <span>{sec.label}</span>
                        <span className="pc-count-chip">{sectionPlans.length}</span>
                      </h2>
                    </div>

                    {sectionPlans.length === 0 ? (
                      <div
                        className="ws-panel"
                        style={{ padding: "18px 20px", fontSize: 13, color: "var(--text-secondary)" }}
                      >
                        {sec.emptyHint}
                      </div>
                    ) : (
                      <div className="pc-grid">
                        {sectionPlans.map((plan) => (
                          <Link
                            key={plan.id}
                            href={`/plan/${plan.id}`}
                            className="pc-card"
                          >
                            <div className="pc-card-top">
                              <span className="pc-cat-label">{getCategoryLabel(plan)}</span>
                              <StatusPill status={plan.status} />
                            </div>

                            <div>
                              <h3 className="pc-card-title">{plan.title}</h3>
                              {plan.desiredOutcome && (
                                <p className="pc-card-outcome">{plan.desiredOutcome}</p>
                              )}
                            </div>

                            <div className="pc-progress-wrap">
                              <div className="pc-progress-meta">
                                <span>
                                  {plan.milestoneCount > 0
                                    ? `${plan.completedMilestoneCount} of ${plan.milestoneCount} milestones`
                                    : "Progress"}
                                </span>
                                <span>{plan.progressPct}%</span>
                              </div>
                              <div className="pc-progress-track">
                                <div
                                  className={`pc-progress-fill ${plan.progressPct === 100 ? "is-done" : ""}`}
                                  style={{ width: `${plan.progressPct}%` }}
                                />
                              </div>
                            </div>

                            <div className="pc-next-callout">
                              <svg
                                className="pc-next-callout-icon"
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M5 12h14" />
                                <path d="m12 5 7 7-7 7" />
                              </svg>
                              <div style={{ minWidth: 0 }}>
                                <div className="pc-next-callout-label">Next action</div>
                                <div
                                  className={`pc-next-callout-text ${plan.nextAction ? "" : "is-empty"}`}
                                >
                                  {plan.nextAction || "No next action set yet"}
                                </div>
                              </div>
                            </div>

                            <div className="pc-card-foot">
                              <span className="pc-card-foot-left">
                                {plan.lastCompletedMilestoneTitle
                                  ? `Last done: ${plan.lastCompletedMilestoneTitle}`
                                  : plan.targetDate
                                    ? `Target ${plan.targetDate}`
                                    : "No target date"}
                              </span>
                              <span style={{ flexShrink: 0 }}>
                                {formatRelativeDate(plan.updatedAt)}
                              </span>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Create Plan Modal */}
      {createOpen && (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-plan-heading"
          onClick={(e) => {
            if (e.target === e.currentTarget && !creating) setCreateOpen(false);
          }}
        >
          <div className="ws-modal" style={{ maxWidth: 660, maxHeight: "90dvh", overflowY: "auto" }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 18,
                paddingBottom: 14,
                borderBottom: "1px solid var(--border-subtle)",
              }}
            >
              <div>
                <div className="pc-eyebrow" style={{ marginBottom: 3 }}>New Continuity Plan</div>
                <h2 id="create-plan-heading" style={{ margin: 0, fontSize: 19, fontWeight: 700, fontFamily: "var(--font-display)" }}>
                  Create a Plan
                </h2>
              </div>
              <button
                type="button"
                className="ws-btn ws-btn-ghost ws-btn-sm"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
                aria-label="Close modal"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            {createError && (
              <div style={{ marginBottom: 14 }}>
                <ErrorBanner message={createError} />
              </div>
            )}

            <form onSubmit={handleCreatePlan} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="ws-field-group">
                <label className="ws-label" htmlFor="cp-title">
                  Plan name *
                </label>
                <input
                  id="cp-title"
                  className="ws-input"
                  placeholder="e.g., Launch Portfolio v2, Master Organic Chemistry, Write Research Paper"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="ws-field-group">
                <label className="ws-label" htmlFor="cp-outcome">
                  Desired outcome
                </label>
                <input
                  id="cp-outcome"
                  className="ws-input"
                  placeholder="What does finished or successful look like?"
                  value={desiredOutcome}
                  onChange={(e) => setDesiredOutcome(e.target.value)}
                />
              </div>

              <div className="ws-field-group">
                <label className="ws-label" htmlFor="cp-desc">
                  Description
                </label>
                <textarea
                  id="cp-desc"
                  className="ws-textarea"
                  rows={2}
                  style={{ minHeight: 68 }}
                  placeholder="Optional scope, constraints, or why this matters…"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
                <div className="ws-field-group">
                  <label className="ws-label" htmlFor="cp-cat">
                    Category
                  </label>
                  <select
                    id="cp-cat"
                    className="ws-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ContinuityPlanCategory)}
                  >
                    {CONTINUITY_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                {category === "custom" && (
                  <div className="ws-field-group">
                    <label className="ws-label" htmlFor="cp-custom-cat">
                      Custom category
                    </label>
                    <input
                      id="cp-custom-cat"
                      className="ws-input"
                      placeholder="e.g., Health, Language"
                      value={customCategoryLabel}
                      onChange={(e) => setCustomCategoryLabel(e.target.value)}
                    />
                  </div>
                )}

                <div className="ws-field-group">
                  <label className="ws-label" htmlFor="cp-status">
                    Start as
                  </label>
                  <select
                    id="cp-status"
                    className="ws-select"
                    value={initialStatus}
                    onChange={(e) => setInitialStatus(e.target.value as "active" | "upcoming")}
                  >
                    <option value="active">Active</option>
                    <option value="upcoming">Upcoming</option>
                  </select>
                </div>

                <div className="ws-field-group">
                  <label className="ws-label" htmlFor="cp-target">
                    Target date (optional)
                  </label>
                  <input
                    id="cp-target"
                    type="date"
                    className="ws-input"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="ws-field-group">
                <label className="ws-label" htmlFor="cp-next">
                  Next practical action
                </label>
                <input
                  id="cp-next"
                  className="ws-input"
                  placeholder="One concrete step to take next (e.g., Outline section 2)"
                  value={nextAction}
                  onChange={(e) => setNextAction(e.target.value)}
                />
              </div>

              <div className="ws-field-group">
                <label className="ws-label" htmlFor="cp-ms">
                  Milestones (optional)
                </label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    id="cp-ms"
                    className="ws-input"
                    style={{ flex: 1 }}
                    placeholder="Add a milestone and press Enter or Add"
                    value={milestoneDraft}
                    onChange={(e) => setMilestoneDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addDraftMilestone();
                      }
                    }}
                  />
                  <button type="button" className="ws-btn" onClick={addDraftMilestone}>
                    Add
                  </button>
                </div>
                {milestones.length > 0 && (
                  <ul
                    style={{
                      margin: "8px 0 0",
                      padding: 0,
                      listStyle: "none",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    {milestones.map((m, idx) => (
                      <li key={`${m}-${idx}`} className="pc-milestone-row">
                        <span className="pc-milestone-title">{m}</span>
                        <button
                          type="button"
                          className="ws-btn ws-btn-ghost ws-btn-sm"
                          onClick={() =>
                            setMilestones((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="ws-field-group">
                <label className="ws-label" htmlFor="cp-notes">
                  Notes (optional)
                </label>
                <textarea
                  id="cp-notes"
                  className="ws-textarea"
                  rows={2}
                  style={{ minHeight: 68 }}
                  placeholder="Key constraints, references, or starting thoughts…"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="ws-field-group">
                <span className="ws-label">Check-in cadence</span>
                <div className="pc-chip-group">
                  {CHECKIN_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`pc-chip-btn ${checkInPreference === opt.id ? "active" : ""}`}
                      onClick={() => setCheckInPreference(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Opt-in Email Reminders */}
              <div
                className="ws-panel"
                style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12 }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text-primary)" }}>
                      Gentle email reminders
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                      Opt-in only. Sent only when your plan and linked work are inactive.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={remindersEnabled}
                    aria-label="Enable gentle email reminders"
                    className="pc-switch"
                    onClick={() => setRemindersEnabled((v) => !v)}
                  >
                    <span className="pc-switch-thumb" />
                  </button>
                </div>

                {remindersEnabled && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 10, borderTop: "1px solid var(--border-subtle)" }}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                        gap: 10,
                      }}
                    >
                      <div className="ws-field-group">
                        <label className="ws-label" htmlFor="cp-thresh">
                          Inactivity threshold
                        </label>
                        <select
                          id="cp-thresh"
                          className="ws-select"
                          value={inactivityThresholdHours}
                          onChange={(e) => setInactivityThresholdHours(Number(e.target.value))}
                        >
                          <option value={48}>48 hours (default)</option>
                          <option value={72}>72 hours</option>
                          <option value={120}>5 days</option>
                          <option value={168}>7 days</option>
                        </select>
                      </div>
                      <div className="ws-field-group">
                        <label className="ws-label" htmlFor="cp-freq">
                          Frequency
                        </label>
                        <select
                          id="cp-freq"
                          className="ws-select"
                          value={reminderFrequency}
                          onChange={(e) => setReminderFrequency(e.target.value as ReminderFrequency)}
                        >
                          <option value="48h">Up to every 48h</option>
                          <option value="72h">Up to every 72h</option>
                          <option value="weekly">Weekly</option>
                        </select>
                      </div>
                      <div className="ws-field-group">
                        <label className="ws-label" htmlFor="cp-hour">
                          Preferred time
                        </label>
                        <select
                          id="cp-hour"
                          className="ws-select"
                          value={preferredHourLocal}
                          onChange={(e) => setPreferredHourLocal(Number(e.target.value))}
                        >
                          {[7, 8, 9, 10, 12, 15, 18, 20].map((h) => (
                            <option key={h} value={h}>
                              {h <= 12 ? `${h}:00 AM` : `${h - 12}:00 PM`} ({timezone})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-secondary)", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={includeTitleInEmail}
                        onChange={(e) => setIncludeTitleInEmail(e.target.checked)}
                      />
                      Include plan title in email previews (uncheck for discreet reminders)
                    </label>
                  </div>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  className="ws-btn"
                  onClick={() => setCreateOpen(false)}
                  disabled={creating}
                >
                  Cancel
                </button>
                <button type="submit" className="ws-btn ws-btn-primary" disabled={creating}>
                  {creating ? "Creating…" : "Create Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reminder Preferences Quick-Manage Modal */}
      {remindersModalOpen && (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rem-manage-heading"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRemindersModalOpen(false);
          }}
        >
          <div className="ws-modal" style={{ maxWidth: 560, maxHeight: "88dvh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
              <div>
                <div className="pc-eyebrow" style={{ marginBottom: 3 }}>Email Continuity</div>
                <h2 id="rem-manage-heading" style={{ margin: 0, fontSize: 18, fontFamily: "var(--font-display)" }}>
                  Plan Reminder Preferences
                </h2>
              </div>
              <button type="button" className="ws-btn ws-btn-ghost ws-btn-sm" onClick={() => setRemindersModalOpen(false)}>
                Close
              </button>
            </div>
            <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
              Reminders are strictly opt-in, respect quiet hours, and never exceed 1 reminder per plan or 2 emails total per 7 days. You can also manage global email settings in{" "}
              <Link href="/settings" style={{ textDecoration: "underline", color: "var(--text-primary)" }}>
                Settings
              </Link>
              .
            </p>
            {plans.filter((p) => p.status === "active").length === 0 ? (
              <div className="ws-panel" style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                No active plans right now.
              </div>
            ) : (
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 8 }}>
                {plans
                  .filter((p) => p.status === "active")
                  .map((p) => {
                    const enabled = p.reminderSettings?.enabled === true;
                    return (
                      <li key={p.id} className="pc-ref-row">
                        <div style={{ minWidth: 0 }}>
                          <Link
                            href={`/plan/${p.id}`}
                            style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text-primary)" }}
                          >
                            {p.title}
                          </Link>
                          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {enabled
                              ? `Every ${p.reminderSettings.inactivityThresholdHours}h inactive · ${p.reminderSettings.timezone}`
                              : "Reminders off"}
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`Toggle reminders for ${p.title}`}
                          className="pc-switch"
                          disabled={savingRemId === p.id}
                          onClick={() => togglePlanReminder(p)}
                        >
                          <span className="pc-switch-thumb" />
                        </button>
                      </li>
                    );
                  })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
