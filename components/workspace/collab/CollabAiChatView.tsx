"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { initFirebase } from "@/lib/firebase";
import { workspaceRequest } from "@/lib/workspace/client";
import { AdaptiveAnswerView } from "../AdaptiveAnswerView";
import { MarkdownView } from "../MarkdownView";
import { ErrorBanner, formatRelativeDate } from "../UiPrimitives";
import { IconPlus } from "../WorkspaceSvgs";

interface SharedAiThread {
  id: string;
  title: string;
  createdByName?: string;
  messageCount?: number;
  updatedAt: string | null;
}

interface SharedAiMessage {
  id: string;
  senderId: string;
  senderName: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string | null;
}

const SHARED_STARTERS = [
  { label: "Brainstorm Project", prompt: "Let's brainstorm milestones and architecture for our shared project: " },
  { label: "Synthesize Research", prompt: "Summarize our shared research topics and highlight open questions." },
  { label: "Build Study Roadmap", prompt: "Create a collaborative study plan for our group on " },
  { label: "Explain Shared Topic", prompt: "Explain this concept clearly for everyone in our Shared Space: " },
];

export function CollabAiChatView({
  workspaceId,
  workspaceName,
}: {
  workspaceId: string;
  workspaceName: string;
}) {
  const [chats, setChats] = useState<SharedAiThread[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SharedAiMessage[]>([]);
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [railOpen, setRailOpen] = useState(false);
  const [railSearch, setRailSearch] = useState("");
  const [input, setInput] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadChats = useCallback(async () => {
    setLoadingChats(true);
    try {
      const res = await workspaceRequest<{ chats: SharedAiThread[] }>(
        `collab?action=ai_chats&workspaceId=${encodeURIComponent(workspaceId)}`
      );
      setChats(res.chats || []);
      if (!activeChatId && res.chats?.length) {
        setActiveChatId(res.chats[0].id);
      }
    } catch (err: any) {
      setError(err?.message || "Could not load Shared AI chats.");
    } finally {
      setLoadingChats(false);
    }
  }, [workspaceId, activeChatId]);

  useEffect(() => {
    void loadChats();
  }, [loadChats]);

  // Real-time messages listener for active Shared AI thread
  useEffect(() => {
    if (!activeChatId) {
      setMessages([]);
      return;
    }
    let unsub: (() => void) | undefined;
    setLoadingMsgs(true);

    void workspaceRequest<{ messages: SharedAiMessage[] }>(
      `collab?action=ai_chat_messages&workspaceId=${encodeURIComponent(workspaceId)}&chatId=${encodeURIComponent(activeChatId)}`
    )
      .then((res) => {
        setMessages(res.messages || []);
        setLoadingMsgs(false);
      })
      .catch(() => setLoadingMsgs(false));

    initFirebase().then(({ db }) => {
      if (!db) return;
      const q = query(
        collection(db, "collabWorkspaces", workspaceId, "aiChats", activeChatId, "messages"),
        orderBy("createdAt", "asc"),
        limit(80)
      );
      unsub = onSnapshot(
        q,
        (snap) => {
          setMessages(
            snap.docs.map((d) => {
              const m = d.data();
              const ts = m.createdAt?.toDate ? m.createdAt.toDate().toISOString() : m.createdAt || null;
              return {
                id: d.id,
                senderId: m.senderId,
                senderName: m.senderName || "Member",
                role: m.role === "assistant" ? "assistant" : "user",
                content: m.content || "",
                createdAt: ts,
              };
            })
          );
          setLoadingMsgs(false);
        },
        () => {}
      );
    });

    return () => unsub?.();
  }, [workspaceId, activeChatId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || sending) return;
    const text = input.trim();
    setInput("");
    setSending(true);
    setError(null);
    try {
      const res = await workspaceRequest<{ chatId: string }>("collab", {
        method: "POST",
        body: {
          action: "ai_chat_send",
          workspaceId,
          chatId: activeChatId || "",
          content: text,
        },
      });
      if (!activeChatId && res.chatId) {
        setActiveChatId(res.chatId);
        void loadChats();
      }
    } catch (err: any) {
      setError(err?.message || "AI request failed.");
      setInput(text);
    } finally {
      setSending(false);
    }
  };

  const handleDeleteChat = async (chatId: string) => {
    try {
      await workspaceRequest("collab", {
        method: "POST",
        body: { action: "ai_chat_delete", workspaceId, chatId },
      });
      if (activeChatId === chatId) setActiveChatId(null);
      void loadChats();
    } catch {}
  };

  const filteredChats = useMemo(() => {
    if (!railSearch.trim()) return chats;
    const q = railSearch.toLowerCase();
    return chats.filter((c) => c.title.toLowerCase().includes(q));
  }, [chats, railSearch]);

  const isEmptyState = !activeChatId || (!loadingMsgs && messages.length === 0);

  const renderComposer = (centered = false) => (
    <form
      onSubmit={handleSend}
      className={centered ? "la-chat-composer-form is-centered" : "la-chat-composer-form"}
    >
      <div className="la-chat-composer-box">
        <textarea
          ref={textareaRef}
          className="la-chat-textarea"
          rows={centered ? 2 : 1}
          placeholder={`Ask Learning Allied AI about ${workspaceName}…`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
        />
        <div className="la-chat-composer-foot">
          <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
            Shared context · Private chats are never included
          </span>
          <button
            type="submit"
            className="ws-btn ws-btn-primary ws-btn-sm"
            disabled={sending || !input.trim()}
          >
            {sending ? "Thinking…" : "Send"}
          </button>
        </div>
      </div>
    </form>
  );

  return (
    <div className="ws-shell la-chat-shell la-collab-aichat-wrap">
      {/* Sub-header matching /chat controls */}
      <div className="la-collab-aichat-bar">
        <button
          type="button"
          className={`ws-btn ws-btn-sm ${railOpen ? "ws-btn-accent" : ""}`}
          onClick={() => setRailOpen((v) => !v)}
        >
          <span>Shared Threads ({chats.length})</span>
        </button>
        <button
          type="button"
          className="ws-btn ws-btn-primary ws-btn-sm"
          onClick={() => {
            setActiveChatId(null);
            setMessages([]);
            setRailOpen(false);
          }}
        >
          <IconPlus size={14} />
          <span>New Shared Chat</span>
        </button>
      </div>

      {error ? (
        <div style={{ padding: "8px 16px" }}>
          <ErrorBanner message={error} />
        </div>
      ) : null}

      <div className="ws-split" style={{ flex: 1, minHeight: 0 }}>
        {railOpen ? (
          <button
            type="button"
            className="ws-rail-scrim"
            aria-label="Close shared threads"
            onClick={() => setRailOpen(false)}
          />
        ) : null}

        {/* Left Conversation Rail (same structure as /chat) */}
        <aside className={`ws-split-rail ${railOpen ? "open" : ""}`} aria-label="Shared AI Chat history">
          <div style={{ padding: 12, borderBottom: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 13 }}>Shared Conversations</strong>
              <button
                type="button"
                className="ws-btn ws-btn-sm"
                onClick={() => {
                  setActiveChatId(null);
                  setMessages([]);
                }}
              >
                + New
              </button>
            </div>
            <input
              type="search"
              className="ws-input"
              style={{ padding: "6px 10px", fontSize: 12.5 }}
              placeholder="Search shared threads…"
              value={railSearch}
              onChange={(e) => setRailSearch(e.target.value)}
            />
          </div>

          <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 8, display: "flex", flexDirection: "column", gap: 4 }}>
            {loadingChats ? (
              <div style={{ padding: 12, fontSize: 12.5, color: "var(--text-muted)" }}>Loading…</div>
            ) : filteredChats.length === 0 ? (
              <div style={{ padding: 12, fontSize: 12.5, color: "var(--text-muted)" }}>
                No shared AI conversations yet.
              </div>
            ) : (
              filteredChats.map((c) => {
                const isActive = activeChatId === c.id;
                return (
                  <div
                    key={c.id}
                    style={{
                      padding: "8px 10px",
                      borderRadius: 8,
                      border: `1px solid ${isActive ? "var(--border-strong)" : "transparent"}`,
                      background: isActive ? "var(--bg-active)" : "transparent",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <button
                      type="button"
                      style={{
                        border: 0,
                        background: "transparent",
                        color: "var(--text-primary)",
                        textAlign: "left",
                        cursor: "pointer",
                        flex: 1,
                        minWidth: 0,
                      }}
                      onClick={() => {
                        setActiveChatId(c.id);
                        setRailOpen(false);
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {c.title}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {formatRelativeDate(c.updatedAt)}
                      </div>
                    </button>
                    <button
                      type="button"
                      className="ws-btn ws-btn-ghost ws-btn-sm"
                      title="Delete thread"
                      onClick={() => handleDeleteChat(c.id)}
                    >
                      ×
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Main Chat Area (matching /chat) */}
        <div className="ws-split-main" style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
          <div className="ws-scroll" style={{ flex: 1, minHeight: 0 }}>
            <div className="ws-chat-thread">
              {loadingMsgs ? (
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Loading conversation…</div>
              ) : isEmptyState ? (
                <div className="la-chat-empty-stage">
                  <div className="la-chat-hero">
                    <h1 className="la-chat-hero-title">Shared Space AI</h1>
                    <p className="la-chat-hero-subtitle">
                      Collaborate with Learning Allied AI using authorized {workspaceName} projects, plans, and research.
                    </p>
                  </div>
                  <div className="la-chat-empty-composer">{renderComposer(true)}</div>
                  <div className="la-chat-starters">
                    {SHARED_STARTERS.map((st) => (
                      <button
                        key={st.label}
                        type="button"
                        className="la-chat-starter-pill"
                        onClick={() => {
                          setInput(st.prompt);
                          textareaRef.current?.focus();
                        }}
                      >
                        <span>{st.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((m) =>
                    m.role === "user" ? (
                      <div key={m.id} className="ws-chat-msg is-user">
                        <div className="ws-chat-bubble-user">
                          <div style={{ fontSize: 11, opacity: 0.72, marginBottom: 4 }}>
                            {m.senderName}
                          </div>
                          <MarkdownView content={m.content} />
                        </div>
                      </div>
                    ) : (
                      <div key={m.id} className="ws-chat-msg is-assistant">
                        <div className="ws-chat-msg-head">
                          <span className="ws-chat-sender">Learning Allied</span>
                        </div>
                        <AdaptiveAnswerView
                          content={m.content}
                          copied={copiedId === m.id}
                          onCopy={() => {
                            navigator.clipboard?.writeText(m.content);
                            setCopiedId(m.id);
                            window.setTimeout(() => setCopiedId((cur) => (cur === m.id ? null : cur)), 1500);
                          }}
                        />
                      </div>
                    )
                  )}
                  {sending ? (
                    <div className="ws-chat-msg is-assistant">
                      <div className="ws-chat-msg-head">
                        <span className="ws-pill ws-pill-accent">Thinking…</span>
                      </div>
                    </div>
                  ) : null}
                </>
              )}
              <div ref={bottomRef} />
            </div>
          </div>

          {!isEmptyState ? (
            <div className="la-chat-dock">{renderComposer(false)}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
