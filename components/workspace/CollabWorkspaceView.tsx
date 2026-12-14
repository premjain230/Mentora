"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { collection, doc, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { useAuth } from "@/components/AuthContext";
import { initFirebase } from "@/lib/firebase";
import { workspaceRequest } from "@/lib/workspace/client";
import { MarkdownView } from "./MarkdownView";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";
import {
  IconCheck,
  IconLink,
  IconSend,
  IconSparkles,
  IconUserPlus,
  IconUsers,
  IconX,
} from "./SocialSvgs";

interface CollabGoal {
  id: string;
  title: string;
  done: boolean;
  createdByName: string;
  completedByName: string | null;
}

interface CollabResource {
  id: string;
  title: string;
  url: string | null;
  note: string;
  addedByName: string;
  createdAt: string;
}

interface CollabWorkspace {
  id: string;
  name: string;
  description: string;
  topic: string;
  ownerId: string;
  memberIds: string[];
  members: Record<string, { uid: string; role: string; displayName: string; username?: string | null; photoURL?: string | null }>;
  sharedGoals: CollabGoal[];
  sharedResources: CollabResource[];
}

interface CollabMessage {
  id: string;
  senderId: string;
  senderName: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string | null;
}

export function CollabWorkspaceView({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [workspace, setWorkspace] = useState<CollabWorkspace | null>(null);
  const [messages, setMessages] = useState<CollabMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Chat composer
  const [msgInput, setMsgInput] = useState("");
  const [askAi, setAskAi] = useState(true);
  const [sending, setSending] = useState(false);

  // Goals & Resources
  const [goalInput, setGoalInput] = useState("");
  const [resTitle, setResTitle] = useState("");
  const [resUrl, setResUrl] = useState("");
  const [resNote, setResNote] = useState("");
  const [resOpen, setResOpen] = useState(false);

  // Invite modal & Delete confirm
  const [inviteOpen, setInviteOpen] = useState(false);
  const [friends, setFriends] = useState<Array<{ uid: string; displayName: string; username: string | null }>>([]);
  const [selectedFriends, setSelectedFriends] = useState<Set<string>>(new Set());
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await workspaceRequest<{ workspace: CollabWorkspace; messages: CollabMessage[] }>(
        `collab?action=detail&workspaceId=${encodeURIComponent(workspaceId)}`
      );
      setWorkspace(res.workspace);
      setMessages(res.messages || []);
    } catch (err: any) {
      setError(err?.message || "Could not load collaborative workspace.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    if (!authLoading && user) void loadDetail();
    else if (!authLoading && !user) setLoading(false);
  }, [authLoading, user, loadDetail]);

  // Real-time listeners for workspace doc and messages
  useEffect(() => {
    if (!user || !workspaceId) return;
    let unsubWs: (() => void) | undefined;
    let unsubMsgs: (() => void) | undefined;

    initFirebase().then(({ db }) => {
      if (!db) return;
      unsubWs = onSnapshot(
        doc(db, "collabWorkspaces", workspaceId),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            setWorkspace({
              id: snap.id,
              name: d.name || "Shared Space",
              description: d.description || "",
              topic: d.topic || "",
              ownerId: d.ownerId,
              memberIds: d.memberIds || [],
              members: d.members || {},
              sharedGoals: d.sharedGoals || [],
              sharedResources: d.sharedResources || [],
            });
          }
        },
        () => {}
      );

      const q = query(
        collection(db, "collabWorkspaces", workspaceId, "messages"),
        orderBy("createdAt", "asc"),
        limit(80)
      );
      unsubMsgs = onSnapshot(
        q,
        (snap) => {
          setMessages(
            snap.docs.map((d) => {
              const m = d.data();
              const ts = m.createdAt?.toDate ? m.createdAt.toDate().toISOString() : m.createdAt || null;
              return {
                id: d.id,
                senderId: m.senderId,
                senderName: m.senderName || "Learner",
                role: m.role === "assistant" ? "assistant" : "user",
                content: m.content || "",
                createdAt: ts,
              };
            })
          );
        },
        () => {}
      );
    });

    return () => {
      unsubWs?.();
      unsubMsgs?.();
    };
  }, [user, workspaceId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgInput.trim() || sending) return;
    const content = msgInput.trim();
    setMsgInput("");
    setSending(true);
    setError(null);
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: {
          action: "send_message",
          workspaceId,
          content,
          askAi,
        },
      });
    } catch (err: any) {
      setError(err?.message || "Could not send message.");
      setMsgInput(content);
    } finally {
      setSending(false);
    }
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalInput.trim()) return;
    const title = goalInput.trim();
    setGoalInput("");
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: { action: "add_goal", workspaceId, title },
      });
    } catch (err: any) {
      setError(err?.message || "Could not add goal.");
    }
  };

  const handleToggleGoal = async (goalId: string) => {
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: { action: "toggle_goal", workspaceId, goalId },
      });
    } catch {}
  };

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resTitle.trim()) return;
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: {
          action: "add_resource",
          workspaceId,
          title: resTitle.trim(),
          url: resUrl.trim() || null,
          note: resNote.trim(),
        },
      });
      setResTitle("");
      setResUrl("");
      setResNote("");
      setResOpen(false);
    } catch (err: any) {
      setError(err?.message || "Could not add resource.");
    }
  };

  const openInviteModal = async () => {
    setInviteOpen(true);
    setSelectedFriends(new Set());
    try {
      const res = await workspaceRequest<{ friends: Array<{ uid: string; displayName: string; username: string | null }> }>(
        "social?action=overview"
      );
      const memberSet = new Set(workspace?.memberIds || []);
      setFriends((res.friends || []).filter((f) => !memberSet.has(f.uid)));
    } catch {
      setFriends([]);
    }
  };

  const handleSendInvites = async () => {
    if (!selectedFriends.size) return;
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: {
          action: "invite_friends",
          workspaceId,
          inviteeUids: Array.from(selectedFriends),
        },
      });
      setInviteOpen(false);
    } catch (err: any) {
      setError(err?.message || "Could not send invitations.");
    }
  };

  const handleLeaveOrDelete = async () => {
    if (!workspace) return;
    const isOwner = workspace.ownerId === user?.uid;
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: {
          action: isOwner ? "delete_workspace" : "leave_workspace",
          workspaceId,
        },
      });
      router.push("/collab");
    } catch (err: any) {
      setError(err?.message || "Action failed.");
    }
  };

  const goalStats = useMemo(() => {
    const total = workspace?.sharedGoals.length || 0;
    const done = workspace?.sharedGoals.filter((g) => g.done).length || 0;
    const pct = total ? Math.round((done / total) * 100) : 0;
    return { total, done, pct };
  }, [workspace?.sharedGoals]);

  const isOwner = workspace?.ownerId === user?.uid;

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Shared Spaces", href: "/collab" },
          { label: workspace?.name || "Workspace" },
        ]}
        actions={
          workspace ? (
            <>
              <button type="button" className="ws-btn ws-btn-sm ws-btn-primary" onClick={openInviteModal}>
                <IconUserPlus size={14} />
                <span>Invite Friends</span>
              </button>
              <button
                type="button"
                className="ws-btn ws-btn-sm"
                onClick={() => setDeleteConfirm(true)}
              >
                {isOwner ? "Delete Space" : "Leave Space"}
              </button>
            </>
          ) : null
        }
      />

      <div className="ws-scroll">
        <div className="ws-container">
          {error ? <ErrorBanner message={error} onRetry={loadDetail} /> : null}

          {loading ? (
            <LoadingBlock rows={5} />
          ) : workspace ? (
            <div className="la-collab-layout">
              {/* LEFT / MAIN: Shared AI Chat & Collaborative Discussion */}
              <section className="ws-panel la-collab-chat-panel">
                <header className="la-collab-chat-head">
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <h1 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{workspace.name}</h1>
                      {workspace.topic ? <span className="ws-pill">{workspace.topic}</span> : null}
                    </div>
                    {workspace.description ? (
                      <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                        {workspace.description}
                      </p>
                    ) : null}
                  </div>
                </header>

                <div className="la-collab-messages">
                  {messages.length === 0 ? (
                    <EmptyState
                      icon={<IconSparkles size={24} />}
                      title="Shared AI Learning Space"
                      description="Ask a question to the group AI tutor or discuss concepts with your friends. Private chats and personal accounts remain completely private."
                    />
                  ) : (
                    messages.map((m) => {
                      const isAi = m.role === "assistant";
                      const isMine = m.senderId === user?.uid;
                      return (
                        <div
                          key={m.id}
                          className={`la-collab-msg ${isAi ? "is-ai" : isMine ? "is-mine" : "is-peer"}`}
                        >
                          <div className="la-collab-msg-sender">
                            {isAi ? (
                              <>
                                <IconSparkles size={12} /> <span>Learning Allied AI</span>
                              </>
                            ) : (
                              <span>{m.senderName}</span>
                            )}
                            {m.createdAt ? (
                              <span style={{ opacity: 0.6 }}>{formatRelativeDate(m.createdAt)}</span>
                            ) : null}
                          </div>
                          {isAi ? (
                            <div className="la-collab-msg-body">
                              <MarkdownView content={m.content} />
                            </div>
                          ) : (
                            <div className="la-collab-msg-body">{m.content}</div>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                <form className="la-collab-composer" onSubmit={handleSendMessage}>
                  <div className="la-collab-ai-toggle">
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={askAi}
                        onChange={(e) => setAskAi(e.target.checked)}
                      />
                      <IconSparkles size={13} />
                      <span>Ask Shared AI Tutor to reply</span>
                    </label>
                  </div>
                  <div className="la-collab-composer-row">
                    <input
                      type="text"
                      className="ws-input"
                      placeholder={
                        askAi
                          ? "Ask the shared AI tutor or discuss with the group…"
                          : "Send a message to group members…"
                      }
                      value={msgInput}
                      onChange={(e) => setMsgInput(e.target.value)}
                      maxLength={2500}
                    />
                    <button
                      type="submit"
                      className="ws-btn ws-btn-primary ws-btn-sm"
                      disabled={sending || !msgInput.trim()}
                    >
                      <IconSend size={14} />
                      <span>{sending ? "Sending…" : "Send"}</span>
                    </button>
                  </div>
                </form>
              </section>

              {/* RIGHT SIDEBAR: Participants, Shared Goals, Shared Resources */}
              <aside className="la-collab-side">
                {/* Participants */}
                <section className="ws-panel la-collab-side-card">
                  <div className="la-pub-card-head">
                    <IconUsers size={15} />
                    <h3>Participants ({workspace.memberIds.length})</h3>
                  </div>
                  <div className="la-collab-members">
                    {Object.values(workspace.members || {}).map((mem) => (
                      <Link
                        key={mem.uid}
                        href={`/u/${encodeURIComponent(mem.username || mem.uid)}`}
                        className="la-collab-member-row"
                      >
                        <div className="la-social-avatar-fallback" style={{ width: 28, height: 28, fontSize: 12 }}>
                          {(mem.displayName || "L").charAt(0).toUpperCase()}
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 500 }}>{mem.displayName}</div>
                          {mem.username ? (
                            <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>@{mem.username}</div>
                          ) : null}
                        </div>
                        {mem.role === "owner" ? <span className="ws-pill">Owner</span> : null}
                      </Link>
                    ))}
                  </div>
                </section>

                {/* Shared Learning Goals */}
                <section className="ws-panel la-collab-side-card">
                  <div className="la-pub-card-head" style={{ justifyContent: "space-between" }}>
                    <h3>Shared Goals</h3>
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {goalStats.done}/{goalStats.total} ({goalStats.pct}%)
                    </span>
                  </div>
                  <div className="la-progress-bar">
                    <div className="la-progress-fill" style={{ width: `${goalStats.pct}%` }} />
                  </div>

                  <div className="la-collab-goals-list">
                    {workspace.sharedGoals.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        className={`la-collab-goal-row ${g.done ? "is-done" : ""}`}
                        onClick={() => handleToggleGoal(g.id)}
                      >
                        <span className="la-goal-check">{g.done ? <IconCheck size={12} /> : null}</span>
                        <div style={{ textAlign: "left", flex: 1 }}>
                          <div className="la-goal-title">{g.title}</div>
                          {g.done && g.completedByName ? (
                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                              Completed by {g.completedByName}
                            </div>
                          ) : null}
                        </div>
                      </button>
                    ))}
                  </div>

                  <form onSubmit={handleAddGoal} style={{ display: "flex", gap: 6, marginTop: 8 }}>
                    <input
                      type="text"
                      className="ws-input"
                      placeholder="Add shared goal…"
                      value={goalInput}
                      onChange={(e) => setGoalInput(e.target.value)}
                      maxLength={160}
                    />
                    <button type="submit" className="ws-btn ws-btn-sm">
                      Add
                    </button>
                  </form>
                </section>

                {/* Shared Resources */}
                <section className="ws-panel la-collab-side-card">
                  <div className="la-pub-card-head" style={{ justifyContent: "space-between" }}>
                    <h3>Shared Resources</h3>
                    <button type="button" className="ws-btn ws-btn-sm ws-btn-ghost" onClick={() => setResOpen((v) => !v)}>
                      {resOpen ? "Close" : "+ Add"}
                    </button>
                  </div>

                  {resOpen ? (
                    <form onSubmit={handleAddResource} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                      <input
                        type="text"
                        className="ws-input"
                        placeholder="Resource title"
                        required
                        value={resTitle}
                        onChange={(e) => setResTitle(e.target.value)}
                      />
                      <input
                        type="url"
                        className="ws-input"
                        placeholder="https://… (optional)"
                        value={resUrl}
                        onChange={(e) => setResUrl(e.target.value)}
                      />
                      <input
                        type="text"
                        className="ws-input"
                        placeholder="Short note (optional)"
                        value={resNote}
                        onChange={(e) => setResNote(e.target.value)}
                      />
                      <button type="submit" className="ws-btn ws-btn-sm ws-btn-primary">
                        Save Resource
                      </button>
                    </form>
                  ) : null}

                  <div className="la-collab-res-list">
                    {workspace.sharedResources.length === 0 ? (
                      <p style={{ fontSize: 12.5, color: "var(--text-muted)", margin: "6px 0 0" }}>
                        No shared resources yet.
                      </p>
                    ) : (
                      workspace.sharedResources.map((r) => (
                        <div key={r.id} className="la-collab-res-item">
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <IconLink size={13} />
                            {r.url ? (
                              <a href={r.url} target="_blank" rel="noreferrer" style={{ fontWeight: 500, fontSize: 13 }}>
                                {r.title}
                              </a>
                            ) : (
                              <strong style={{ fontSize: 13 }}>{r.title}</strong>
                            )}
                          </div>
                          {r.note ? (
                            <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>
                              {r.note}
                            </p>
                          ) : null}
                          <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                            Added by {r.addedByName}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </aside>
            </div>
          ) : null}
        </div>
      </div>

      {/* INVITE MODAL */}
      {inviteOpen ? (
        <div className="la-modal-backdrop" onClick={() => setInviteOpen(false)}>
          <div className="ws-panel la-modal" onClick={(e) => e.stopPropagation()}>
            <div className="la-modal-head">
              <h3>Invite Friends to {workspace?.name}</h3>
              <button type="button" className="ws-btn ws-btn-sm ws-btn-ghost" onClick={() => setInviteOpen(false)}>
                <IconX size={15} />
              </button>
            </div>
            <div className="la-modal-body">
              {friends.length === 0 ? (
                <p style={{ fontSize: 13, color: "var(--text-muted)", margin: 0 }}>
                  All your current friends are already members, or you haven&apos;t added friends yet.
                </p>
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
                          <span>
                            <strong>{f.displayName}</strong>{" "}
                            {f.username ? <span style={{ color: "var(--text-muted)" }}>@{f.username}</span> : null}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <div className="la-modal-foot">
                    <button
                      type="button"
                      className="ws-btn ws-btn-primary ws-btn-sm"
                      disabled={selectedFriends.size === 0}
                      onClick={handleSendInvites}
                    >
                      Send Invitations
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteConfirm}
        title={isOwner ? "Delete Shared Space?" : "Leave Shared Space?"}
        description={
          isOwner
            ? "This permanently deletes the collaborative workspace and its shared messages for all members."
            : "You will no longer have access to this shared workspace unless invited again."
        }
        confirmLabel={isOwner ? "Delete" : "Leave"}
        danger
        onConfirm={handleLeaveOrDelete}
        onCancel={() => setDeleteConfirm(false)}
      />
    </div>
  );
}
