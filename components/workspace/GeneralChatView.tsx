"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { streamWorkspaceChat, workspaceRequest, WorkspaceApiError } from "@/lib/workspace/client";
import type {
  ChatArtifact,
  LibraryResource,
  OptimizedApproach,
  WorkspaceChat,
  WorkspaceChatMessage,
  WorkspaceChatMode,
} from "@/lib/workspace/types";
import { MarkdownView } from "./MarkdownView";
import { AdaptiveAnswerView } from "./AdaptiveAnswerView";
import { EmbeddedPlanCard } from "./EmbeddedPlanCard";
import { EmbeddedSkillStudio } from "./EmbeddedSkillStudio";
import {
  ConfirmDialog,
  ErrorBanner,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";

const STARTERS = [
  { label: "Plan a startup or project", prompt: "I want to start a project. Help me plan everything: " },
  { label: "Learn Python in Interactive Studio", prompt: "I want to learn Python from scratch. Open a Python studio for me." },
  { label: "Master Prompt Engineering", prompt: "I want to learn prompt engineering and test my prompts." },
  { label: "Compare & analyze a topic", prompt: "Compare the trade-offs and key principles of " },
];

export function GeneralChatView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [chats, setChats] = useState<WorkspaceChat[]>([]);
  const [activeChat, setActiveChat] = useState<WorkspaceChat | null>(null);
  const [messages, setMessages] = useState<WorkspaceChatMessage[]>([]);
  const [railOpen, setRailOpen] = useState(false);
  const [railSearch, setRailSearch] = useState("");
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [input, setInput] = useState("");
  const [mode, setMode] = useState<WorkspaceChatMode>("general");
  const [userLevel, setUserLevel] = useState<"beginner" | "intermediate" | "advanced">("beginner");
  const [useWebSearch, setUseWebSearch] = useState<"auto" | boolean>("auto");
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memoryGoal, setMemoryGoal] = useState("");
  const [memoryDecisions, setMemoryDecisions] = useState("");
  const [memoryCompleted, setMemoryCompleted] = useState("");
  const [memoryIssues, setMemoryIssues] = useState("");
  const [savingMemory, setSavingMemory] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [streamBuffer, setStreamBuffer] = useState("");
  const [streamStatus, setStreamStatus] = useState<{ stage: string; detail: string } | null>(null);
  const [streamSources, setStreamSources] = useState<any[]>([]);
  const [streamApproach, setStreamApproach] = useState<OptimizedApproach | null>(null);
  const [streamArtifacts, setStreamArtifacts] = useState<ChatArtifact[]>([]);
  const [savedMsgIds, setSavedMsgIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Library attachment state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [libraryItems, setLibraryItems] = useState<LibraryResource[]>([]);
  const [attachedDocs, setAttachedDocs] = useState<LibraryResource[]>([]);

  // Rename / Delete state
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceChat | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [converting, setConverting] = useState<"research" | "plan" | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollLogRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const justCreatedChatIdRef = useRef<string | null>(null);
  const renamingLockRef = useRef<string | null>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadChats = useCallback(async () => {
    setLoadingChats(true);
    try {
      const res = await workspaceRequest<{ chats: WorkspaceChat[] }>("chat");
      setChats(res.chats || []);
    } catch (err: any) {
      setError(err?.message || "Could not load conversations.");
    } finally {
      setLoadingChats(false);
    }
  }, []);

  const openChat = useCallback(async (chatId: string) => {
    setLoadingMessages(true);
    setError("");
    setRailOpen(false);
    try {
      const res = await workspaceRequest<{
        chat: WorkspaceChat;
        messages: WorkspaceChatMessage[];
      }>("chat", { query: { id: chatId } });
      setActiveChat(res.chat);
      setMode(res.chat.mode || "general");
      setMessages(res.messages || []);
    } catch (err: any) {
      setError(err?.message || "Could not open conversation.");
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    void loadChats();
  }, [loadChats]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const idParam = searchParams?.get("id");
    const promptParam = searchParams?.get("prompt");
    if (idParam) {
      if (justCreatedChatIdRef.current === idParam) {
        justCreatedChatIdRef.current = null;
        return;
      }
      void openChat(idParam);
    } else {
      setActiveChat(null);
      setMessages([]);
      setStreamBuffer("");
      setStreamSources([]);
      if (promptParam) {
        setInput(promptParam);
      }
    }
  }, [searchParams, openChat]);

  useEffect(() => {
    const el = scrollLogRef.current;
    if (!el) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 180 || messages.length <= 2) {
      bottomRef.current?.scrollIntoView({
        behavior: streaming ? "auto" : "smooth",
      });
    }
  }, [messages.length, streamBuffer, streaming]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(152, Math.max(26, ta.scrollHeight))}px`;
  }, [input]);

  const handleLogScroll = () => {
    const el = scrollLogRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distanceFromBottom > 140);
  };

  const startNewChat = () => {
    abortRef.current?.abort();
    setActiveChat(null);
    setMessages([]);
    setStreamBuffer("");
    setStreamSources([]);
    setError("");
    setRailOpen(false);
    router.replace("/chat");
  };

  const handleSend = async (e?: React.FormEvent, overrideText?: string) => {
    e?.preventDefault();
    const text = (overrideText ?? input).trim();
    if (!text || streaming) return;

    setError("");
    setNotice("");
    if (!overrideText) setInput("");

    const optimisticUser: WorkspaceChatMessage = {
      id: `local_u_${Date.now()}`,
      uid: "",
      role: "user",
      content: text,
      attachments: attachedDocs.map((d) => ({
        resourceId: d.id,
        title: d.title,
        resourceType: d.resourceType,
      })),
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticUser]);
    setStreaming(true);
    setStreamBuffer("");
    setStreamStatus(null);
    setStreamSources([]);
    setStreamApproach(null);
    setStreamArtifacts([]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await streamWorkspaceChat(
        {
          chatId: activeChat?.id || null,
          question: text,
          mode,
          userLevel,
          useWebSearch,
          attachedResourceIds: attachedDocs.map((d) => d.id),
        },
        {
          onDelta: (chunk) => {
            setStreamStatus(null);
            setStreamBuffer((prev) => prev + chunk);
          },
          onReset: () => setStreamBuffer(""),
          onStatus: (status) => setStreamStatus(status),
          onMeta: (meta) => {
            if (meta.webSources?.length) setStreamSources(meta.webSources);
            if (meta.optimizedApproach) setStreamApproach(meta.optimizedApproach);
            if (meta.artifacts?.length) setStreamArtifacts(meta.artifacts);
            if (meta.chatTitle && meta.chatId) {
              setActiveChat((prev) => (prev && prev.id === meta.chatId ? { ...prev, title: meta.chatTitle } : prev));
              setChats((prev) => prev.map((c) => (c.id === meta.chatId ? { ...c, title: meta.chatTitle } : c)));
            }
          },
        },
        controller.signal
      );

      const finalMsg: WorkspaceChatMessage = {
        id: `local_a_${Date.now()}`,
        uid: "",
        role: "assistant",
        content: result.content,
        webSources: result.webSources,
        optimizedApproach: result.optimizedApproach,
        artifacts: result.artifacts,
        provider: result.provider,
        model: result.model,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, finalMsg]);
      setStreamBuffer("");
      setStreamStatus(null);
      setStreamApproach(null);
      setStreamArtifacts([]);

      if (result.chatId && result.chatId !== activeChat?.id) {
        justCreatedChatIdRef.current = result.chatId;
        router.replace(`/chat?id=${result.chatId}`);
        void loadChats();
        const fresh = await workspaceRequest<{ chat: WorkspaceChat }>("chat", {
          query: { id: result.chatId },
        }).catch(() => null);
        if (fresh?.chat) setActiveChat(fresh.chat);
      } else {
        void loadChats();
      }
    } catch (err: any) {
      if (err?.name === "AbortError") {
        setNotice("Stopped waiting for the response.");
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
        if (!overrideText) setInput(text);
        if (err instanceof WorkspaceApiError && err.code === "limit_reached") {
          window.dispatchEvent(
            new CustomEvent("show-upgrade-modal", {
              detail: { type: "chat", ...(err.details || {}) },
            })
          );
          setError(err.message);
        } else {
          setError(err?.message || "Could not get a response. Please retry.");
        }
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleOpenPicker = async () => {
    setPickerOpen(true);
    try {
      const res = await workspaceRequest<{ resources: LibraryResource[] }>("library", {
        query: { limit: 40 },
      });
      setLibraryItems(res.resources || []);
    } catch (err: any) {
      setError(err?.message || "Could not load Library documents.");
    }
  };

  const handleRenameSubmit = async (chatId: string) => {
    const title = renameText.trim();
    if (!title) {
      setRenamingId(null);
      return;
    }
    try {
      const res = await workspaceRequest<{ chat: WorkspaceChat }>("chat", {
        method: "POST",
        body: { action: "rename_chat", chatId, title },
      });
      setChats((prev) => prev.map((c) => (c.id === chatId ? res.chat : c)));
      if (activeChat?.id === chatId) setActiveChat(res.chat);
    } catch (err: any) {
      setError(err?.message || "Could not rename chat.");
    } finally {
      setRenamingId(null);
    }
  };

  const handleDeleteChat = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await workspaceRequest("chat", {
        method: "POST",
        body: { action: "delete_chat", chatId: deleteTarget.id },
      });
      setChats((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      if (activeChat?.id === deleteTarget.id) {
        startNewChat();
      }
      setDeleteTarget(null);
    } catch (err: any) {
      setError(err?.message || "Could not delete conversation.");
    } finally {
      setDeleting(false);
    }
  };

  const handleChangeLevel = async (nextLevel: "beginner" | "intermediate" | "advanced") => {
    setUserLevel(nextLevel);
    try {
      await workspaceRequest("chat", {
        method: "POST",
        body: { action: "set_learning_level", level: nextLevel },
      });
    } catch {
      // Non-fatal
    }
  };

  const handleOpenMemory = () => {
    const pm = activeChat?.projectMemory;
    setMemoryGoal(pm?.goal || "");
    setMemoryDecisions((pm?.decisions || []).join("\n"));
    setMemoryCompleted((pm?.completedWork || []).join("\n"));
    setMemoryIssues((pm?.openIssues || []).join("\n"));
    setMemoryOpen(true);
  };

  const handleSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChat?.id || savingMemory) return;
    setSavingMemory(true);
    try {
      const splitLines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
      const res = await workspaceRequest<{ chat: WorkspaceChat }>("chat", {
        method: "POST",
        body: {
          action: "update_project_memory",
          chatId: activeChat.id,
          goal: memoryGoal,
          decisions: splitLines(memoryDecisions),
          completedWork: splitLines(memoryCompleted),
          openIssues: splitLines(memoryIssues),
        },
      });
      if (res?.chat) setActiveChat(res.chat);
      setMemoryOpen(false);
      setNotice("Project memory updated.");
    } catch (err: any) {
      setError(err?.message || "Could not save project memory.");
    } finally {
      setSavingMemory(false);
    }
  };

  const handleLaunchSuggestedAction = async (
    action: NonNullable<OptimizedApproach["suggestedAction"]>
  ) => {
    if (!activeChat?.id) return;
    setError("");
    try {
      const res = await workspaceRequest<{ message: WorkspaceChatMessage; chat?: WorkspaceChat }>("chat", {
        method: "POST",
        body: {
          action: "launch_suggested_action",
          chatId: activeChat.id,
          type: action.type,
          payload: action.payload,
        },
      });
      if (res?.message) {
        setMessages((prev) => [...prev, res.message]);
      }
      void openChat(activeChat.id);
    } catch (err: any) {
      setError(err?.message || "Could not launch workspace.");
    }
  };

  const handleSaveAnswerToLibrary = async (msg: WorkspaceChatMessage) => {
    try {
      await workspaceRequest("chat", {
        method: "POST",
        body: {
          action: "save_to_library",
          title: activeChat?.title ? `Note: ${activeChat.title}` : "Saved AI Insight",
          content: msg.content,
          resourceType: "saved_reference",
        },
      });
      setSavedMsgIds((prev) => ({ ...prev, [msg.id]: true }));
      setNotice("Saved response to your Resource Library.");
    } catch (err: any) {
      setError(err?.message || "Could not save to Library.");
    }
  };

  const handleOpenCodeInStudio = async (lang: string, code: string) => {
    const runtime =
      lang === "py" || lang === "python"
        ? "python"
        : lang === "sql"
        ? "sql"
        : lang === "html"
        ? "html_css_js"
        : "javascript";
    try {
      const res = await workspaceRequest<{ studio: { id: string; skillName: string; archetype: string; runtime: string } }>("studio", {
        method: "POST",
        body: {
          action: "create_or_open",
          skillName: `${runtime.toUpperCase()} Practice`,
          archetype: "coding",
          runtime,
          chatId: activeChat?.id || null,
          goal: "Experiment with and run code from chat",
        },
      });
      if (res?.studio?.id) {
        await workspaceRequest("studio", {
          method: "POST",
          body: {
            action: "save_state",
            studioId: res.studio.id,
            files: [{ path: runtime === "python" ? "main.py" : runtime === "sql" ? "query.sql" : "index.js", language: runtime === "html_css_js" ? "html" : runtime, content: code }],
          },
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `local_studio_${Date.now()}`,
            uid: "",
            role: "assistant",
            content: `Opened an interactive **${res.studio.skillName}** with your code loaded below.`,
            artifacts: [
              {
                type: "skill_studio",
                studioId: res.studio.id,
                skillName: res.studio.skillName,
                archetype: res.studio.archetype,
                runtime: res.studio.runtime,
              },
            ],
            createdAt: new Date().toISOString(),
          },
        ]);
      }
    } catch (err: any) {
      setError(err?.message || "Could not open Code Studio.");
    }
  };

  const handleConvert = async (target: "research" | "plan") => {
    if (!activeChat?.id || converting) return;
    setConverting(target);
    try {
      if (target === "research") {
        const res = await workspaceRequest<{ project: { id: string } }>("chat", {
          method: "POST",
          body: { action: "convert_to_research", chatId: activeChat.id },
        });
        router.push(`/research/${res.project.id}`);
      } else {
        const res = await workspaceRequest<{ plan: { id: string } }>("chat", {
          method: "POST",
          body: { action: "convert_to_plan", chatId: activeChat.id },
        });
        router.push(`/planning/${res.plan.id}`);
      }
    } catch (err: any) {
      setError(err?.message || "Conversion failed.");
      setConverting(null);
    }
  };

  const filteredChats = chats.filter((c) =>
    !railSearch.trim() ? true : c.title.toLowerCase().includes(railSearch.toLowerCase())
  );

  return (
    <div className="ws-shell" style={{ height: "100%", overflow: "hidden" }}>
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Workspace", href: "/home" },
          { label: activeChat ? activeChat.title : "General AI Chat" },
        ]}
        actions={
          <>
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              onClick={() => setRailOpen((v) => !v)}
            >
              History
            </button>
            {activeChat ? (
              <>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={handleOpenMemory}
                >
                  Memory
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  disabled={converting !== null}
                  onClick={() => handleConvert("research")}
                >
                  {converting === "research" ? "Creating…" : "To Research"}
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              onClick={startNewChat}
            >
              + New Chat
            </button>
          </>
        }
      />

      <div className="ws-split">
        {railOpen ? (
          <button
            type="button"
            className="ws-rail-scrim"
            aria-label="Close conversation history"
            onClick={() => setRailOpen(false)}
          />
        ) : null}

        {/* Left Conversation Rail */}
        <aside className={`ws-split-rail ${railOpen ? "open" : ""}`} aria-label="Chat history">
          <div style={{ padding: 12, borderBottom: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
              <strong style={{ fontSize: 13 }}>Conversations</strong>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={startNewChat}
                >
                  + New
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-ghost ws-btn-sm ws-rail-close"
                  aria-label="Close history"
                  onClick={() => setRailOpen(false)}
                >
                  ×
                </button>
              </div>
            </div>
            <input
              type="search"
              className="ws-input"
              style={{ padding: "6px 10px", fontSize: 12.5 }}
              placeholder="Search chats…"
              value={railSearch}
              onChange={(e) => setRailSearch(e.target.value)}
            />
          </div>

          <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 8, display: "flex", flexDirection: "column", gap: 4 }}>
            {loadingChats ? (
              <div style={{ padding: 12, fontSize: 12.5, color: "var(--text-muted)" }}>
                Loading conversations…
              </div>
            ) : filteredChats.length === 0 ? (
              <div style={{ padding: 12, fontSize: 12.5, color: "var(--text-muted)" }}>
                No saved conversations yet.
              </div>
            ) : (
              filteredChats.map((c) => {
                const isActive = activeChat?.id === c.id;
                return (
                  <div
                    key={c.id}
                    style={{
                      padding: "8px 10px",
                      borderRadius: 8,
                      border: `1px solid ${isActive ? "var(--border-strong)" : "transparent"}`,
                      background: isActive ? "var(--bg-active)" : "transparent",
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                    }}
                  >
                    {renamingId === c.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (renamingLockRef.current === c.id) return;
                          renamingLockRef.current = c.id;
                          void handleRenameSubmit(c.id).finally(() => {
                            renamingLockRef.current = null;
                          });
                        }}
                      >
                        <input
                          className="ws-input"
                          style={{ padding: "4px 6px", fontSize: 12.5 }}
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              e.preventDefault();
                              setRenamingId(null);
                            }
                          }}
                          onBlur={() => {
                            if (renamingLockRef.current === c.id) return;
                            renamingLockRef.current = c.id;
                            void handleRenameSubmit(c.id).finally(() => {
                              renamingLockRef.current = null;
                            });
                          }}
                          autoFocus
                        />
                      </form>
                    ) : (
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => openChat(c.id)}
                          style={{
                            flex: 1,
                            textAlign: "left",
                            fontSize: 13,
                            fontWeight: isActive ? 600 : 500,
                            color: "var(--text-primary)",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {c.title}
                        </button>
                        <div style={{ display: "flex", gap: 4 }}>
                          <button
                            type="button"
                            className="ws-btn ws-btn-ghost ws-btn-sm"
                            style={{ padding: "0 5px", height: 24, fontSize: 11 }}
                            onClick={() => {
                              setRenamingId(c.id);
                              setRenameText(c.title);
                            }}
                            title="Rename"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="ws-btn ws-btn-ghost ws-btn-sm"
                            style={{ padding: "0 5px", height: 24, fontSize: 11, color: "var(--rose)" }}
                            onClick={() => setDeleteTarget(c)}
                            title="Delete"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    )}
                    <div style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", justifyContent: "space-between" }}>
                      <span>{c.mode}</span>
                      <span>{formatRelativeDate(c.updatedAt)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Main Conversation Pane */}
        <div className="ws-split-main" style={{ position: "relative" }}>
          <div
            ref={scrollLogRef}
            onScroll={handleLogScroll}
            className="ws-chat-log"
          >
            <div className="ws-chat-thread">
              {error ? <ErrorBanner message={error} /> : null}
              {notice ? (
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)", padding: "8px 12px", borderRadius: 8, background: "var(--bg-elevated)" }}>
                  {notice}
                </div>
              ) : null}

              {loadingMessages ? (
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Loading conversation…</div>
              ) : messages.length === 0 && !streaming ? (
                <div className="ws-chat-empty">
                  <div>
                    <h1 className="ws-h1">How can I help today?</h1>
                    <p className="ws-subtitle">
                      Ask general questions, brainstorm ideas, draft writing, analyze Library documents, or turn any thread into a Research project or Plan.
                    </p>
                  </div>
                  <div className="ws-grid-2">
                    {STARTERS.map((st) => (
                      <button
                        key={st.label}
                        type="button"
                        className="ws-panel-interactive"
                        style={{ textAlign: "left" }}
                        onClick={() => {
                          setInput(st.prompt);
                          textareaRef.current?.focus();
                        }}
                      >
                        <strong style={{ fontSize: 13.5 }}>{st.label}</strong>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                          {st.prompt}…
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {activeChat && (activeChat.linkedPlanId || activeChat.linkedStudioId || activeChat.projectMemory?.goal) ? (
                    <div className="ws-continuation-bar">
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <span className="ws-embed-badge">Active Session</span>
                        {activeChat.projectMemory?.goal ? (
                          <span style={{ fontSize: 12.5, color: "var(--text-primary)" }}>
                            {activeChat.projectMemory.goal}
                          </span>
                        ) : (
                          <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                            {activeChat.linkedPlanId ? "Interactive Plan" : ""}
                            {activeChat.linkedPlanId && activeChat.linkedStudioId ? " & " : ""}
                            {activeChat.linkedStudioId ? "Skill Studio" : ""} synced to this thread.
                          </span>
                        )}
                      </div>
                      <button type="button" className="ws-chat-action-mini" onClick={handleOpenMemory}>
                        Edit Memory
                      </button>
                    </div>
                  ) : null}
                  {messages.map((m) =>
                    m.role === "user" ? (
                      <div key={m.id} className="ws-chat-msg is-user">
                        <div className="ws-chat-bubble-user">
                          {m.attachments && m.attachments.length > 0 ? (
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                              {m.attachments.map((att) => (
                                <span key={att.resourceId} className="ws-pill">
                                  {att.title}
                                </span>
                              ))}
                            </div>
                          ) : null}
                          <MarkdownView content={m.content} />
                        </div>
                      </div>
                    ) : (
                      <div key={m.id} className="ws-chat-msg is-assistant">
                        <div className="ws-chat-msg-head">
                          <span className="ws-chat-sender">Learning Allied</span>
                        </div>

                        {m.attachments && m.attachments.length > 0 ? (
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                            {m.attachments.map((att) => (
                              <span key={att.resourceId} className="ws-pill">
                                Attached: {att.title}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        <AdaptiveAnswerView
                          content={m.content}
                          optimizedApproach={m.optimizedApproach}
                          webSources={m.webSources}
                          provider={m.provider}
                          model={m.model}
                          copied={copiedId === m.id}
                          saved={Boolean(savedMsgIds[m.id])}
                          onCopy={() => {
                            navigator.clipboard?.writeText(m.content);
                            setCopiedId(m.id);
                            window.setTimeout(() => setCopiedId((cur) => (cur === m.id ? null : cur)), 1500);
                          }}
                          onSaveToLibrary={() => void handleSaveAnswerToLibrary(m)}
                          onOpenInStudio={(lang, code) => void handleOpenCodeInStudio(lang, code)}
                          onLaunchSuggestedAction={(act) => void handleLaunchSuggestedAction(act)}
                        />

                        {Array.isArray(m.artifacts) && m.artifacts.length > 0 ? (
                          <div className="ws-chat-artifacts">
                            {m.artifacts.map((art, idx) =>
                              art.type === "plan_workspace" && art.planId ? (
                                <EmbeddedPlanCard
                                  key={`plan-${art.planId}-${idx}`}
                                  planId={art.planId}
                                  onAskAiToModify={(p) => {
                                    setInput(p);
                                    textareaRef.current?.focus();
                                  }}
                                />
                              ) : art.type === "skill_studio" && art.studioId ? (
                                <EmbeddedSkillStudio
                                  key={`studio-${art.studioId}-${idx}`}
                                  studioId={art.studioId}
                                  onAskMentor={(p) => {
                                    setInput(p);
                                    textareaRef.current?.focus();
                                  }}
                                />
                              ) : null
                            )}
                          </div>
                        ) : null}
                      </div>
                    )
                  )}

                  {streaming ? (
                    <div className="ws-chat-msg is-assistant">
                      <div className="ws-chat-msg-head">
                        <span className="ws-pill ws-pill-accent">
                          {streamStatus?.detail
                            ? streamStatus.detail
                            : streamArtifacts.length > 0
                            ? "Building workspace & answering…"
                            : "Thinking…"}
                        </span>
                      </div>
                      {streamBuffer ? (
                        <AdaptiveAnswerView
                          content={streamBuffer}
                          optimizedApproach={streamApproach}
                          webSources={streamSources}
                          isStreaming
                        />
                      ) : (
                        <span style={{ fontSize: 13.5, color: "var(--text-muted)" }}>
                          {streamStatus?.detail || "Optimizing approach & generating response…"}
                        </span>
                      )}
                    </div>
                  ) : null}
                </>
              )}
              <div ref={bottomRef} />
            </div>
          </div>

          {showScrollDown ? (
            <button
              type="button"
              className="ws-chat-scroll-btn"
              aria-label="Scroll to latest message"
              onClick={() => bottomRef.current?.scrollIntoView({ behavior: "smooth" })}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 5v14M5 12l7 7 7-7" />
              </svg>
            </button>
          ) : null}

          {/* Composer Dock */}
          <div className="ws-chat-dock">
            <form onSubmit={handleSend} className="ws-chat-composer-form">
              {attachedDocs.length > 0 ? (
                <div className="ws-chat-attachments-row">
                  {attachedDocs.map((docItem) => (
                    <span key={docItem.id} className="ws-pill ws-pill-accent">
                      {docItem.title}
                      <button
                        type="button"
                        aria-label={`Remove ${docItem.title}`}
                        onClick={() =>
                          setAttachedDocs((prev) => prev.filter((x) => x.id !== docItem.id))
                        }
                        style={{ marginLeft: 4, fontWeight: 700 }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="ws-chat-composer-box">
                <textarea
                  ref={textareaRef}
                  className="ws-chat-textarea"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask anything…"
                  rows={1}
                  disabled={streaming}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                />
                <div className="ws-chat-composer-bar">
                  <div className="ws-chat-composer-tools">
                    <button
                      type="button"
                      className={`ws-chat-tool-btn ${useWebSearch !== false ? "active" : ""}`}
                      aria-pressed={useWebSearch !== false}
                      title="Cycle Web Access: Smart Auto -> Always On -> Off"
                      onClick={() =>
                        setUseWebSearch((v) => (v === "auto" ? true : v === true ? false : "auto"))
                      }
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18" />
                      </svg>
                      <span>
                        {useWebSearch === "auto" ? "Smart Web" : useWebSearch ? "Always Web" : "Web Off"}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`ws-chat-tool-btn ${attachedDocs.length > 0 ? "active" : ""}`}
                      onClick={handleOpenPicker}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                      </svg>
                      <span>Docs{attachedDocs.length > 0 ? ` (${attachedDocs.length})` : ""}</span>
                    </button>
                    <select
                      className="ws-chat-tool-btn"
                      aria-label="Explanation depth level"
                      value={userLevel}
                      onChange={(e) => void handleChangeLevel(e.target.value as "beginner" | "intermediate" | "advanced")}
                    >
                      <option value="beginner">Level: Beginner</option>
                      <option value="intermediate">Level: Intermediate</option>
                      <option value="advanced">Level: Advanced</option>
                    </select>
                  </div>
                  {streaming ? (
                    <button
                      type="button"
                      className="ws-chat-send-btn is-stop"
                      aria-label="Stop generating"
                      onClick={() => abortRef.current?.abort()}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <rect x="6" y="6" width="12" height="12" rx="2" />
                      </svg>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="ws-chat-send-btn"
                      aria-label="Send message"
                      disabled={!input.trim()}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 19V5M5 12l7-7 7 7" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Project Memory Modal */}
      {memoryOpen ? (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMemoryOpen(false);
          }}
        >
          <div className="ws-modal">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Persistent Project Memory</h3>
              <button type="button" className="ws-btn ws-btn-sm" onClick={() => setMemoryOpen(false)}>
                Close
              </button>
            </div>
            <form onSubmit={handleSaveMemory} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label style={{ fontSize: 12.5, fontWeight: 500 }}>
                Project Goal
                <input
                  type="text"
                  className="ws-input"
                  style={{ marginTop: 4 }}
                  placeholder="What are you building or achieving?"
                  value={memoryGoal}
                  onChange={(e) => setMemoryGoal(e.target.value)}
                />
              </label>
              <label style={{ fontSize: 12.5, fontWeight: 500 }}>
                Key Decisions (one per line)
                <textarea
                  className="ws-textarea"
                  rows={2}
                  style={{ marginTop: 4 }}
                  value={memoryDecisions}
                  onChange={(e) => setMemoryDecisions(e.target.value)}
                />
              </label>
              <label style={{ fontSize: 12.5, fontWeight: 500 }}>
                Completed Work (one per line)
                <textarea
                  className="ws-textarea"
                  rows={2}
                  style={{ marginTop: 4 }}
                  value={memoryCompleted}
                  onChange={(e) => setMemoryCompleted(e.target.value)}
                />
              </label>
              <label style={{ fontSize: 12.5, fontWeight: 500 }}>
                Open Issues / Next Steps (one per line)
                <textarea
                  className="ws-textarea"
                  rows={2}
                  style={{ marginTop: 4 }}
                  value={memoryIssues}
                  onChange={(e) => setMemoryIssues(e.target.value)}
                />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="submit" className="ws-btn ws-btn-primary ws-btn-sm" disabled={savingMemory}>
                  {savingMemory ? "Saving…" : "Save Memory"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Attach Library Document Modal */}
      {pickerOpen ? (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPickerOpen(false);
          }}
        >
          <div className="ws-modal">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Attach from Knowledge Library</h3>
              <button type="button" className="ws-btn ws-btn-sm" onClick={() => setPickerOpen(false)}>
                Done
              </button>
            </div>
            {libraryItems.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                No documents saved in Library yet.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {libraryItems.map((item) => {
                  const selected = attachedDocs.some((d) => d.id === item.id);
                  return (
                    <div
                      key={item.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 10,
                        padding: 10,
                        borderRadius: 8,
                        border: "1px solid var(--border)",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 500 }}>{item.title}</div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                          {item.resourceType.replace(/_/g, " ")} · {item.folder}
                        </div>
                      </div>
                      <button
                        type="button"
                        className={`ws-btn ws-btn-sm ${selected ? "ws-btn-accent" : "ws-btn-primary"}`}
                        onClick={() =>
                          setAttachedDocs((prev) =>
                            selected
                              ? prev.filter((x) => x.id !== item.id)
                              : [...prev, item].slice(0, 6)
                          )
                        }
                      >
                        {selected ? "Attached" : "Attach"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Delete "${deleteTarget?.title}"?`}
        description="This permanently deletes this conversation and all of its messages."
        confirmLabel="Delete Conversation"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteChat}
      />
    </div>
  );
}
