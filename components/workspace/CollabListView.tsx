"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { workspaceRequest } from "@/lib/workspace/client";
import {
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";
import {
  IconCheck,
  IconFolderPlus,
  IconUsers,
  IconX,
} from "./SocialSvgs";

interface CollabWorkspace {
  id: string;
  name: string;
  description: string;
  topic: string;
  ownerId: string;
  memberIds: string[];
  members: Record<string, { displayName: string; username?: string | null; photoURL?: string | null }>;
  sharedGoals: Array<{ id: string; done: boolean }>;
  sharedResources: Array<{ id: string }>;
  updatedAt: string | null;
}

interface PendingInvite {
  id: string;
  workspaceId: string;
  workspaceName: string;
  workspaceTopic: string;
  inviterName: string;
  createdAt: string | null;
}

interface FriendOption {
  uid: string;
  displayName: string;
  username: string | null;
}

export function CollabListView() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [workspaces, setWorkspaces] = useState<CollabWorkspace[]>([]);
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [wsName, setWsName] = useState("");
  const [wsTopic, setWsTopic] = useState("");
  const [wsDesc, setWsDesc] = useState("");
  const [friends, setFriends] = useState<FriendOption[]>([]);
  const [selectedFriends, setSelectedFriends] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await workspaceRequest<{ workspaces: CollabWorkspace[]; pendingInvites: PendingInvite[] }>(
        "collab?action=list"
      );
      setWorkspaces(res.workspaces || []);
      setInvites(res.pendingInvites || []);
    } catch (err: any) {
      setError(err?.message || "Could not load shared workspaces.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) void load();
    else if (!authLoading && !user) setLoading(false);
  }, [authLoading, user, load]);

  const openCreateModal = async () => {
    setCreateOpen(true);
    setWsName("");
    setWsTopic("");
    setWsDesc("");
    setSelectedFriends(new Set());
    try {
      const res = await workspaceRequest<{ friends: FriendOption[] }>("social?action=overview");
      setFriends(res.friends || []);
    } catch {
      setFriends([]);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsName.trim() || creating) return;
    setCreating(true);
    try {
      const res = await workspaceRequest<{ workspace: CollabWorkspace }>("collab", {
        method: "POST",
        body: {
          action: "create_workspace",
          name: wsName.trim(),
          topic: wsTopic.trim(),
          description: wsDesc.trim(),
          inviteeUids: Array.from(selectedFriends),
        },
      });
      setCreateOpen(false);
      router.push(`/collab/${encodeURIComponent(res.workspace.id)}`);
    } catch (err: any) {
      setError(err?.message || "Could not create workspace.");
    } finally {
      setCreating(false);
    }
  };

  const respondInvite = async (inviteId: string, accept: boolean) => {
    setBusyId(inviteId);
    try {
      const res = await workspaceRequest<{ accepted: boolean; workspaceId: string }>("collab", {
        method: "POST",
        body: { action: "respond_invite", inviteId, accept },
      });
      if (res.accepted && res.workspaceId) {
        router.push(`/collab/${encodeURIComponent(res.workspaceId)}`);
        return;
      }
      await load();
    } catch (err: any) {
      setError(err?.message || "Could not respond to invitation.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[{ label: "Workspace", href: "/home" }, { label: "Shared Spaces" }]}
        actions={
          <button
            type="button"
            className="ws-btn ws-btn-sm ws-btn-primary"
            onClick={openCreateModal}
            aria-label={`Create ${wsName.trim() || "Workspace"}`}
            title={`Create ${wsName.trim() || "Workspace"}`}
          >
            <IconFolderPlus size={14} />
            <span className="ws-btn-label">Create {wsName.trim() || "Workspace"}</span>
          </button>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container">
          <div className="ws-page-head">
            <div>
              <h1 className="ws-h1">Collaborative Learning Spaces</h1>
              <p className="ws-subtitle">
                Dedicated shared dashboards where you and your friends collaborate on goals, resources, and a shared AI tutor.
              </p>
            </div>
          </div>

          {error ? <ErrorBanner message={error} onRetry={load} /> : null}

          {loading ? (
            <LoadingBlock rows={4} />
          ) : (
            <>
              {/* Pending Invitations */}
              {invites.length > 0 ? (
                <section style={{ marginBottom: 24 }}>
                  <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>
                    Pending Invitations ({invites.length})
                  </h2>
                  <div className="la-friends-grid">
                    {invites.map((inv) => (
                      <div key={inv.id} className="ws-panel la-friend-card">
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14 }}>{inv.workspaceName}</div>
                          <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 2 }}>
                            Invited by {inv.inviterName} · {formatRelativeDate(inv.createdAt)}
                          </div>
                        </div>
                        <div className="la-friend-actions">
                          <button
                            type="button"
                            className="ws-btn ws-btn-primary ws-btn-sm"
                            disabled={busyId === inv.id}
                            onClick={() => respondInvite(inv.id, true)}
                          >
                            <IconCheck size={14} />
                            <span>Accept &amp; Join</span>
                          </button>
                          <button
                            type="button"
                            className="ws-btn ws-btn-sm"
                            disabled={busyId === inv.id}
                            onClick={() => respondInvite(inv.id, false)}
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Active Workspaces */}
              {workspaces.length === 0 ? (
                <EmptyState
                  icon={<IconUsers size={24} />}
                  title="No collaborative spaces yet"
                  description="Create a shared learning workspace and invite friends to collaborate on goals, resources, and shared AI tutoring."
                  action={
                    <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" onClick={openCreateModal}>
                      <IconFolderPlus size={14} />
                      <span>Create Shared Space</span>
                    </button>
                  }
                />
              ) : (
                <div className="la-collab-grid">
                  {workspaces.map((ws) => {
                    const doneGoals = ws.sharedGoals.filter((g) => g.done).length;
                    return (
                      <Link
                        key={ws.id}
                        href={`/collab/${encodeURIComponent(ws.id)}`}
                        className="ws-panel la-collab-card"
                      >
                        <div className="la-collab-card-top">
                          <span className="ws-pill">{ws.topic || "Shared Learning"}</span>
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {ws.memberIds.length} member{ws.memberIds.length === 1 ? "" : "s"}
                          </span>
                        </div>
                        <h3 className="la-collab-card-title">{ws.name}</h3>
                        <p className="la-collab-card-desc">
                          {ws.description || "Collaborative learning dashboard"}
                        </p>
                        <div className="la-collab-card-foot">
                          <span>
                            {doneGoals}/{ws.sharedGoals.length} goals · {ws.sharedResources.length} resources
                          </span>
                          <span>{formatRelativeDate(ws.updatedAt)}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* CREATE WORKSPACE MODAL */}
      {createOpen ? (
        <div className="la-modal-backdrop" onClick={() => setCreateOpen(false)}>
          <form
            className="ws-panel la-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreate}
          >
            <div className="la-modal-head">
              <h3>Create {wsName.trim() || "Collaborative Workspace"}</h3>
              <button type="button" className="ws-btn ws-btn-sm ws-btn-ghost" onClick={() => setCreateOpen(false)}>
                <IconX size={15} />
              </button>
            </div>
            <div className="la-modal-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="ws-field">
                <label className="ws-label">Workspace Name</label>
                <input
                  type="text"
                  className="ws-input"
                  required
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  placeholder="e.g. System Design Prep Squad"
                  maxLength={80}
                />
              </div>
              <div className="ws-field">
                <label className="ws-label">Topic / Focus</label>
                <input
                  type="text"
                  className="ws-input"
                  value={wsTopic}
                  onChange={(e) => setWsTopic(e.target.value)}
                  placeholder="e.g. Distributed Systems, JEE Physics, Python"
                  maxLength={80}
                />
              </div>
              <div className="ws-field">
                <label className="ws-label">Description</label>
                <textarea
                  className="ws-textarea"
                  rows={2}
                  value={wsDesc}
                  onChange={(e) => setWsDesc(e.target.value)}
                  placeholder="What will your group learn together?"
                  maxLength={400}
                />
              </div>

              {friends.length > 0 ? (
                <div className="ws-field">
                  <label className="ws-label">Invite Friends (they must accept to join)</label>
                  <div className="la-chat-preview-list" style={{ maxHeight: 150 }}>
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
                          <span>
                            <strong>{f.displayName}</strong>{" "}
                            {f.username ? <span style={{ color: "var(--text-muted)" }}>@{f.username}</span> : null}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="la-modal-foot">
                <button type="submit" className="ws-btn ws-btn-primary ws-btn-sm" disabled={creating || !wsName.trim()}>
                  {creating ? "Creating…" : `Create ${wsName.trim() || "Workspace"}`}
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
