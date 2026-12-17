"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import {
  PLAN_CATEGORY_REGISTRY,
  PLAN_TYPES_LIST,
  getPlanTypeDefinition,
  type PlanCategoryId,
  type PlanTypeId,
  type PlanningProject,
  type ProjectStatus,
} from "@/lib/workspace/types";
import {
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  StatusPill,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";

export function PlanningListView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [plans, setPlans] = useState<PlanningProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // New Plan Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [objective, setObjective] = useState("");
  const [overview, setOverview] = useState("");
  const [description, setDescription] = useState("");
  const [planType, setPlanType] = useState<PlanTypeId>("roadmap");
  const [category, setCategory] = useState<PlanCategoryId>("professional");
  const [timeframe, setTimeframe] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [projectInstructions, setProjectInstructions] = useState("");
  const [autoGenerate, setAutoGenerate] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createStatusText, setCreateStatusText] = useState("");
  const [createError, setCreateError] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await workspaceRequest<{ plans: PlanningProject[] }>("planning", {
        query: {
          includeArchived: statusFilter === "archived" ? "true" : "false",
          status: statusFilter !== "all" ? statusFilter : undefined,
          planType: typeFilter !== "all" ? typeFilter : undefined,
          category: categoryFilter !== "all" ? categoryFilter : undefined,
        },
      });
      setPlans(res.plans || []);
    } catch (err: any) {
      setError(err?.message || "Could not load plans.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, categoryFilter]);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  useEffect(() => {
    if (searchParams?.get("new") === "1") {
      const seed = searchParams.get("seed") || "";
      setCreateOpen(true);
      setIdempotencyKey(`plan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
      if (seed) {
        setName(seed.slice(0, 80));
        setObjective(seed);
      }
    }
  }, [searchParams]);

  const openCreateModal = () => {
    setCreateError("");
    setName("");
    setObjective("");
    setOverview("");
    setDescription("");
    setTimeframe("");
    setTargetDate("");
    setProjectInstructions("");
    setIdempotencyKey(`plan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setCreateError("Plan name is required.");
      return;
    }
    setCreating(true);
    setCreateError("");
    setCreateStatusText("Creating plan…");
    try {
      const created = await workspaceRequest<{ plan: PlanningProject }>("planning", {
        method: "POST",
        body: {
          action: "create_plan",
          name: name.trim(),
          objective: objective.trim(),
          overview: overview.trim(),
          description: description.trim(),
          planType,
          category,
          timeframe: timeframe.trim() || undefined,
          targetDate: targetDate || undefined,
          projectInstructions: projectInstructions.trim(),
          idempotencyKey,
        },
      });

      if (autoGenerate) {
        setCreateStatusText(`Generating structured ${getPlanTypeDefinition(planType).label}…`);
        try {
          await workspaceRequest("planning", {
            method: "POST",
            body: {
              action: "generate_ai_plan",
              planId: created.plan.id,
            },
          });
        } catch (genErr: any) {
          // Plan is created safely; let user retry generation inside workspace
          console.warn("Initial plan generation warning:", genErr?.message);
        }
      }

      setCreateOpen(false);
      router.push(`/planning/${created.plan.id}`);
    } catch (err: any) {
      setCreateError(err?.message || "Could not create plan.");
    } finally {
      setCreating(false);
      setCreateStatusText("");
    }
  };

  const selectedTypeDef = getPlanTypeDefinition(planType);

  const filtered = plans.filter((p) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.objective.toLowerCase().includes(q) ||
      p.overview.toLowerCase().includes(q)
    );
  });

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Dashboard", href: "/home" },
          { label: "Planning" },
        ]}
        actions={
          <button
            type="button"
            className="ws-btn ws-btn-primary ws-btn-sm"
            onClick={openCreateModal}
            aria-label="New Plan"
            title="New Plan"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span className="ws-btn-label">New Plan</span>
          </button>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div className="ws-page-head" style={{ marginBottom: 0 }}>
            <div>
              <h1 className="ws-h1">Planning Workspace</h1>
              <p className="ws-subtitle">
                Build roadmaps, goal plans, schedules, strategies, and task plans with structured milestones and reviewable AI adjustments.
              </p>
            </div>
            <button
              type="button"
              className="ws-btn ws-btn-primary"
              onClick={openCreateModal}
            >
              + New Plan
            </button>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <input
              type="search"
              className="ws-input"
              style={{ flex: "1 1 220px", maxWidth: 300 }}
              placeholder="Search plans…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search plans"
            />
            <select
              className="ws-select"
              style={{ width: 170 }}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by plan type"
            >
              <option value="all">All Plan Types</option>
              {PLAN_TYPES_LIST.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.label}
                </option>
              ))}
            </select>
            <select
              className="ws-select"
              style={{ width: 160 }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
            >
              <option value="all">All Categories</option>
              {PLAN_CATEGORY_REGISTRY.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
            <select
              className="ws-select"
              style={{ width: 150 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="all">Active &amp; Open</option>
              {(["active", "paused", "completed", "archived"] as ProjectStatus[]).map((st) => (
                <option key={st} value={st}>
                  {st.charAt(0).toUpperCase() + st.slice(1)}
                </option>
              ))}
            </select>
          </div>

          {error ? <ErrorBanner message={error} onRetry={loadPlans} /> : null}

          {loading ? (
            <LoadingBlock rows={3} />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No plans found"
              description="Create a structured Roadmap, Goal Plan, Schedule, Project Plan, Strategy, or Task Plan tailored to your goals."
              action={
                <button type="button" className="ws-btn ws-btn-primary" onClick={openCreateModal}>
                  + New Plan
                </button>
              }
            />
          ) : (
            <div className="ws-grid-2">
              {filtered.map((plan) => (
                <Link
                  key={plan.id}
                  href={`/planning/${plan.id}`}
                  className="ws-panel-interactive"
                  style={{ display: "flex", flexDirection: "column", gap: 10 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                    <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{plan.name}</h2>
                    <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                      <span className="ws-pill">{getPlanTypeDefinition(plan.planType).label}</span>
                      <StatusPill status={plan.status} />
                    </div>
                  </div>

                  {plan.objective ? (
                    <p style={{ margin: 0, fontSize: 13, color: "var(--text-primary)", fontWeight: 500 }}>
                      {plan.objective}
                    </p>
                  ) : null}

                  {plan.overview || plan.description ? (
                    <p
                      style={{
                        margin: 0,
                        fontSize: 12.5,
                        color: "var(--text-secondary)",
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                      }}
                    >
                      {plan.overview || plan.description}
                    </p>
                  ) : null}

                  <div className="ws-progress-track">
                    <div className="ws-progress-fill" style={{ width: `${plan.progressPct}%` }} />
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--text-muted)" }}>
                    <span>
                      {plan.category} · {plan.completedTaskCount}/{plan.taskCount} tasks ({plan.progressPct}%)
                    </span>
                    <span>{formatRelativeDate(plan.updatedAt)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* New Plan Creation Modal */}
      {createOpen ? (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-plan-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !creating) setCreateOpen(false);
          }}
        >
          <div className="ws-modal">
            <h2 id="new-plan-title" style={{ margin: "0 0 4px", fontSize: 18 }}>
              New Plan
            </h2>
            <p style={{ margin: "0 0 16px", fontSize: 12.5, color: "var(--text-secondary)" }}>
              Choose a plan type and category. The AI shapes phases, schedules, or strategic pillars specifically for the plan type selected.
            </p>

            {createError ? (
              <div style={{ marginBottom: 14 }}>
                <ErrorBanner message={createError} />
              </div>
            ) : null}

            <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
              <div className="ws-field-group">
                <label className="ws-label" htmlFor="plan-name">
                  1. Plan Name *
                </label>
                <input
                  id="plan-name"
                  className="ws-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Q2 Product Launch Roadmap or 6-Month Neuroscience Mastery"
                  required
                />
              </div>

              <div className="ws-grid-2">
                <div className="ws-field-group">
                  <label className="ws-label" htmlFor="plan-type">
                    2. Plan Type
                  </label>
                  <select
                    id="plan-type"
                    className="ws-select"
                    value={planType}
                    onChange={(e) => setPlanType(e.target.value)}
                  >
                    {PLAN_TYPES_LIST.map((pt) => (
                      <option key={pt.id} value={pt.id}>
                        {pt.label}
                      </option>
                    ))}
                  </select>
                  <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                    {selectedTypeDef.shortDesc}
                  </span>
                </div>

                <div className="ws-field-group">
                  <label className="ws-label" htmlFor="plan-cat">
                    3. Plan Category
                  </label>
                  <select
                    id="plan-cat"
                    className="ws-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {PLAN_CATEGORY_REGISTRY.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="ws-field-group">
                <label className="ws-label" htmlFor="plan-obj">
                  4. What is this plan about? (Objective)
                </label>
                <input
                  id="plan-obj"
                  className="ws-input"
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                  placeholder="What concrete outcome should this plan achieve?"
                />
              </div>

              <details style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "10px 12px" }}>
                <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)" }}>
                  Advanced options (Overview, Dates, Context &amp; AI Instructions)
                </summary>
                <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 12 }}>
                  <div className="ws-field-group">
                    <label className="ws-label" htmlFor="plan-overview">
                      Short Overview
                    </label>
                    <input
                      id="plan-overview"
                      className="ws-input"
                      value={overview}
                      onChange={(e) => setOverview(e.target.value)}
                      placeholder="A concise one-line summary of the plan"
                    />
                  </div>

                  <div className="ws-grid-2">
                    <div className="ws-field-group">
                      <label className="ws-label" htmlFor="plan-timeframe">
                        Timeframe (optional)
                      </label>
                      <input
                        id="plan-timeframe"
                        className="ws-input"
                        value={timeframe}
                        onChange={(e) => setTimeframe(e.target.value)}
                        placeholder="e.g. 6 months, 12 weeks, Q3 2027"
                      />
                    </div>
                    <div className="ws-field-group">
                      <label className="ws-label" htmlFor="plan-target">
                        Target Date (optional)
                      </label>
                      <input
                        id="plan-target"
                        type="date"
                        className="ws-input"
                        value={targetDate}
                        onChange={(e) => setTargetDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="ws-field-group">
                    <label className="ws-label" htmlFor="plan-desc">
                      Detailed Description
                    </label>
                    <textarea
                      id="plan-desc"
                      className="ws-textarea"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Constraints, resources, milestones, or background context…"
                    />
                  </div>

                  <div className="ws-field-group">
                    <label className="ws-label" htmlFor="plan-inst">
                      Project Instructions (for Planning AI)
                    </label>
                    <textarea
                      id="plan-inst"
                      className="ws-textarea"
                      value={projectInstructions}
                      onChange={(e) => setProjectInstructions(e.target.value)}
                      placeholder="e.g. Keep weekly commitments under 10 hours, prioritize early user validation, highlight dependencies."
                    />
                  </div>
                </div>
              </details>

              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={autoGenerate}
                  onChange={(e) => setAutoGenerate(e.target.checked)}
                />
                <span>Generate structured {selectedTypeDef.label} with AI immediately</span>
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  className="ws-btn"
                  disabled={creating}
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="ws-btn ws-btn-primary" disabled={creating}>
                  {creating ? createStatusText || "Working…" : "Create Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
