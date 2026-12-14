"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { useAuth } from "@/components/AuthContext";
import { initFirebase } from "@/lib/firebase";
import { workspaceRequest } from "@/lib/workspace/client";
import {
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";
import {
  IconBan,
  IconCheck,
  IconCheckDouble,
  IconFlag,
  IconFolderPlus,
  IconMessageCircle,
  IconSearch,
  IconSend,
  IconSparkles,
  IconTrophy,
  IconUsers,
  IconX,
} from "./SocialSvgs";

interface Partner {
  uid: string;
  username: string | null;
  displayName: string;
  photoURL: string | null;
  headline?: string;
}

interface Conversation {
  id: string;
  participants: string[];
  partner: Partner | null;
  lastMessageText: string;
  lastMessageType: string;
  lastMessageSenderId: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  updatedAt: string | null;
}

interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  type: "text" | "live_practice_score" | "ai_chat" | "achievement";
  text: string;
  payload: any;
  readBy: string[];
  createdAt: string | null;
}

interface ShareableData {
  livePracticeResults: any[];
  aiChats: Array<{ chatId: string; title: string; mode: string; messageCount: number; updatedAt: string | null }>;
  achievements: Array<{ id: string; title: string; subtitle: string; metric: string }>;
}

function formatMsgTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function MessagesView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(searchParams?.get("c") || null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [convSearch, setConvSearch] = useState("");

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(true);

  // Share modal state
  const [shareModal, setShareModal] = useState<"score" | "ai_chat" | "achievement" | null>(null);
  const [shareables, setShareables] = useState<ShareableData | null>(null);
  const [loadingShareables, setLoadingShareables] = useState(false);
  const [selectedScore, setSelectedScore] = useState<any | null>(null);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [chatPreviewMsgs, setChatPreviewMsgs] = useState<Array<{ id: string; role: string; content: string }>>([]);
  const [selectedMsgIds, setSelectedMsgIds] = useState<Set<string>>(new Set());
  const [shareNote, setShareNote] = useState("");

  // Inspect shared score or AI chat modal
  const [inspectPayload, setInspectPayload] = useState<{ type: "score" | "ai_chat"; data: any } | null>(null);

  // Start new chat with friend modal
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [friendsList, setFriendsList] = useState<Partner[]>([]);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const res = await workspaceRequest<{ conversations: Conversation[] }>("messages?action=conversations");
      setConversations(res.conversations || []);
      if (!activeId && res.conversations?.length) {
        setActiveId(res.conversations[0].id);
      }
    } catch (err: any) {
      setError(err?.message || "Could not load conversations.");
    } finally {
      setLoadingList(false);
    }
  }, [activeId]);

  useEffect(() => {
    if (!authLoading && user) void loadConversations();
    else if (!authLoading && !user) setLoadingList(false);
  }, [authLoading, user, loadConversations]);

  // Real-time conversation list listener (skips initial fire to avoid duplicate fetch)
  useEffect(() => {
    if (!user) return;
    let unsub: (() => void) | undefined;
    let isFirst = true;
    initFirebase().then(({ db }) => {
      if (!db) return;
      const q = query(
        collection(db, "friendConversations"),
        where("participants", "array-contains", user.uid),
        orderBy("updatedAt", "desc"),
        limit(40)
      );
      unsub = onSnapshot(
        q,
        () => {
          if (isFirst) {
            isFirst = false;
            return;
          }
          void workspaceRequest<{ conversations: Conversation[] }>("messages?action=conversations")
            .then((res) => setConversations(res.conversations || []))
            .catch(() => {});
        },
        () => {}
      );
    });
    return () => unsub?.();
  }, [user]);

  // Real-time active conversation messages listener
  useEffect(() => {
    if (!user || !activeId) {
      setMessages([]);
      return;
    }
    let unsub: (() => void) | undefined;
    setLoadingMsgs(true);

    // Initial fetch + mark read
    void workspaceRequest<{ messages: ChatMessage[] }>(
      `messages?action=messages&conversationId=${encodeURIComponent(activeId)}`
    )
      .then((res) => {
        setMessages(res.messages || []);
        setLoadingMsgs(false);
        return workspaceRequest("messages", {
          method: "POST",
          body: { action: "mark_read", conversationId: activeId },
        });
      })
      .catch(() => setLoadingMsgs(false));

    initFirebase().then(({ db }) => {
      if (!db) return;
      const q = query(
        collection(db, "friendConversations", activeId, "messages"),
        orderBy("createdAt", "desc"),
        limit(60)
      );
      unsub = onSnapshot(
        q,
        (snap) => {
          const next = snap.docs
            .map((d) => {
              const m = d.data();
              const ts = m.createdAt?.toDate ? m.createdAt.toDate().toISOString() : m.createdAt || null;
              return {
                id: d.id,
                conversationId: m.conversationId || activeId,
                senderId: m.senderId,
                type: m.type || "text",
                text: m.text || "",
                payload: m.payload || null,
                readBy: Array.isArray(m.readBy) ? m.readBy : [],
                createdAt: ts,
              } as ChatMessage;
            })
            .reverse();
          setMessages(next);
          setLoadingMsgs(false);
        },
        () => setLoadingMsgs(false)
      );
    });

    return () => unsub?.();
  }, [user, activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeId]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeId) || null,
    [conversations, activeId]
  );

  const filteredConvs = useMemo(() => {
    if (!convSearch.trim()) return conversations;
    const q = convSearch.toLowerCase();
    return conversations.filter(
      (c) =>
        (c.partner?.displayName || "").toLowerCase().includes(q) ||
        (c.partner?.username || "").toLowerCase().includes(q) ||
        c.lastMessageText.toLowerCase().includes(q)
    );
  }, [conversations, convSearch]);

  const sharedItemsInConv = useMemo(
    () => messages.filter((m) => m.type !== "text"),
    [messages]
  );

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !draft.trim() || sending) return;
    const text = draft.trim();
    setDraft("");
    setSending(true);
    try {
      await workspaceRequest("messages", {
        method: "POST",
        body: { action: "send_message", conversationId: activeId, type: "text", text },
      });
    } catch (err: any) {
      setError(err?.message || "Failed to send message.");
      setDraft(text);
    } finally {
      setSending(false);
    }
  };

  const openShareModal = async (kind: "score" | "ai_chat" | "achievement") => {
    setPlusOpen(false);
    setShareModal(kind);
    setSelectedScore(null);
    setSelectedChatId(null);
    setChatPreviewMsgs([]);
    setShareNote("");
    setLoadingShareables(true);
    try {
      const res = await workspaceRequest<ShareableData>("messages?action=shareable_items");
      setShareables(res);
    } catch (err: any) {
      setError(err?.message || "Could not load shareable items.");
    } finally {
      setLoadingShareables(false);
    }
  };

  const loadChatPreview = async (chatId: string) => {
    setSelectedChatId(chatId);
    try {
      const res = await workspaceRequest<{ messages: Array<{ id: string; role: string; content: string }> }>(
        `messages?action=chat_preview&chatId=${encodeURIComponent(chatId)}`
      );
      setChatPreviewMsgs(res.messages || []);
      setSelectedMsgIds(new Set((res.messages || []).slice(-6).map((m) => m.id)));
    } catch {
      setChatPreviewMsgs([]);
    }
  };

  const sendSharedItem = async (body: Record<string, any>) => {
    if (!activeId) return;
    setSending(true);
    try {
      await workspaceRequest("messages", {
        method: "POST",
        body: { action: "send_message", conversationId: activeId, ...body },
      });
      setShareModal(null);
    } catch (err: any) {
      setError(err?.message || "Could not share item.");
    } finally {
      setSending(false);
    }
  };

  const handleOpenNewChat = async () => {
    setNewChatOpen(true);
    try {
      const res = await workspaceRequest<{ friends: Partner[] }>("social?action=overview");
      setFriendsList(res.friends || []);
    } catch {}
  };

  const startConversationWithFriend = async (friendUid: string) => {
    try {
      const res = await workspaceRequest<{ conversation: Conversation }>("messages", {
        method: "POST",
        body: { action: "open_conversation", friendUid },
      });
      setNewChatOpen(false);
      setActiveId(res.conversation.id);
      await loadConversations();
    } catch (err: any) {
      setError(err?.message || "Could not start chat.");
    }
  };

  const handleCreateCollabWithPartner = async () => {
    if (!activeConv?.partner) return;
    try {
      const res = await workspaceRequest<{ workspace: { id: string } }>("collab", {
        method: "POST",
        body: {
          action: "create_workspace",
          name: `${activeConv.partner.displayName} & Me`,
          topic: "Shared Learning",
          inviteeUids: [activeConv.partner.uid],
        },
      });
      router.push(`/collab/${encodeURIComponent(res.workspace.id)}`);
    } catch (err: any) {
      setError(err?.message || "Could not create shared space.");
    }
  };

  const handleReportMessage = async (msg: ChatMessage) => {
    if (!activeConv?.partner) return;
    try {
      await workspaceRequest("social", {
        method: "POST",
        body: {
          action: "report_message",
          targetUid: msg.senderId,
          messageId: msg.id,
          conversationId: msg.conversationId,
          reason: "Inappropriate message",
          details: msg.text?.slice(0, 200) || "",
        },
      });
      alert("Message reported to Learning Allied safety team.");
    } catch {}
  };

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[{ label: "Workspace", href: "/home" }, { label: "Messages" }]}
        actions={
          <button type="button" className="ws-btn ws-btn-sm ws-btn-primary" onClick={handleOpenNewChat}>
            <IconMessageCircle size={14} />
            <span>New Chat</span>
          </button>
        }
      />

      {error ? (
        <div style={{ padding: "8px 16px" }}>
          <ErrorBanner message={error} onRetry={loadConversations} />
        </div>
      ) : null}

      <div className="la-chat-3col">
        {/* LEFT COLUMN: Conversations */}
        <aside className={`la-chat-list-pane ${activeId ? "is-hidden-mobile" : ""}`}>
          <div className="la-chat-list-head">
            <div className="la-username-input-wrap" style={{ padding: "6px 10px" }}>
              <IconSearch size={14} />
              <input
                type="text"
                className="la-username-input"
                placeholder="Search conversations…"
                value={convSearch}
                onChange={(e) => setConvSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="la-chat-list-scroll">
            {loadingList ? (
              <LoadingBlock rows={4} />
            ) : filteredConvs.length === 0 ? (
              <div style={{ padding: 20 }}>
                <EmptyState
                  icon={<IconUsers size={22} />}
                  title="No conversations yet"
                  description="Start a chat with any accepted friend."
                  action={
                    <button type="button" className="ws-btn ws-btn-sm ws-btn-primary" onClick={handleOpenNewChat}>
                      Message a Friend
                    </button>
                  }
                />
              </div>
            ) : (
              filteredConvs.map((c) => {
                const isSelected = c.id === activeId;
                const p = c.partner;
                const initial = (p?.displayName || "F").charAt(0).toUpperCase();
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`la-conv-item ${isSelected ? "is-active" : ""}`}
                    onClick={() => setActiveId(c.id)}
                  >
                    {p?.photoURL ? (
                      <img src={p.photoURL} alt={p.displayName} className="la-social-avatar" />
                    ) : (
                      <div className="la-social-avatar-fallback">{initial}</div>
                    )}
                    <div className="la-conv-meta">
                      <div className="la-conv-top">
                        <span className="la-conv-name">{p?.displayName || "Friend"}</span>
                        <span className="la-conv-time">
                          {c.lastMessageAt ? formatRelativeDate(c.lastMessageAt) : ""}
                        </span>
                      </div>
                      <div className="la-conv-bottom">
                        <span className="la-conv-preview">
                          {c.lastMessageText || "No messages yet"}
                        </span>
                        {c.unreadCount > 0 ? (
                          <span className="la-unread-badge">{c.unreadCount}</span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* CENTER COLUMN: Active Chat */}
        <main className={`la-chat-main-pane ${!activeId ? "is-hidden-mobile" : ""}`}>
          {!activeConv ? (
            <div style={{ margin: "auto", padding: 32 }}>
              <EmptyState
                icon={<IconMessageCircle size={26} />}
                title="Select a conversation"
                description="Choose a friend on the left or start a new chat to share Live Practice results, AI conversations, and study together."
                action={
                  <button type="button" className="ws-btn ws-btn-sm ws-btn-primary" onClick={handleOpenNewChat}>
                    Start New Chat
                  </button>
                }
              />
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <header className="la-chat-main-head">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <button
                    type="button"
                    className="ws-btn ws-btn-sm ws-btn-ghost la-mobile-only"
                    onClick={() => setActiveId(null)}
                  >
                    ←
                  </button>
                  {activeConv.partner?.photoURL ? (
                    <img
                      src={activeConv.partner.photoURL}
                      alt={activeConv.partner.displayName}
                      className="la-social-avatar"
                    />
                  ) : (
                    <div className="la-social-avatar-fallback">
                      {(activeConv.partner?.displayName || "F").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>
                      <Link
                        href={`/u/${encodeURIComponent(
                          activeConv.partner?.username || activeConv.partner?.uid || ""
                        )}`}
                      >
                        {activeConv.partner?.displayName}
                      </Link>
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {activeConv.partner?.username ? `@${activeConv.partner.username}` : "Friend"}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button
                    type="button"
                    className="ws-btn ws-btn-sm"
                    onClick={handleCreateCollabWithPartner}
                    title="Create Collaborative Learning Space"
                  >
                    <IconFolderPlus size={14} />
                    <span className="ws-btn-label">Shared Space</span>
                  </button>
                  <button
                    type="button"
                    className="ws-btn ws-btn-sm ws-btn-ghost la-desktop-only"
                    onClick={() => setInfoOpen((v) => !v)}
                  >
                    Info
                  </button>
                </div>
              </header>

              {/* Messages Stream */}
              <div className="la-chat-messages-scroll">
                {loadingMsgs ? (
                  <LoadingBlock rows={4} />
                ) : messages.length === 0 ? (
                  <EmptyState
                    title={`Say hello to ${activeConv.partner?.displayName}`}
                    description="Send a message or click + to share a Live Practice score or AI conversation."
                  />
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === user?.uid;
                    const isRead =
                      isMine &&
                      activeConv.partner?.uid &&
                      m.readBy?.includes(activeConv.partner.uid);

                    return (
                      <div key={m.id} className={`la-msg-row ${isMine ? "is-mine" : "is-theirs"}`}>
                        {!isMine ? (
                          activeConv.partner?.photoURL ? (
                            <img
                              src={activeConv.partner.photoURL}
                              alt={activeConv.partner.displayName}
                              className="la-msg-avatar"
                            />
                          ) : (
                            <div className="la-msg-avatar-fallback">
                              {(activeConv.partner?.displayName || "F").charAt(0).toUpperCase()}
                            </div>
                          )
                        ) : null}

                        <div className={`la-msg-bubble ${isMine ? "is-mine" : "is-theirs"}`}>
                          {!isMine ? (
                            <div className="la-msg-sender-name">
                              {activeConv.partner?.displayName || "Friend"}
                            </div>
                          ) : null}
                          {m.type === "live_practice_score" && m.payload ? (
                            <div className="la-embed-card">
                              <div className="la-embed-head">
                                <IconTrophy size={15} />
                                <span>Live Practice Result</span>
                              </div>
                              <div className="la-embed-score-row">
                                <div className="la-score-ring" style={{ width: 44, height: 44, fontSize: 15 }}>
                                  {m.payload.overallScore}
                                </div>
                                <div>
                                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                                    {m.payload.categoryLabel}
                                  </div>
                                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                                    {m.payload.objective}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                className="ws-btn ws-btn-sm"
                                style={{ marginTop: 8, width: "100%" }}
                                onClick={() => setInspectPayload({ type: "score", data: m.payload })}
                              >
                                View Full Feedback
                              </button>
                            </div>
                          ) : m.type === "ai_chat" && m.payload ? (
                            <div className="la-embed-card">
                              <div className="la-embed-head">
                                <IconSparkles size={15} />
                                <span>Shared AI Conversation</span>
                              </div>
                              <div style={{ fontWeight: 600, fontSize: 13.5, marginTop: 4 }}>
                                {m.payload.chatTitle}
                              </div>
                              {m.payload.note ? (
                                <p style={{ fontSize: 12.5, margin: "4px 0 0", opacity: 0.85 }}>
                                  {m.payload.note}
                                </p>
                              ) : null}
                              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                                {m.payload.messages?.length || 0} shared messages
                              </div>
                              <button
                                type="button"
                                className="ws-btn ws-btn-sm"
                                style={{ marginTop: 8, width: "100%" }}
                                onClick={() => setInspectPayload({ type: "ai_chat", data: m.payload })}
                              >
                                Read Conversation
                              </button>
                            </div>
                          ) : m.type === "achievement" && m.payload ? (
                            <div className="la-embed-card">
                              <div className="la-embed-head">
                                <IconTrophy size={15} />
                                <span>Learning Achievement</span>
                              </div>
                              <div style={{ fontWeight: 600, fontSize: 14, marginTop: 4 }}>
                                {m.payload.title}
                              </div>
                              <div style={{ fontSize: 12, opacity: 0.8 }}>{m.payload.subtitle}</div>
                            </div>
                          ) : (
                            <div className="la-msg-text">{m.text}</div>
                          )}

                          <div className="la-msg-meta">
                            <span>{formatMsgTime(m.createdAt)}</span>
                            {isMine ? (
                              isRead ? (
                                <IconCheckDouble size={12} />
                              ) : (
                                <IconCheck size={12} />
                              )
                            ) : (
                              <button
                                type="button"
                                className="la-msg-report-btn"
                                title="Report message"
                                onClick={() => handleReportMessage(m)}
                              >
                                <IconFlag size={11} />
                              </button>
                            )}
                          </div>
                        </div>

                        {isMine ? (
                          user?.photoURL ? (
                            <img
                              src={user.photoURL}
                              alt={user.displayName || "You"}
                              className="la-msg-avatar"
                            />
                          ) : (
                            <div className="la-msg-avatar-fallback">
                              {(user?.displayName || user?.email || "Y").charAt(0).toUpperCase()}
                            </div>
                          )
                        ) : null}
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Composer with + Attachment Menu */}
              <div className="la-chat-composer-wrap">
                {plusOpen ? (
                  <div className="ws-panel la-plus-menu">
                    <button
                      type="button"
                      className="la-plus-item"
                      onClick={() => openShareModal("score")}
                    >
                      <IconTrophy size={16} />
                      <div>
                        <div className="la-plus-title">Share Live Practice Score</div>
                        <div className="la-plus-sub">Send a verified simulation result &amp; feedback</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="la-plus-item"
                      onClick={() => openShareModal("ai_chat")}
                    >
                      <IconSparkles size={16} />
                      <div>
                        <div className="la-plus-title">Share AI Chat</div>
                        <div className="la-plus-sub">Preview &amp; select messages to share safely</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="la-plus-item"
                      onClick={() => openShareModal("achievement")}
                    >
                      <IconTrophy size={16} />
                      <div>
                        <div className="la-plus-title">Share Learning Achievement</div>
                        <div className="la-plus-sub">Share your personal best or active streak</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="la-plus-item"
                      onClick={() => {
                        setPlusOpen(false);
                        void handleCreateCollabWithPartner();
                      }}
                    >
                      <IconFolderPlus size={16} />
                      <div>
                        <div className="la-plus-title">Create Shared Space</div>
                        <div className="la-plus-sub">Start a collaborative dashboard with {activeConv.partner?.displayName}</div>
                      </div>
                    </button>
                  </div>
                ) : null}

                <form className="la-chat-composer" onSubmit={handleSendText}>
                  <button
                    type="button"
                    className={`la-composer-plus-btn ${plusOpen ? "is-open" : ""}`}
                    aria-label="Share learning items"
                    onClick={() => setPlusOpen((v) => !v)}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </button>
                  <input
                    type="text"
                    className="la-composer-input"
                    placeholder={`Message ${activeConv.partner?.displayName || "friend"}…`}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    maxLength={2000}
                  />
                  <button
                    type="submit"
                    className="ws-btn ws-btn-primary ws-btn-sm"
                    disabled={sending || !draft.trim()}
                    aria-label="Send message"
                  >
                    <IconSend size={14} />
                  </button>
                </form>
              </div>
            </>
          )}
        </main>

        {/* RIGHT COLUMN: Two-Card Chat Info & Participants Panel (matching reference) */}
        {activeConv && infoOpen ? (
          <aside className="la-chat-info-pane la-desktop-only">
            <div className="ws-panel la-info-card">
              <div className="la-info-card-head">
                <strong>Chat Info</strong>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm ws-btn-ghost"
                  aria-label="Close info panel"
                  onClick={() => setInfoOpen(false)}
                >
                  <IconX size={14} />
                </button>
              </div>
              <div className="la-info-stat-list">
                <div className="la-info-stat-row">
                  <IconTrophy size={14} />
                  <span>Live Practice Scores</span>
                  <strong>{sharedItemsInConv.filter((i) => i.type === "live_practice_score").length}</strong>
                </div>
                <div className="la-info-stat-row">
                  <IconSparkles size={14} />
                  <span>AI Conversations</span>
                  <strong>{sharedItemsInConv.filter((i) => i.type === "ai_chat").length}</strong>
                </div>
                <div className="la-info-stat-row">
                  <IconFolderPlus size={14} />
                  <span>Achievements</span>
                  <strong>{sharedItemsInConv.filter((i) => i.type === "achievement").length}</strong>
                </div>
              </div>

              {sharedItemsInConv.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
                  {sharedItemsInConv.slice(-4).reverse().map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="ws-panel la-info-shared-item"
                      onClick={() => {
                        if (item.type === "live_practice_score") {
                          setInspectPayload({ type: "score", data: item.payload });
                        } else if (item.type === "ai_chat") {
                          setInspectPayload({ type: "ai_chat", data: item.payload });
                        }
                      }}
                    >
                      <strong>
                        {item.type === "live_practice_score"
                          ? `${item.payload?.categoryLabel} (${item.payload?.overallScore}/100)`
                          : item.type === "ai_chat"
                          ? item.payload?.chatTitle
                          : item.payload?.title}
                      </strong>
                      <span>{formatRelativeDate(item.createdAt)}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="ws-panel la-info-card la-info-card-members">
              <div className="la-info-card-head">
                <strong>2 participants</strong>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <Link
                  href={`/u/${encodeURIComponent(
                    activeConv.partner?.username || activeConv.partner?.uid || ""
                  )}`}
                  className="la-info-member-row"
                >
                  {activeConv.partner?.photoURL ? (
                    <img
                      src={activeConv.partner.photoURL}
                      alt={activeConv.partner.displayName}
                      className="la-msg-avatar"
                    />
                  ) : (
                    <div className="la-msg-avatar-fallback">
                      {(activeConv.partner?.displayName || "F").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{activeConv.partner?.displayName}</div>
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                      {activeConv.partner?.username ? `@${activeConv.partner.username}` : "Friend"}
                    </div>
                  </div>
                  <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Profile →</span>
                </Link>

                <div className="la-info-member-row">
                  {user?.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || "You"}
                      className="la-msg-avatar"
                    />
                  ) : (
                    <div className="la-msg-avatar-fallback">
                      {(user?.displayName || user?.email || "Y").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{user?.displayName || "You"}</div>
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>You</div>
                  </div>
                </div>
              </div>

              {activeConv.partner ? (
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  style={{ width: "100%", color: "var(--rose)", marginTop: "auto" }}
                  onClick={async () => {
                    await workspaceRequest("social", {
                      method: "POST",
                      body: { action: "block_user", targetUid: activeConv.partner!.uid },
                    });
                    setActiveId(null);
                    void loadConversations();
                  }}
                >
                  <IconBan size={13} />
                  <span>Block User</span>
                </button>
              ) : null}
            </div>
          </aside>
        ) : null}
      </div>

      {/* SHARE MODAL */}
      {shareModal ? (
        <div className="la-modal-backdrop" onClick={() => setShareModal(null)}>
          <div className="ws-panel la-modal" onClick={(e) => e.stopPropagation()}>
            <div className="la-modal-head">
              <h3>
                {shareModal === "score"
                  ? "Share Live Practice Score"
                  : shareModal === "ai_chat"
                  ? "Share AI Conversation"
                  : "Share Learning Achievement"}
              </h3>
              <button type="button" className="ws-btn ws-btn-sm ws-btn-ghost" onClick={() => setShareModal(null)}>
                <IconX size={15} />
              </button>
            </div>

            {loadingShareables ? (
              <LoadingBlock rows={3} />
            ) : shareModal === "score" ? (
              <div className="la-modal-body">
                {!shareables?.livePracticeResults?.length ? (
                  <EmptyState
                    title="No completed Live Practice sessions"
                    description="Complete a Live Practice simulation first to share your verified score."
                  />
                ) : (
                  <>
                    <div className="la-share-list">
                      {shareables.livePracticeResults.map((r) => (
                        <button
                          key={r.sessionId}
                          type="button"
                          className={`ws-panel la-share-option ${selectedScore?.sessionId === r.sessionId ? "is-selected" : ""}`}
                          onClick={() => setSelectedScore(r)}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <strong>{r.categoryLabel}</strong>
                            <span className="ws-pill ws-pill-accent">{r.overallScore}/100</span>
                          </div>
                          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                            {r.objective}
                          </div>
                        </button>
                      ))}
                    </div>
                    {selectedScore ? (
                      <div className="ws-panel" style={{ padding: 12, marginTop: 12 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Preview</div>
                        <div style={{ fontSize: 13 }}>
                          {selectedScore.categoryLabel} · <strong>{selectedScore.overallScore}/100</strong>
                        </div>
                        <p style={{ fontSize: 12.5, color: "var(--text-secondary)", margin: "4px 0 0" }}>
                          {selectedScore.overallAssessment}
                        </p>
                      </div>
                    ) : null}
                    <div className="la-modal-foot">
                      <button
                        type="button"
                        className="ws-btn ws-btn-primary ws-btn-sm"
                        disabled={!selectedScore || sending}
                        onClick={() =>
                          sendSharedItem({
                            type: "live_practice_score",
                            sessionId: selectedScore.sessionId,
                          })
                        }
                      >
                        {sending ? "Sending…" : "Send Score Card"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : shareModal === "ai_chat" ? (
              <div className="la-modal-body">
                {!shareables?.aiChats?.length ? (
                  <EmptyState title="No AI chats available" description="Start an AI Chat first to share insights with friends." />
                ) : (
                  <>
                    <div className="la-share-list">
                      {shareables.aiChats.map((c) => (
                        <button
                          key={c.chatId}
                          type="button"
                          className={`ws-panel la-share-option ${selectedChatId === c.chatId ? "is-selected" : ""}`}
                          onClick={() => loadChatPreview(c.chatId)}
                        >
                          <strong>{c.title}</strong>
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {c.messageCount} messages
                          </span>
                        </button>
                      ))}
                    </div>

                    {chatPreviewMsgs.length > 0 ? (
                      <div style={{ marginTop: 12 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                          Select messages to include (private data &amp; system prompts are never shared):
                        </div>
                        <div className="la-chat-preview-list">
                          {chatPreviewMsgs.map((pm) => {
                            const checked = selectedMsgIds.has(pm.id);
                            return (
                              <label key={pm.id} className="la-chat-preview-row">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const next = new Set(selectedMsgIds);
                                    if (checked) next.delete(pm.id);
                                    else next.add(pm.id);
                                    setSelectedMsgIds(next);
                                  }}
                                />
                                <div>
                                  <strong style={{ fontSize: 11.5, textTransform: "uppercase" }}>
                                    {pm.role}:
                                  </strong>{" "}
                                  <span style={{ fontSize: 12.5 }}>{pm.content.slice(0, 160)}</span>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          className="ws-input"
                          style={{ marginTop: 8 }}
                          placeholder="Optional note for your friend…"
                          value={shareNote}
                          onChange={(e) => setShareNote(e.target.value)}
                        />
                      </div>
                    ) : null}

                    <div className="la-modal-foot">
                      <button
                        type="button"
                        className="ws-btn ws-btn-primary ws-btn-sm"
                        disabled={!selectedChatId || selectedMsgIds.size === 0 || sending}
                        onClick={() =>
                          sendSharedItem({
                            type: "ai_chat",
                            chatId: selectedChatId,
                            selectedMessageIds: Array.from(selectedMsgIds),
                            note: shareNote,
                          })
                        }
                      >
                        {sending ? "Sharing…" : "Share Selected Messages"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="la-modal-body">
                {!shareables?.achievements?.length ? (
                  <EmptyState
                    title="No achievements to share yet"
                    description="Complete a Live Practice session or build a learning streak first."
                  />
                ) : (
                  <div className="la-share-list">
                    {shareables.achievements.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className="ws-panel la-share-option"
                        disabled={sending}
                        onClick={() =>
                          sendSharedItem({
                            type: "achievement",
                            title: a.title,
                            subtitle: a.subtitle,
                            metric: a.metric,
                          })
                        }
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong>{a.title}</strong>
                          <span className="ws-pill ws-pill-accent">{a.metric}</span>
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{a.subtitle}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* INSPECT SHARED CARD MODAL */}
      {inspectPayload ? (
        <div className="la-modal-backdrop" onClick={() => setInspectPayload(null)}>
          <div className="ws-panel la-modal" onClick={(e) => e.stopPropagation()}>
            <div className="la-modal-head">
              <h3>
                {inspectPayload.type === "score"
                  ? `${inspectPayload.data.categoryLabel} (${inspectPayload.data.overallScore}/100)`
                  : inspectPayload.data.chatTitle}
              </h3>
              <button type="button" className="ws-btn ws-btn-sm ws-btn-ghost" onClick={() => setInspectPayload(null)}>
                <IconX size={15} />
              </button>
            </div>
            <div className="la-modal-body">
              {inspectPayload.type === "score" ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
                    {inspectPayload.data.overallAssessment}
                  </p>
                  <div className="la-split-2">
                    {inspectPayload.data.communicationClarity ? (
                      <div className="ws-panel" style={{ padding: 10 }}>
                        <strong style={{ fontSize: 12.5 }}>Communication Clarity</strong>
                        <div style={{ fontSize: 16, fontWeight: 700 }}>
                          {inspectPayload.data.communicationClarity.score}/100
                        </div>
                      </div>
                    ) : null}
                    {inspectPayload.data.reasoningQuality ? (
                      <div className="ws-panel" style={{ padding: 10 }}>
                        <strong style={{ fontSize: 12.5 }}>Reasoning Quality</strong>
                        <div style={{ fontSize: 16, fontWeight: 700 }}>
                          {inspectPayload.data.reasoningQuality.score}/100
                        </div>
                      </div>
                    ) : null}
                  </div>
                  {inspectPayload.data.areasForImprovement?.length ? (
                    <div>
                      <strong style={{ fontSize: 13 }}>Areas to Improve</strong>
                      <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12.5, color: "var(--text-secondary)" }}>
                        {inspectPayload.data.areasForImprovement.map((a: any, i: number) => (
                          <li key={i}>{a.issue}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {(inspectPayload.data.messages || []).map((m: any, i: number) => (
                    <div key={i} className="ws-panel" style={{ padding: 10 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--text-muted)" }}>
                        {m.role}
                      </div>
                      <div style={{ fontSize: 13, marginTop: 4, whiteSpace: "pre-wrap" }}>{m.content}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* NEW CHAT MODAL */}
      {newChatOpen ? (
        <div className="la-modal-backdrop" onClick={() => setNewChatOpen(false)}>
          <div className="ws-panel la-modal" onClick={(e) => e.stopPropagation()}>
            <div className="la-modal-head">
              <h3>Start a Conversation</h3>
              <button type="button" className="ws-btn ws-btn-sm ws-btn-ghost" onClick={() => setNewChatOpen(false)}>
                <IconX size={15} />
              </button>
            </div>
            <div className="la-modal-body">
              {friendsList.length === 0 ? (
                <EmptyState
                  title="No accepted friends yet"
                  description="Add friends first to message them."
                  action={
                    <Link href="/friends" className="ws-btn ws-btn-sm ws-btn-primary">
                      Go to Friends
                    </Link>
                  }
                />
              ) : (
                <div className="la-share-list">
                  {friendsList.map((f) => (
                    <button
                      key={f.uid}
                      type="button"
                      className="ws-panel la-share-option"
                      onClick={() => startConversationWithFriend(f.uid)}
                    >
                      <strong>{f.displayName}</strong>
                      <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {f.username ? `@${f.username}` : f.headline || "Friend"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
