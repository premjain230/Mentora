"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import type { ProjectStatus, ResearchProject } from "@/lib/workspace/types";
import {
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  StatusPill,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";

export function ResearchListView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [projects, setProjects] = useState<ResearchProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Creation modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [objective, setObjective] = useState("");
  const [overview, setOverview] = useState("");
  const [description, setDescription] = useState("");
  const [projectInstructions, setProjectInstructions] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await workspaceRequest<{ projects: ResearchProject[] }>("research", {
        query: {
          includeArchived: statusFilter === "archived" ? "true" : "false",
          status: statusFilter !== "all" ? statusFilter : undefined,
        },
      });
      setProjects(res.projects || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load research projects.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    if (searchParams?.get("new") === "1") {
      const seed = searchParams.get("seed") || "";
      setCreateOpen(true);
      setIdempotencyKey(`res_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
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
    setProjectInstructions("");
    setIdempotencyKey(`res_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    setCreateOpen(true);
  };

  const fillExample = () => {
    setName("Neuroscience Research");
    setObjective("Understand how the human brain learns and forms memories.");
    setOverview("An investigation into neuroplasticity, memory formation and cognitive learning.");
    setDescription(
      "Explore how the brain processes information, creates memories, develops new neural connections and adapts through learning."
    );
    setProjectInstructions(
      "Prioritize scientific literature, distinguish established findings from hypotheses, explain complex concepts clearly, and provide credible references."
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setCreateError("Research name is required.");
      return;
    }
    setCreating(true);
    setCreateError("");
    try {
      const res = await workspaceRequest<{ project: ResearchProject }>("research", {
        method: "POST",
        body: {
          action: "create_project",
          name: name.trim(),
          objective: objective.trim(),
          overview: overview.trim(),
          description: description.trim(),
          projectInstructions: projectInstructions.trim(),
          idempotencyKey,
        },
      });
      setCreateOpen(false);
      router.push(`/research/${res.project.id}`);
    } catch (err: any) {
      setCreateError(err?.message || "Could not create research project.");
    } finally {
      setCreating(false);
    }
  };

  const filtered = projects.filter((p) => {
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
          { label: "Research" },
        ]}
        actions={
          <button
            type="button"
            className="ws-btn ws-btn-primary ws-btn-sm"
            onClick={openCreateModal}
            aria-label="New Research"
            title="New Research"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span className="ws-btn-label">New Research</span>
          </button>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div className="ws-page-head" style={{ marginBottom: 0 }}>
            <div>
              <h1 className="ws-h1">Research Workspace</h1>
              <p className="ws-subtitle">
                Dedicated project-based research environments with verifiable citations, source libraries, notes, memory retrieval, and structured reports.
              </p>
            </div>
            <button
              type="button"
              className="ws-btn ws-btn-primary"
              onClick={openCreateModal}
            >
              + New Research Project
            </button>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
            <input
              type="search"
              className="ws-input"
              style={{ maxWidth: 340 }}
              placeholder="Search research projects…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search research projects"
            />
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(["all", "active", "paused", "completed", "archived"] as ("all" | ProjectStatus)[]).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    className={`ws-btn ws-btn-sm ${statusFilter === st ? "ws-btn-primary" : ""}`}
                    onClick={() => setStatusFilter(st)}
                  >
                    {st.charAt(0).toUpperCase() + st.slice(1)}
                  </button>
                )
              )}
            </div>
          </div>

          {error ? <ErrorBanner message={error} onRetry={loadProjects} /> : null}

          {loading ? (
            <LoadingBlock rows={3} />
          ) : filtered.length === 0 ? (
            <EmptyState
              title={searchQuery ? "No matching research projects" : "Start your first research project"}
              description={
                searchQuery
                  ? "Try clearing your search filter or create a new project."
                  : "Create a structured research project with clear objectives, project instructions, credible sources, notes, and cited AI synthesis."
              }
              action={
                <button
                  type="button"
                  className="ws-btn ws-btn-primary"
                  onClick={openCreateModal}
                >
                  + New Research
                </button>
              }
            />
          ) : (
            <div className="ws-grid-2">
              {filtered.map((project) => (
                <Link
                  key={project.id}
                  href={`/research/${project.id}`}
                  className="ws-panel-interactive"
                  style={{ display: "flex", flexDirection: "column", gap: 10 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                    <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: "var(--text-primary)" }}>
                      {project.name}
                    </h2>
                    <StatusPill status={project.status} />
                  </div>

                  {project.objective ? (
                    <p style={{ margin: 0, fontSize: 13, color: "var(--text-primary)", fontWeight: 500 }}>
                      {project.objective}
                    </p>
                  ) : null}

                  {project.overview || project.description ? (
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
                      {project.overview || project.description}
                    </p>
                  ) : null}

                  <div className="ws-progress-track">
                    <div className="ws-progress-fill" style={{ width: `${project.progressPct}%` }} />
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11.5, color: "var(--text-muted)" }}>
                    <span>
                      {project.sourceCount} sources · {project.noteCount} notes · {project.documentCount} docs · {project.messageCount} turns
                    </span>
                    <span>Updated {formatRelativeDate(project.updatedAt)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* New Research Creation Modal */}
      {createOpen ? (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-research-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !creating) setCreateOpen(false);
          }}
        >
          <div className="ws-modal">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16 }}>
              <div>
                <h2 id="new-research-title" style={{ margin: 0, fontSize: 18 }}>
                  New Research Project
                </h2>
                <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                  Define your research scope and instructions. Only the project name is required — you can refine details anytime.
                </p>
              </div>
              <button
                type="button"
                className="ws-btn ws-btn-sm"
                onClick={fillExample}
                title="Populate with an example research brief"
              >
                Use Example
              </button>
            </div>

            {createError ? (
              <div style={{ marginBottom: 14 }}>
                <ErrorBanner message={createError} />
              </div>
            ) : null}

            <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="ws-field-group">
                <label className="ws-label" htmlFor="res-name">
                  1. Research Name *
                </label>
                <input
                  id="res-name"
                  type="text"
                  className="ws-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Neuroscience Research"
                  maxLength={200}
                  required
                />
              </div>

              <div className="ws-field-group">
                <label className="ws-label" htmlFor="res-objective">
                  2. Research Objective — what do you want to investigate?
                </label>
                <input
                  id="res-objective"
                  type="text"
                  className="ws-input"
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                  placeholder="e.g. Understand how the human brain learns and forms memories."
                  maxLength={1000}
                />
              </div>

              <div className="ws-field-group">
                <label className="ws-label" htmlFor="res-overview">
                  3. Short Overview
                </label>
                <input
                  id="res-overview"
                  type="text"
                  className="ws-input"
                  value={overview}
                  onChange={(e) => setOverview(e.target.value)}
                  placeholder="e.g. An investigation into neuroplasticity, memory formation and cognitive learning."
                  maxLength={1000}
                />
              </div>

              <div className="ws-field-group">
                <label className="ws-label" htmlFor="res-desc">
                  4. Detailed Description — background, scope &amp; goals
                </label>
                <textarea
                  id="res-desc"
                  className="ws-textarea"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Explore how the brain processes information, creates memories, develops new neural connections and adapts through learning."
                  maxLength={6000}
                />
              </div>

              <div className="ws-field-group">
                <label className="ws-label" htmlFor="res-instructions">
                  5. Project Instructions — how should Research AI guide this project?
                </label>
                <textarea
                  id="res-instructions"
                  className="ws-textarea"
                  value={projectInstructions}
                  onChange={(e) => setProjectInstructions(e.target.value)}
                  placeholder="e.g. Prioritize scientific literature, distinguish established findings from hypotheses, explain complex concepts clearly, and provide credible references."
                  maxLength={3000}
                />
                <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                  Supplied as additional project context while preserving verified citation and anti-fabrication safeguards.
                </span>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
                <button
                  type="button"
                  className="ws-btn"
                  disabled={creating}
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="ws-btn ws-btn-primary"
                  disabled={creating}
                >
                  {creating ? "Creating…" : "Create Research Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
