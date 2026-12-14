"use client";

import React, { useState } from "react";
import Link from "next/link";
import { workspaceRequest } from "@/lib/workspace/client";
import { MarkdownView } from "../MarkdownView";
import { ConfirmDialog, EmptyState, formatRelativeDate } from "../UiPrimitives";
import {
  IconBan,
  IconCheck,
  IconLink,
  IconShield,
  IconUserPlus,
  IconUsers,
  IconX,
} from "../SocialSvgs";
import type {
  CollabActivityItem,
  CollabLibraryItem,
  CollabMember,
  CollabOverviewPayload,
  CollabPlan,
  CollabProject,
  CollabResearch,
  MemberPermissions,
  MemberPrivacySettings,
} from "./types";

/* ─────────────────────────────────────────────────────────────────────────────
   1. SHARED PROJECTS
   ───────────────────────────────────────────────────────────────────────────── */

export function CollabProjectsView({
  workspaceId,
  projects,
  canEdit,
  onReload,
}: {
  workspaceId: string;
  projects: CollabProject[];
  canEdit: boolean;
  onReload: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ project: CollabProject; comments: any[] } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [deadline, setDeadline] = useState("");
  const [taskInput, setTaskInput] = useState("");
  const [commentInput, setCommentInput] = useState("");
  const [busy, setBusy] = useState(false);

  const openProject = async (projectId: string) => {
    setSelectedId(projectId);
    try {
      const res = await workspaceRequest<{ project: CollabProject; comments: any[] }>(
        `collab?action=project_detail&workspaceId=${encodeURIComponent(workspaceId)}&projectId=${encodeURIComponent(projectId)}`
      );
      setDetail(res);
    } catch {}
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: { action: "create_project", workspaceId, title: title.trim(), description: desc.trim(), deadline },
      });
      setTitle("");
      setDesc("");
      setDeadline("");
      setCreateOpen(false);
      await onReload();
    } finally {
      setBusy(false);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !taskInput.trim()) return;
    const t = taskInput.trim();
    setTaskInput("");
    await workspaceRequest("collab", {
      method: "POST",
      body: { action: "project_add_task", workspaceId, projectId: selectedId, title: t },
    });
    await openProject(selectedId);
    void onReload();
  };

  const handleToggleTask = async (taskId: string) => {
    if (!selectedId) return;
    await workspaceRequest("collab", {
      method: "POST",
      body: { action: "project_toggle_task", workspaceId, projectId: selectedId, taskId },
    });
    await openProject(selectedId);
    void onReload();
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !commentInput.trim()) return;
    const text = commentInput.trim();
    setCommentInput("");
    await workspaceRequest("collab", {
      method: "POST",
      body: { action: "project_add_comment", workspaceId, projectId: selectedId, text },
    });
    await openProject(selectedId);
  };

  if (selectedId && detail) {
    const p = detail.project;
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="ws-panel" style={{ padding: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div>
              <button
                type="button"
                className="ws-btn ws-btn-sm ws-btn-ghost"
                onClick={() => {
                  setSelectedId(null);
                  setDetail(null);
                }}
                style={{ marginBottom: 6 }}
              >
                ← Back to Projects
              </button>
              <h2 style={{ margin: 0, fontSize: 18 }}>{p.title}</h2>
              {p.description ? (
                <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "var(--text-secondary)" }}>{p.description}</p>
              ) : null}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {p.deadline ? <span className="ws-pill">Due {p.deadline}</span> : null}
              <span className="ws-pill ws-pill-accent">{p.progressPct}% complete</span>
            </div>
          </div>
          <div className="la-progress-bar" style={{ marginTop: 12 }}>
            <div className="la-progress-fill" style={{ width: `${p.progressPct}%` }} />
          </div>
        </div>

        <div className="la-pub-grid">
          <section className="ws-panel" style={{ padding: 16 }}>
            <h3 style={{ margin: "0 0 10px", fontSize: 14.5 }}>Project Tasks ({p.tasks?.length || 0})</h3>
            <div className="la-collab-goals-list">
              {(p.tasks || []).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={!canEdit}
                  className={`la-collab-goal-row ${t.done ? "is-done" : ""}`}
                  onClick={() => handleToggleTask(t.id)}
                >
                  <span className="la-goal-check">{t.done ? <IconCheck size={12} /> : null}</span>
                  <div style={{ textAlign: "left", flex: 1 }}>
                    <div className="la-goal-title">{t.title}</div>
                    {t.assigneeName ? (
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{t.assigneeName}</div>
                    ) : null}
                  </div>
                </button>
              ))}
            </div>
            {canEdit ? (
              <form onSubmit={handleAddTask} style={{ display: "flex", gap: 6, marginTop: 10 }}>
                <input
                  type="text"
                  className="ws-input"
                  placeholder="Add a task…"
                  value={taskInput}
                  onChange={(e) => setTaskInput(e.target.value)}
                />
                <button type="submit" className="ws-btn ws-btn-sm ws-btn-primary">Add</button>
              </form>
            ) : null}
          </section>

          <section className="ws-panel" style={{ padding: 16 }}>
            <h3 style={{ margin: "0 0 10px", fontSize: 14.5 }}>Discussion ({detail.comments.length})</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 260, overflowY: "auto" }}>
              {detail.comments.map((c) => (
                <div key={c.id} className="la-collab-res-item">
                  <div style={{ fontSize: 11.5, fontWeight: 600 }}>
                    {c.authorName} · <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>{formatRelativeDate(c.createdAt)}</span>
                  </div>
                  <div style={{ fontSize: 13, marginTop: 3 }}>{c.text}</div>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddComment} style={{ display: "flex", gap: 6, marginTop: 10 }}>
              <input
                type="text"
                className="ws-input"
                placeholder="Comment on this project…"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
              />
              <button type="submit" className="ws-btn ws-btn-sm">Post</button>
            </form>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>Shared Projects</h2>
          <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
            Collaborate on tasks, deadlines, and progress in dedicated project workspaces.
          </p>
        </div>
        {canEdit ? (
          <button type="button" className="ws-btn ws-btn-sm ws-btn-primary" onClick={() => setCreateOpen((v) => !v)}>
            {createOpen ? "Cancel" : "+ New Project"}
          </button>
        ) : null}
      </div>

      {createOpen ? (
        <form className="ws-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }} onSubmit={handleCreate}>
          <input type="text" className="ws-input" required placeholder="Project title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea className="ws-textarea" rows={2} placeholder="Project description & goals" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <div style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
            <input type="date" className="ws-input" style={{ maxWidth: 200 }} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            <button type="submit" className="ws-btn ws-btn-sm ws-btn-primary" disabled={busy}>
              {busy ? "Creating…" : "Create Project"}
            </button>
          </div>
        </form>
      ) : null}

      {projects.length === 0 ? (
        <EmptyState title="No shared projects yet" description="Create a collaborative project to assign tasks, set deadlines, and track progress together." />
      ) : (
        <div className="la-collab-grid">
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              className="ws-panel la-collab-card"
              style={{ textAlign: "left", cursor: "pointer" }}
              onClick={() => openProject(p.id)}
            >
              <div className="la-collab-card-top">
                <span className="ws-pill ws-pill-accent">{p.progressPct || 0}%</span>
                {p.deadline ? <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Due {p.deadline}</span> : null}
              </div>
              <h3 className="la-collab-card-title">{p.title}</h3>
              <p className="la-collab-card-desc">{p.description || "Shared project workspace"}</p>
              <div className="la-collab-card-foot">
                <span>{p.tasks?.length || 0} tasks</span>
                <span>by {p.createdByName}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   2. SHARED RESEARCH WORKSPACE
   ───────────────────────────────────────────────────────────────────────────── */

export function CollabResearchView({
  workspaceId,
  research,
  canAccess,
  onReload,
}: {
  workspaceId: string;
  research: CollabResearch[];
  canAccess: boolean;
  onReload: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [queryText, setQueryText] = useState("");
  const [creating, setCreating] = useState(false);
  const [findingFor, setFindingFor] = useState<string | null>(null);
  const [findTitle, setFindTitle] = useState("");
  const [findContent, setFindContent] = useState("");
  const [findUrl, setFindUrl] = useState("");

  if (!canAccess) {
    return (
      <EmptyState
        icon={<IconShield size={24} />}
        title="Research access restricted"
        description="Your current role permissions do not include access to Shared Research."
      />
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || creating) return;
    setCreating(true);
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: { action: "create_research", workspaceId, title: title.trim(), query: queryText.trim(), generateWithAi: true },
      });
      setTitle("");
      setQueryText("");
      await onReload();
    } finally {
      setCreating(false);
    }
  };

  const handleAddFinding = async (e: React.FormEvent, researchId: string) => {
    e.preventDefault();
    if (!findTitle.trim()) return;
    await workspaceRequest("collab", {
      method: "POST",
      body: {
        action: "add_research_finding",
        workspaceId,
        researchId,
        title: findTitle.trim(),
        content: findContent.trim(),
        sourceUrl: findUrl.trim() || null,
      },
    });
    setFindingFor(null);
    setFindTitle("");
    setFindContent("");
    setFindUrl("");
    await onReload();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <form className="ws-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }} onSubmit={handleCreate}>
        <strong style={{ fontSize: 14.5 }}>Start Shared Research Brief</strong>
        <div className="la-split-2">
          <input type="text" className="ws-input" required placeholder="Research topic (e.g. Consensus Algorithms)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input type="text" className="ws-input" placeholder="Focus question or angle…" value={queryText} onChange={(e) => setQueryText(e.target.value)} />
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" className="ws-btn ws-btn-sm ws-btn-primary" disabled={creating}>
            {creating ? "Synthesizing…" : "Create Research Brief"}
          </button>
        </div>
      </form>

      {research.length === 0 ? (
        <EmptyState title="No shared research yet" description="Create a shared research brief to collaborate on findings and sources." />
      ) : (
        research.map((r) => (
          <section key={r.id} className="ws-panel" style={{ padding: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>{r.title}</h3>
              <button type="button" className="ws-btn ws-btn-sm" onClick={() => setFindingFor(findingFor === r.id ? null : r.id)}>
                + Add Finding
              </button>
            </div>
            {r.summary ? (
              <div style={{ marginTop: 10, fontSize: 13.5 }}>
                <MarkdownView content={r.summary} />
              </div>
            ) : null}

            {findingFor === r.id ? (
              <form onSubmit={(e) => handleAddFinding(e, r.id)} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                <input type="text" className="ws-input" required placeholder="Finding title" value={findTitle} onChange={(e) => setFindTitle(e.target.value)} />
                <textarea className="ws-textarea" rows={2} placeholder="Key takeaway or notes" value={findContent} onChange={(e) => setFindContent(e.target.value)} />
                <input type="url" className="ws-input" placeholder="Source URL (optional)" value={findUrl} onChange={(e) => setFindUrl(e.target.value)} />
                <button type="submit" className="ws-btn ws-btn-sm ws-btn-primary" style={{ alignSelf: "flex-end" }}>
                  Save Finding
                </button>
              </form>
            ) : null}

            {(r.findings || []).length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                {r.findings.map((f) => (
                  <div key={f.id} className="la-collab-res-item">
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: 13 }}>{f.title}</strong>
                      <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>by {f.addedByName}</span>
                    </div>
                    {f.content ? <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>{f.content}</p> : null}
                    {f.sourceUrl ? (
                      <a href={f.sourceUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4, marginTop: 4 }}>
                        <IconLink size={12} /> Source
                      </a>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        ))
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   3. SHARED PLANNING & ROADMAPS
   ───────────────────────────────────────────────────────────────────────────── */

export function CollabPlanningView({
  workspaceId,
  plans,
  onReload,
}: {
  workspaceId: string;
  plans: CollabPlan[];
  onReload: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || creating) return;
    setCreating(true);
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: { action: "create_plan", workspaceId, title: title.trim(), goal: goal.trim(), generateWithAi: true },
      });
      setTitle("");
      setGoal("");
      await onReload();
    } finally {
      setCreating(false);
    }
  };

  const toggleMilestone = async (planId: string, milestoneId: string) => {
    await workspaceRequest("collab", {
      method: "POST",
      body: { action: "toggle_plan_milestone", workspaceId, planId, milestoneId },
    });
    await onReload();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <form className="ws-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }} onSubmit={handleCreate}>
        <strong style={{ fontSize: 14.5 }}>Create Shared Roadmap</strong>
        <div className="la-split-2">
          <input type="text" className="ws-input" required placeholder="Roadmap title (e.g. 4-Week ML Sprint)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input type="text" className="ws-input" placeholder="Target outcome…" value={goal} onChange={(e) => setGoal(e.target.value)} />
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" className="ws-btn ws-btn-sm ws-btn-primary" disabled={creating}>
            {creating ? "Generating Milestones…" : "Create Shared Plan"}
          </button>
        </div>
      </form>

      {plans.length === 0 ? (
        <EmptyState title="No shared plans yet" description="Build a shared roadmap with AI-structured milestones that members can complete together." />
      ) : (
        plans.map((pl) => (
          <section key={pl.id} className="ws-panel" style={{ padding: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>{pl.title}</h3>
                {pl.goal ? <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>{pl.goal}</p> : null}
              </div>
              <span className="ws-pill ws-pill-accent">{pl.progressPct || 0}%</span>
            </div>
            <div className="la-progress-bar" style={{ margin: "10px 0 12px" }}>
              <div className="la-progress-fill" style={{ width: `${pl.progressPct || 0}%` }} />
            </div>
            <div className="la-collab-goals-list">
              {(pl.milestones || []).map((ms) => (
                <button
                  key={ms.id}
                  type="button"
                  className={`la-collab-goal-row ${ms.done ? "is-done" : ""}`}
                  onClick={() => toggleMilestone(pl.id, ms.id)}
                >
                  <span className="la-goal-check">{ms.done ? <IconCheck size={12} /> : null}</span>
                  <div style={{ textAlign: "left", flex: 1 }}>
                    <div className="la-goal-title">{ms.title}</div>
                    {ms.description ? (
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{ms.description}</div>
                    ) : null}
                    {ms.done && ms.completedByName ? (
                      <div style={{ fontSize: 11, color: "var(--green)" }}>Completed by {ms.completedByName}</div>
                    ) : null}
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   4. SHARED KNOWLEDGE LIBRARY
   ───────────────────────────────────────────────────────────────────────────── */

export function CollabLibraryView({
  workspaceId,
  items,
  canAccess,
  onReload,
}: {
  workspaceId: string;
  items: CollabLibraryItem[];
  canAccess: boolean;
  onReload: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);

  if (!canAccess) {
    return (
      <EmptyState
        icon={<IconShield size={24} />}
        title="Shared Library restricted"
        description="Your current permissions do not include access to Shared Resources."
      />
    );
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: { action: "add_library_item", workspaceId, title: title.trim(), url: url.trim() || null, content: content.trim() },
      });
      setTitle("");
      setUrl("");
      setContent("");
      await onReload();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <form className="ws-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }} onSubmit={handleAdd}>
        <strong style={{ fontSize: 14.5 }}>Add to Shared Knowledge Library</strong>
        <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-muted)" }}>
          Items added here are visible only to members of this Shared Space. Personal library files remain private.
        </p>
        <div className="la-split-2">
          <input type="text" className="ws-input" required placeholder="Resource title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input type="url" className="ws-input" placeholder="https://… (optional)" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
        <textarea className="ws-textarea" rows={2} placeholder="Notes, summary, or code snippet…" value={content} onChange={(e) => setContent(e.target.value)} />
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" className="ws-btn ws-btn-sm ws-btn-primary" disabled={saving}>
            {saving ? "Saving…" : "Share to Library"}
          </button>
        </div>
      </form>

      {items.length === 0 ? (
        <EmptyState title="Shared Library is empty" description="Add notes, links, or references for your group." />
      ) : (
        <div className="la-collab-grid">
          {items.map((item) => (
            <div key={item.id} className="ws-panel la-collab-card">
              <div className="la-collab-card-top">
                <span className="ws-pill">{item.kind}</span>
                <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{formatRelativeDate(item.createdAt)}</span>
              </div>
              <h3 className="la-collab-card-title">{item.title}</h3>
              {item.content ? <p className="la-collab-card-desc">{item.content}</p> : null}
              <div className="la-collab-card-foot">
                <span>by {item.addedByName}</span>
                {item.url ? (
                  <a href={item.url} target="_blank" rel="noreferrer">Open ↗</a>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   5. ACTIVITY FEED
   ───────────────────────────────────────────────────────────────────────────── */

export function CollabActivityView({ activity }: { activity: CollabActivityItem[] }) {
  if (activity.length === 0) {
    return (
      <EmptyState
        title="No visible activity yet"
        description="Collaborative updates (projects, plans, research, resources, and joins) appear here while respecting each member's privacy settings."
      />
    );
  }
  return (
    <div className="ws-panel" style={{ padding: 16 }}>
      <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>Shared Space Activity</h2>
      <div className="la-feed-list">
        {activity.map((a) => (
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
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   6. MEMBERS & GRANULAR PERMISSIONS
   ───────────────────────────────────────────────────────────────────────────── */

export function CollabMembersView({
  overview,
  currentUid,
  onReload,
}: {
  overview: CollabOverviewPayload;
  currentUid: string;
  onReload: () => Promise<void>;
}) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [friends, setFriends] = useState<Array<{ uid: string; displayName: string; username: string | null }>>([]);
  const [selectedFriends, setSelectedFriends] = useState<Set<string>>(new Set());
  const [editingMember, setEditingMember] = useState<CollabMember | null>(null);
  const [busy, setBusy] = useState(false);

  const isOwnerOrAdmin = overview.myRole === "owner" || overview.myRole === "admin";

  const openInvite = async () => {
    setInviteOpen(true);
    setSelectedFriends(new Set());
    try {
      const res = await workspaceRequest<{ friends: Array<{ uid: string; displayName: string; username: string | null }> }>(
        "social?action=overview"
      );
      const memberSet = new Set(overview.workspace.memberIds);
      setFriends((res.friends || []).filter((f) => !memberSet.has(f.uid)));
    } catch {
      setFriends([]);
    }
  };

  const sendInvites = async () => {
    if (!selectedFriends.size) return;
    setBusy(true);
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: {
          action: "invite_friends",
          workspaceId: overview.workspace.id,
          inviteeUids: Array.from(selectedFriends),
        },
      });
      setInviteOpen(false);
      await onReload();
    } finally {
      setBusy(false);
    }
  };

  const saveMemberPerms = async () => {
    if (!editingMember) return;
    setBusy(true);
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: {
          action: "update_member_permissions",
          workspaceId: overview.workspace.id,
          targetUid: editingMember.uid,
          role: editingMember.role,
          permissions: editingMember.permissions,
        },
      });
      setEditingMember(null);
      await onReload();
    } finally {
      setBusy(false);
    }
  };

  const removeMember = async (targetUid: string) => {
    setBusy(true);
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: { action: "remove_member", workspaceId: overview.workspace.id, targetUid },
      });
      await onReload();
    } finally {
      setBusy(false);
    }
  };

  const blockMember = async (targetUid: string) => {
    setBusy(true);
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: { action: "block_member", workspaceId: overview.workspace.id, targetUid },
      });
      await onReload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>Members &amp; Permissions ({overview.members.length})</h2>
          <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
            Manage roles, granular collaboration permissions, and invitations.
          </p>
        </div>
        {overview.myPermissions.inviteMembers ? (
          <button type="button" className="ws-btn ws-btn-sm ws-btn-primary" onClick={openInvite}>
            <IconUserPlus size={14} />
            <span>Invite Friends</span>
          </button>
        ) : null}
      </div>

      <div className="la-friends-grid">
        {overview.members.map((m) => (
          <div key={m.uid} className="ws-panel la-friend-card">
            <div className="la-friend-left">
              {m.photoURL ? (
                <img src={m.photoURL} alt={m.displayName} className="la-social-avatar" />
              ) : (
                <div className="la-social-avatar-fallback">{m.displayName.charAt(0).toUpperCase()}</div>
              )}
              <div style={{ minWidth: 0 }}>
                <div className="la-friend-name">
                  {m.allowViewProfile ? (
                    <Link href={`/u/${encodeURIComponent(m.username || m.uid)}`}>{m.displayName}</Link>
                  ) : (
                    <span>{m.displayName}</span>
                  )}
                  <span className="ws-pill">{m.role}</span>
                </div>
                <div className="la-friend-sub">
                  {m.username ? `@${m.username}` : ""} · Joined {formatRelativeDate(m.joinedAt)}
                </div>
              </div>
            </div>

            <div className="la-friend-actions">
              {isOwnerOrAdmin && m.role !== "owner" && m.uid !== currentUid ? (
                <>
                  <button
                    type="button"
                    className="ws-btn ws-btn-sm"
                    onClick={() => setEditingMember(JSON.parse(JSON.stringify(m)))}
                  >
                    Permissions
                  </button>
                  <button
                    type="button"
                    className="ws-btn ws-btn-sm"
                    disabled={busy}
                    onClick={() => removeMember(m.uid)}
                  >
                    Remove
                  </button>
                </>
              ) : null}
              {m.uid !== currentUid ? (
                <button
                  type="button"
                  className="ws-btn ws-btn-sm ws-btn-ghost"
                  title="Block member"
                  disabled={busy}
                  onClick={() => blockMember(m.uid)}
                >
                  <IconBan size={14} />
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {editingMember ? (
        <div className="la-modal-backdrop" onClick={() => setEditingMember(null)}>
          <div className="ws-panel la-modal" onClick={(e) => e.stopPropagation()}>
            <div className="la-modal-head">
              <h3>Permissions for {editingMember.displayName}</h3>
              <button type="button" className="ws-btn ws-btn-sm ws-btn-ghost" onClick={() => setEditingMember(null)}>
                <IconX size={15} />
              </button>
            </div>
            <div className="la-modal-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="ws-field">
                <label className="ws-label">Role</label>
                <select
                  className="ws-select"
                  value={editingMember.role}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, role: e.target.value as "admin" | "member" })
                  }
                >
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              {(
                [
                  ["viewDashboard", "View Shared Dashboards"],
                  ["viewProjects", "View Shared Projects"],
                  ["editProjects", "Create & Edit Shared Projects"],
                  ["accessResearch", "Access Shared Research"],
                  ["accessResources", "Access Shared Knowledge Library"],
                  ["inviteMembers", "Invite New Members"],
                  ["manageSettings", "Manage Workspace Settings"],
                ] as [keyof MemberPermissions, string][]
              ).map(([key, label]) => (
                <label key={key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(editingMember.permissions[key])}
                    onChange={(e) =>
                      setEditingMember({
                        ...editingMember,
                        permissions: { ...editingMember.permissions, [key]: e.target.checked },
                      })
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
              <div className="la-modal-foot">
                <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" disabled={busy} onClick={saveMemberPerms}>
                  {busy ? "Saving…" : "Save Permissions"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {inviteOpen ? (
        <div className="la-modal-backdrop" onClick={() => setInviteOpen(false)}>
          <div className="ws-panel la-modal" onClick={(e) => e.stopPropagation()}>
            <div className="la-modal-head">
              <h3>Invite Friends</h3>
              <button type="button" className="ws-btn ws-btn-sm ws-btn-ghost" onClick={() => setInviteOpen(false)}>
                <IconX size={15} />
              </button>
            </div>
            <div className="la-modal-body">
              {friends.length === 0 ? (
                <p style={{ fontSize: 13, color: "var(--text-muted)" }}>No additional friends available to invite.</p>
              ) : (
                <>
                  <div className="la-chat-preview-list">
                    {friends.map((f) => {
                      const checked = selectedFriends.has(f.uid);
                      return (
                        <label key={f.uid} className="la-chat-preview-row">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = new Set(selectedFriends);
                              if (checked) next.delete(f.uid);
                              else next.add(f.uid);
                              setSelectedFriends(next);
                            }}
                          />
                          <span><strong>{f.displayName}</strong> {f.username ? `@${f.username}` : ""}</span>
                        </label>
                      );
                    })}
                  </div>
                  <div className="la-modal-foot">
                    <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" disabled={!selectedFriends.size || busy} onClick={sendInvites}>
                      Send Invites
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   7. SHARED SPACE SETTINGS & MEMBER PRIVACY CONTROLS
   ───────────────────────────────────────────────────────────────────────────── */

export function CollabSettingsView({
  overview,
  currentUid,
  onReload,
  onLeaveOrDelete,
}: {
  overview: CollabOverviewPayload;
  currentUid: string;
  onReload: () => Promise<void>;
  onLeaveOrDelete: () => Promise<void>;
}) {
  const [privacy, setPrivacy] = useState<MemberPrivacySettings>(overview.myPrivacy);
  const [wsName, setWsName] = useState(overview.workspace.name);
  const [wsTopic, setWsTopic] = useState(overview.workspace.topic);
  const [wsDesc, setWsDesc] = useState(overview.workspace.description);
  const [savingPriv, setSavingPriv] = useState(false);
  const [savingWs, setSavingWs] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDanger, setConfirmDanger] = useState(false);

  const isOwner = overview.myRole === "owner";
  const otherMembers = overview.members.filter((m) => m.uid !== currentUid);

  const handleSavePrivacy = async () => {
    setSavingPriv(true);
    setNotice(null);
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: { action: "update_privacy", workspaceId: overview.workspace.id, privacy },
      });
      setNotice("Your Shared Space privacy settings have been updated.");
      await onReload();
    } finally {
      setSavingPriv(false);
    }
  };

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWs(true);
    setNotice(null);
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: {
          action: "update_workspace_settings",
          workspaceId: overview.workspace.id,
          name: wsName.trim(),
          topic: wsTopic.trim(),
          description: wsDesc.trim(),
        },
      });
      setNotice("Workspace details updated.");
      await onReload();
    } finally {
      setSavingWs(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {notice ? <div className="la-notice is-ok"><IconCheck size={14} /> {notice}</div> : null}

      {/* PERSONAL PRIVACY & DASHBOARD VISIBILITY */}
      <section className="ws-panel" style={{ padding: 20 }}>
        <div className="la-card-head" style={{ marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16 }}>My Privacy &amp; Dashboard Visibility</h2>
            <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
              Control exactly what other members in this Shared Space can see about your dashboard, projects, and activity.
            </p>
          </div>
          <span className="ws-pill">{privacy.dashboardVisibility}</span>
        </div>

        <div className="ws-field">
          <label className="ws-label" htmlFor="dashVis">Dashboard Visibility</label>
          <select
            id="dashVis"
            className="ws-select"
            value={privacy.dashboardVisibility}
            onChange={(e) => setPrivacy({ ...privacy, dashboardVisibility: e.target.value as any })}
          >
            <option value="everyone">Everyone in Shared Space — any member can view your Shared Space dashboard</option>
            <option value="selected">Selected members only — only chosen members can open your dashboard</option>
            <option value="private">Private — nobody else can view your Shared Space dashboard</option>
          </select>
        </div>

        {privacy.dashboardVisibility === "selected" && otherMembers.length > 0 ? (
          <div className="ws-field" style={{ marginTop: 10 }}>
            <label className="ws-label">Allowed Dashboard Viewers</label>
            <div className="la-chat-preview-list">
              {otherMembers.map((m) => {
                const checked = privacy.selectedViewerUids.includes(m.uid);
                return (
                  <label key={m.uid} className="la-chat-preview-row">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const next = checked
                          ? privacy.selectedViewerUids.filter((id) => id !== m.uid)
                          : [...privacy.selectedViewerUids, m.uid];
                        setPrivacy({ ...privacy, selectedViewerUids: next });
                      }}
                    />
                    <span>{m.displayName}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ) : null}

        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
          {(
            [
              ["allowViewDashboard", "Allow members to view my dashboard", "Enables other permitted members to switch to your Shared Space dashboard."],
              ["allowViewActivity", "Allow members to view my activity", "Controls whether your actions appear in the Shared Space activity feed and other members' dashboards."],
              ["allowViewProjects", "Allow members to see my projects", "Shows or hides projects you created from other members."],
              ["allowViewContributions", "Allow members to see my contribution history", "Controls visibility of your shared plans, research, and library contributions."],
              ["allowViewProfile", "Allow members to see my profile details", "Allows members to click through to your public Learning Allied profile."],
              ["allowMentions", "Allow members to mention me", "Permits members to tag or reference you in collaborative threads."],
              ["allowCollabRequests", "Allow members to send collaboration requests", "Allows peers in this space to invite you to new projects or spaces."],
            ] as [keyof MemberPrivacySettings, string, string][]
          ).map(([key, title, desc]) => (
            <label key={key} style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={Boolean(privacy[key])}
                onChange={(e) => setPrivacy({ ...privacy, [key]: e.target.checked })}
                style={{ marginTop: 3 }}
              />
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 500 }}>{title}</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{desc}</div>
              </div>
            </label>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
          <button type="button" className="ws-btn ws-btn-sm ws-btn-primary" disabled={savingPriv} onClick={handleSavePrivacy}>
            {savingPriv ? "Saving…" : "Save Privacy Settings"}
          </button>
        </div>
      </section>

      {/* WORKSPACE DETAILS (Owner / Admin) */}
      {overview.myPermissions.manageSettings ? (
        <form className="ws-panel" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }} onSubmit={handleSaveWorkspace}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Workspace Details</h2>
          <div className="la-split-2">
            <div className="ws-field">
              <label className="ws-label">Name</label>
              <input type="text" className="ws-input" required value={wsName} onChange={(e) => setWsName(e.target.value)} />
            </div>
            <div className="ws-field">
              <label className="ws-label">Topic</label>
              <input type="text" className="ws-input" value={wsTopic} onChange={(e) => setWsTopic(e.target.value)} />
            </div>
          </div>
          <div className="ws-field">
            <label className="ws-label">Description</label>
            <textarea className="ws-textarea" rows={2} value={wsDesc} onChange={(e) => setWsDesc(e.target.value)} />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="ws-btn ws-btn-sm ws-btn-primary" disabled={savingWs}>
              {savingWs ? "Saving…" : "Update Workspace"}
            </button>
          </div>
        </form>
      ) : null}

      {/* DANGER ZONE */}
      <section className="ws-panel" style={{ padding: 20, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <strong style={{ fontSize: 14.5, color: "var(--rose)" }}>
            {isOwner ? "Delete Shared Space" : "Leave Shared Space"}
          </strong>
          <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
            {isOwner
              ? "Permanently delete this Shared Space and all its projects, plans, research, and chats."
              : "Revoke your membership and leave this Shared Space."}
          </p>
        </div>
        <button type="button" className="ws-btn ws-btn-sm" style={{ color: "var(--rose)" }} onClick={() => setConfirmDanger(true)}>
          {isOwner ? "Delete Shared Space" : "Leave Shared Space"}
        </button>
      </section>

      <ConfirmDialog
        open={confirmDanger}
        title={isOwner ? "Delete Shared Space?" : "Leave Shared Space?"}
        description={
          isOwner
            ? "This permanently deletes the Shared Space for all members and cannot be undone."
            : "Your access to this Shared Space will be revoked immediately."
        }
        confirmLabel={isOwner ? "Delete Permanently" : "Leave"}
        danger
        onConfirm={onLeaveOrDelete}
        onCancel={() => setConfirmDanger(false)}
      />
    </div>
  );
}
