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
import { AiVoiceOverlay } from "./AiVoiceOverlay";
import { FocusModeOverlay } from "@/components/ai/FocusModeOverlay";
import { IntegratedToolsDrawer, type IntegratedToolId } from "@/components/ai/IntegratedToolsDrawer";
import { createUnlockedAudioContext, speakText, stopSpeaking } from "@/lib/voice/speech";
import {
  ConfirmDialog,
  ErrorBanner,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";
import {
  IconMemory,
  IconPlus,
  IconSearch,
} from "./WorkspaceSvgs";

type StarterItem = {
  label: string;
  prompt?: string;
  action?: "upload";
  icon: "rocket" | "code" | "sparkles" | "layers" | "compass" | "book" | "upload" | "bulb";
};

const STARTERS: StarterItem[] = [
  {
    label: "Plan a Project",
    prompt: "I want to start a project. Help me plan everything: ",
    icon: "rocket",
  },
  {
    label: "Python Studio",
    prompt: "I want to learn Python from scratch. Open a Python studio for me.",
    icon: "code",
  },
  {
    label: "Prompt Lab",
    prompt: "I want to learn prompt engineering and test my prompts.",
    icon: "sparkles",
  },
  {
    label: "Compare & Analyze",
    prompt: "Compare the trade-offs and key principles of ",
    icon: "layers",
  },
  {
    label: "Study Roadmap",
    prompt: "Build a structured study roadmap to master ",
    icon: "compass",
  },
  {
    label: "Deep Research",
    prompt: "Give me a clear, source-backed deep dive on ",
    icon: "book",
  },
  {
    label: "Upload Docs",
    action: "upload",
    icon: "upload",
  },
  {
    label: "Explain Concept",
    prompt: "Explain this concept simply with a real-world analogy: ",
    icon: "bulb",
  },
];

function StarterIcon({ icon }: { icon: StarterItem["icon"] }) {
  const common = {
    width: 14,
    height: 14,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.85,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (icon) {
    case "code":
      return (
        <svg {...common}>
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </svg>
      );
    case "rocket":
      return (
        <svg {...common}>
          <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
          <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
        </svg>
      );
    case "layers":
      return (
        <svg {...common}>
          <polygon points="12 2 2 7 12 12 22 7 12 2" />
          <polyline points="2 17 12 22 22 17" />
          <polyline points="2 12 12 17 22 12" />
        </svg>
      );
    case "sparkles":
      return (
        <svg {...common}>
          <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
        </svg>
      );
    case "compass":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
        </svg>
      );
    case "book":
      return (
        <svg {...common}>
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
        </svg>
      );
    case "upload":
      return (
        <svg {...common}>
          <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
          <polyline points="14 2 14 8 20 8" />
          <path d="M12 18v-6" />
          <path d="m9 15 3-3 3 3" />
        </svg>
      );
    case "bulb":
      return (
        <svg {...common}>
          <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
          <path d="M9 18h6" />
          <path d="M10 22h4" />
        </svg>
      );
  }
}

export function GeneralChatView({
  modeSwitcher,
}: {
  modeSwitcher?: React.ReactNode;
} = {}) {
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
  const [selectedModel, setSelectedModel] = useState<string>("auto");
  const [noSpoilerCoach, setNoSpoilerCoach] = useState<boolean>(false);
  const [keepMyVoice, setKeepMyVoice] = useState<boolean>(false);
  const [studyMode, setStudyMode] = useState<boolean>(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState<boolean>(false);
  const [focusModeOpen, setFocusModeOpen] = useState<boolean>(false);
  const [drawerTool, setDrawerTool] = useState<IntegratedToolId>(null);

  useEffect(() => {
    try {
      setNoSpoilerCoach(window.localStorage.getItem("la_no_spoiler_coach") === "1");
      setKeepMyVoice(window.localStorage.getItem("la_keep_my_voice") === "1");
      setStudyMode(window.localStorage.getItem("la_study_mode") === "1");
      const savedModel = window.localStorage.getItem("la_chat_model");
      if (savedModel) setSelectedModel(savedModel);
    } catch {}
  }, []);
  const [redTeamMode, setRedTeamMode] = useState<boolean>(false);
  const [uglyDraftMode, setUglyDraftMode] = useState<boolean>(false);
  const [toolkitOpen, setToolkitOpen] = useState<boolean>(false);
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
  const [voiceChatOpen, setVoiceChatOpen] = useState(false);
  const [voiceAudioCtx, setVoiceAudioCtx] = useState<AudioContext | null>(null);
  const [autoSpeakReplies, setAutoSpeakReplies] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [dictating, setDictating] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const handleToggleReadAloud = (msgId: string, content: string) => {
    if (speakingMsgId === msgId) {
      stopSpeaking();
      setSpeakingMsgId(null);
      return;
    }
    setSpeakingMsgId(msgId);
    const ok = speakText(content, {
      onEnd: () => setSpeakingMsgId((cur) => (cur === msgId ? null : cur)),
      onError: () => setSpeakingMsgId((cur) => (cur === msgId ? null : cur)),
    });
    if (!ok) setSpeakingMsgId(null);
  };

  const handleOpenVoiceChat = () => {
    stopSpeaking();
    const ctx = createUnlockedAudioContext();
    setVoiceAudioCtx(ctx);
    setVoiceChatOpen(true);
  };

  const toggleDictation = () => {
    if (dictating && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setDictating(false);
      return;
    }
    const SpeechRec =
      typeof window !== "undefined"
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (!SpeechRec) {
      setVoiceChatOpen(true);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setDictating(false);
    rec.onend = () => setDictating(false);
    recognitionRef.current = rec;
    setDictating(true);
    try {
      rec.start();
    } catch {
      setDictating(false);
    }
  };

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
    const modeParam = searchParams?.get("mode");
    if (modeParam === "research") {
      setMode("research");
      setUseWebSearch(true);
    }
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

    let streamAccum = "";
    let streamRaf = 0;
    const flushStreamBuffer = () => {
      streamRaf = 0;
      setStreamBuffer(streamAccum);
    };

    const coachPrefixes: string[] = [];
    if (noSpoilerCoach) {
      coachPrefixes.push(
        "[COACH MODE — NO SPOILERS: Do NOT give the final answer or complete copy-paste code directly. Ask 1–2 guiding Socratic questions, give a small hint, and let me think through the next step.]"
      );
    }
    if (keepMyVoice) {
      coachPrefixes.push(
        "[KEEP MY VOICE: When editing or improving my text, preserve my natural phrasing and tone. Do NOT make it sound robotic or over-polished. Only flag weak logic, repetition, or unclear sentences.]"
      );
    }
    if (redTeamMode) {
      coachPrefixes.push(
        "[RED-TEAM MODE: Be a calm, ruthless skeptic. Attack my assumptions directly, expose blind spots, and list the top 3 concrete ways this idea or plan could fail in real life.]"
      );
    }
    if (uglyDraftMode) {
      coachPrefixes.push(
        "[UGLY FIRST DRAFT MODE: Encourage momentum over perfection. Do NOT judge grammar or polish yet. Turn my messy thoughts into a clean outline with 1 clear next step.]"
      );
    }
    const outboundQuestion = coachPrefixes.length
      ? `${coachPrefixes.join("\n")}\n\n${text}`
      : text;

    try {
      const modelProvider =
        selectedModel === "nemotron-3.5-super-vl-120b-a12b"
          ? "nvidia"
          : selectedModel === "openai/gpt-oss-120b"
          ? "groq"
          : selectedModel.startsWith("gemini-")
          ? "gemini"
          : "auto";
      const result = await streamWorkspaceChat(
        {
          chatId: activeChat?.id || null,
          question: outboundQuestion,
          mode,
          userLevel,
          useWebSearch,
          studyMode,
          attachedResourceIds: attachedDocs.map((d) => d.id),
          model: selectedModel !== "auto" ? selectedModel : undefined,
          provider: modelProvider !== "auto" ? modelProvider : undefined,
        },
        {
          onDelta: (chunk) => {
            setStreamStatus(null);
            streamAccum += chunk;
            if (!streamRaf && typeof window !== "undefined") {
              streamRaf = window.requestAnimationFrame(flushStreamBuffer);
            }
          },
          onReset: () => {
            streamAccum = "";
            if (streamRaf && typeof window !== "undefined") {
              window.cancelAnimationFrame(streamRaf);
              streamRaf = 0;
            }
            setStreamBuffer("");
          },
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
      if (autoSpeakReplies && finalMsg.content) {
        setSpeakingMsgId(finalMsg.id);
        speakText(finalMsg.content, {
          onEnd: () => setSpeakingMsgId((cur) => (cur === finalMsg.id ? null : cur)),
          onError: () => setSpeakingMsgId((cur) => (cur === finalMsg.id ? null : cur)),
        });
      }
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
      if (streamRaf && typeof window !== "undefined") {
        window.cancelAnimationFrame(streamRaf);
        streamRaf = 0;
      }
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

  const isEmptyState = !loadingMessages && messages.length === 0 && !streaming;

  const hasActiveComposerChips =
    attachedDocs.length > 0 ||
    studyMode ||
    mode === "research" ||
    noSpoilerCoach ||
    keepMyVoice ||
    redTeamMode ||
    uglyDraftMode;

  const toggleStudyMode = () => {
    setStudyMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("la_study_mode", next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  const renderComposer = (isHero: boolean) => (
    <form onSubmit={handleSend} className="ws-chat-composer-form" style={{ position: "relative" }}>
      {hasActiveComposerChips ? (
        <div className="ws-chat-attachments-row">
          {studyMode ? (
            <span className="ws-pill ws-pill-accent">
              🧠 Study Mode
              <button
                type="button"
                aria-label="Turn off Study Mode"
                onClick={toggleStudyMode}
                style={{ marginLeft: 4, fontWeight: 700 }}
              >
                ×
              </button>
            </span>
          ) : null}
          {mode === "research" ? (
            <span className="ws-pill ws-pill-accent">
              Deep Research
              <button
                type="button"
                aria-label="Turn off Deep Research"
                onClick={() => setMode("general")}
                style={{ marginLeft: 4, fontWeight: 700 }}
              >
                ×
              </button>
            </span>
          ) : null}
          {noSpoilerCoach ? (
            <span className="ws-pill ws-pill-accent">
              No-Spoiler
              <button
                type="button"
                aria-label="Turn off No-Spoiler Coach"
                onClick={() => {
                  setNoSpoilerCoach(false);
                  try {
                    window.localStorage.setItem("la_no_spoiler_coach", "0");
                  } catch {}
                }}
                style={{ marginLeft: 4, fontWeight: 700 }}
              >
                ×
              </button>
            </span>
          ) : null}
          {keepMyVoice ? (
            <span className="ws-pill ws-pill-accent">
              Keep Voice
              <button
                type="button"
                aria-label="Turn off Keep My Voice"
                onClick={() => {
                  setKeepMyVoice(false);
                  try {
                    window.localStorage.setItem("la_keep_my_voice", "0");
                  } catch {}
                }}
                style={{ marginLeft: 4, fontWeight: 700 }}
              >
                ×
              </button>
            </span>
          ) : null}
          {redTeamMode ? (
            <span className="ws-pill ws-pill-accent">
              Red-Team
              <button
                type="button"
                aria-label="Turn off Red-Team Mode"
                onClick={() => setRedTeamMode(false)}
                style={{ marginLeft: 4, fontWeight: 700 }}
              >
                ×
              </button>
            </span>
          ) : null}
          {uglyDraftMode ? (
            <span className="ws-pill ws-pill-accent">
              Ugly Draft
              <button
                type="button"
                aria-label="Turn off Ugly Draft Mode"
                onClick={() => setUglyDraftMode(false)}
                style={{ marginLeft: 4, fontWeight: 700 }}
              >
                ×
              </button>
            </span>
          ) : null}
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

      {plusMenuOpen ? (
        <>
          <div
            style={{ position: "fixed", inset: 0, zIndex: 40 }}
            onClick={() => {
              setPlusMenuOpen(false);
              setToolkitOpen(false);
            }}
            aria-hidden="true"
          />
          <div
            role="menu"
            aria-label="Tools, modes, and attachments"
            style={{
              position: "absolute",
              bottom: "calc(100% + 10px)",
              left: 8,
              width: 300,
              maxHeight: "min(72vh, 520px)",
              overflowY: "auto",
              borderRadius: 14,
              border: "1px solid var(--border-strong, var(--border))",
              background: "var(--bg-elevated, #18181b)",
              color: "var(--text-primary)",
              boxShadow: "0 18px 44px rgba(0,0,0,0.34)",
              padding: 6,
              zIndex: 50,
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            <div style={{ padding: "6px 10px 4px", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", opacity: 0.55 }}>
              Add &amp; Search
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPlusMenuOpen(false);
                void handleOpenPicker();
              }}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 10px", borderRadius: 9, background: "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span>Attach from Library</span>
              <span style={{ fontSize: 11, opacity: 0.6 }}>{attachedDocs.length > 0 ? `${attachedDocs.length} attached` : "Docs"}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMode((prev) => {
                  const next = prev === "research" ? "general" : "research";
                  if (next === "research") setUseWebSearch(true);
                  return next;
                });
                setPlusMenuOpen(false);
              }}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 10px", borderRadius: 9, background: mode === "research" ? "rgba(99,102,241,0.14)" : "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span>Deep Research</span>
              <span style={{ fontSize: 11, fontWeight: 600, opacity: mode === "research" ? 1 : 0.55 }}>{mode === "research" ? "ON" : "Off"}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() =>
                setUseWebSearch((v) => (v === "auto" ? true : v === true ? false : "auto"))
              }
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 10px", borderRadius: 9, background: "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span>Web Search &amp; Photos</span>
              <span style={{ fontSize: 11, fontWeight: 600, opacity: 0.72 }}>
                {useWebSearch === "auto" ? "Smart Auto" : useWebSearch ? "Always On" : "Off"}
              </span>
            </button>

            <div style={{ height: 1, background: "var(--border)", margin: "4px 6px" }} />
            <div style={{ padding: "4px 10px", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", opacity: 0.55 }}>
              Study &amp; Thinking Modes
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                toggleStudyMode();
                setPlusMenuOpen(false);
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "8px 10px", borderRadius: 9, background: studyMode ? "rgba(16,185,129,0.14)" : "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 600 }}>🧠 Study Mode (Neuroscience) {studyMode ? "· ON" : ""}</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Chunking, active recall, dual coding &amp; web photos</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setNoSpoilerCoach((prev) => {
                  const next = !prev;
                  try {
                    window.localStorage.setItem("la_no_spoiler_coach", next ? "1" : "0");
                  } catch {}
                  return next;
                });
                setPlusMenuOpen(false);
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "8px 10px", borderRadius: 9, background: noSpoilerCoach ? "rgba(99,102,241,0.12)" : "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 500 }}>No-Spoiler Coach {noSpoilerCoach ? "· ON" : ""}</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Socratic hints instead of full answers</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setKeepMyVoice((prev) => {
                  const next = !prev;
                  try {
                    window.localStorage.setItem("la_keep_my_voice", next ? "1" : "0");
                  } catch {}
                  return next;
                });
                setPlusMenuOpen(false);
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "8px 10px", borderRadius: 9, background: keepMyVoice ? "rgba(99,102,241,0.12)" : "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 500 }}>Keep My Voice {keepMyVoice ? "· ON" : ""}</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Flag clarity gaps without rewriting your tone</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setRedTeamMode((v) => !v);
                setPlusMenuOpen(false);
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "8px 10px", borderRadius: 9, background: redTeamMode ? "rgba(244,63,94,0.14)" : "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 500 }}>Red-Team My Idea {redTeamMode ? "· ON" : ""}</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Attack assumptions &amp; expose blind spots</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setUglyDraftMode((v) => !v);
                setPlusMenuOpen(false);
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "8px 10px", borderRadius: 9, background: uglyDraftMode ? "rgba(245,158,11,0.14)" : "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 500 }}>Ugly First Draft {uglyDraftMode ? "· ON" : ""}</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Turn messy notes into a clean outline</span>
            </button>

            <div style={{ height: 1, background: "var(--border)", margin: "4px 6px" }} />
            <div style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--text-muted)", padding: "4px 10px 2px" }}>
              Integrated Tools
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPlusMenuOpen(false);
                setDrawerTool("notebook");
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "8px 10px", borderRadius: 9, background: "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 500 }}>Notebook</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Write, map concepts &amp; convert plans</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPlusMenuOpen(false);
                setFocusModeOpen(true);
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "8px 10px", borderRadius: 9, background: "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 500 }}>Focus Mode</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Single-objective timer &amp; focused AI</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPlusMenuOpen(false);
                setDrawerTool("mental-model");
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "8px 10px", borderRadius: 9, background: "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 500 }}>Mental Model Builder</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Visualize concepts &amp; connections</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPlusMenuOpen(false);
                setDrawerTool("live-practice");
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "8px 10px", borderRadius: 9, background: "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 500 }}>Live Practice</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Interactive Crucible challenges</span>
            </button>

            <div style={{ height: 1, background: "var(--border)", margin: "4px 6px" }} />
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 10px" }}>
              <span style={{ fontSize: 12, opacity: 0.72 }}>Depth</span>
              <select
                className="ws-chat-tool-btn"
                aria-label="Explanation depth level"
                value={userLevel}
                onChange={(e) => void handleChangeLevel(e.target.value as "beginner" | "intermediate" | "advanced")}
                style={{ cursor: "pointer", padding: "4px 8px", fontSize: 12 }}
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>

            <div style={{ height: 1, background: "var(--border)", margin: "4px 6px" }} />
            <button
              type="button"
              onClick={() => setToolkitOpen((v) => !v)}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 10px", borderRadius: 9, background: "transparent", border: "none", color: "inherit", fontSize: 12.5, fontWeight: 600, cursor: "pointer", textAlign: "left" }}
            >
              <span>Clarity Toolkit</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>{toolkitOpen ? "Hide ▴" : "Show ▾"}</span>
            </button>
            {toolkitOpen ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 2, paddingLeft: 4 }}>
                {[
                  {
                    label: "Before You Send It",
                    desc: "Tone & risk check for emails/DMs",
                    prompt:
                      "Before I send this message, score how defensive, desperate, or unclear it sounds (1–10) and give me a calmer 2-sentence rewrite that keeps respect and leverage:\n\n",
                  },
                  {
                    label: "2-Min Executive Mode",
                    desc: "30s elevator pitch for busy people",
                    prompt:
                      "Turn this into a crisp 30-second verbal elevator pitch for a busy manager or investor (problem, core decision, why it matters, 1 ask):\n\n",
                  },
                  {
                    label: "10-10-10 Pause Check",
                    desc: "Cool-down for big decisions",
                    prompt:
                      "Help me run a 10-10-10 decision check (how I'll feel in 10 minutes, 10 days, 10 months) and whether this decision is reversible or irreversible:\n\n",
                  },
                  {
                    label: "Failure → STAR Story",
                    desc: "Turn a setback into interview gold",
                    prompt:
                      "Turn this rejection, bug postmortem, or failure into a confident, honest STAR interview story (Situation, Task, Action, Result + 1 lesson learned):\n\n",
                  },
                  {
                    label: "Think Native → Ship English",
                    desc: "Draft in any language, output crisp English",
                    prompt:
                      "I am writing my raw thoughts in my own language. Translate the intent into clear, natural, confident professional English without losing my personality:\n\n",
                  },
                  {
                    label: "Global Role Readiness",
                    desc: "Paste any job/scholarship for a gap map",
                    prompt:
                      "Compare my skills against this role/scholarship/accelerator requirement. Show a clear gap map and a focused 2-week prep plan:\n\n",
                  },
                  {
                    label: "Build Studio (English → App)",
                    desc: "Generate live app HTML/CSS/JS right here",
                    prompt:
                      "Build a single self-contained HTML/CSS/JS website/app in one ```html code block from this plain English description:\n\n",
                  },
                ].map((tool) => (
                  <button
                    key={tool.label}
                    type="button"
                    onClick={() => {
                      setInput((prev) => (prev.trim() ? `${tool.prompt}${prev}` : tool.prompt));
                      setToolkitOpen(false);
                      setPlusMenuOpen(false);
                      textareaRef.current?.focus();
                    }}
                    style={{
                      textAlign: "left",
                      padding: "7px 10px",
                      borderRadius: 8,
                      border: "none",
                      background: "transparent",
                      color: "inherit",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 600 }}>{tool.label}</div>
                    <div style={{ fontSize: 11, opacity: 0.65 }}>{tool.desc}</div>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </>
      ) : null}

      <div className={`ws-chat-composer-box ${isHero ? "is-hero" : ""}`}>
        <textarea
          ref={textareaRef}
          className="ws-chat-textarea"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            studyMode
              ? "What do you want to master with neuroscience-backed Study Mode?"
              : isHero
              ? "Type your request..."
              : "Ask a follow-up..."
          }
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
              className={`la-chat-icon-btn ${plusMenuOpen ? "active" : ""}`}
              aria-label="Open modes, tools, and attachments menu"
              aria-expanded={plusMenuOpen}
              title="Tools, modes & attachments (Ugly Draft, Red-Team, Deep Research, Library)"
              onClick={() => setPlusMenuOpen((v) => !v)}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
            <button
              type="button"
              className={`ws-chat-tool-btn ${studyMode ? "active" : ""}`}
              aria-pressed={studyMode}
              title="Study Mode: Neuroscience-based active recall, chunking, dual coding & web photos"
              onClick={toggleStudyMode}
            >
              <span>🧠 {studyMode ? "Study ON" : "Study Mode"}</span>
            </button>
            <select
              className="ws-chat-tool-btn"
              aria-label="Select AI Model"
              title="Switch AI model"
              value={selectedModel}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedModel(next);
                try {
                  window.localStorage.setItem("la_chat_model", next);
                } catch {}
              }}
              style={{ cursor: "pointer", paddingRight: 8, maxWidth: 168 }}
            >
              <option value="auto">Auto (Smart)</option>
              <option value="gemini-4-helium">Gemini Helium</option>
              <option value="gemini-4-hydrogen">Gemini Hydrogen</option>
              <option value="nemotron-3.5-super-vl-120b-a12b">Nemotron 3.5 Super</option>
              <option value="openai/gpt-oss-120b">OpenAI OSS 120B</option>
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button
              type="button"
              className={`la-chat-icon-btn ${dictating ? "active" : ""}`}
              aria-label={dictating ? "Stop voice dictation" : "Dictate message"}
              title={dictating ? "Stop dictation" : "Voice dictation"}
              onClick={toggleDictation}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="22" />
              </svg>
            </button>
            <button
              type="button"
              className={`la-chat-icon-btn ${autoSpeakReplies ? "active" : ""}`}
              aria-label={autoSpeakReplies ? "Disable auto voice replies" : "Read AI replies aloud"}
              title={autoSpeakReplies ? "Auto voice replies on" : "Read AI replies aloud"}
              onClick={() => {
                setAutoSpeakReplies((prev) => {
                  const next = !prev;
                  if (!next) {
                    stopSpeaking();
                    setSpeakingMsgId(null);
                  }
                  return next;
                });
              }}
            >
              {autoSpeakReplies ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                </svg>
              )}
            </button>
            <button
              type="button"
              className="ws-chat-tool-btn la-voice-launch-btn"
              aria-label="Talk with AI in voice"
              title="Talk with AI in real-time voice"
              onClick={handleOpenVoiceChat}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3v18M8 7v10M16 7v10M4 11v2M20 11v2" />
              </svg>
              <span className="la-chat-voice-label">Voice</span>
            </button>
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
      </div>
    </form>
  );

  return (
    <div className="ws-shell la-chat-shell" style={{ height: "100%", overflow: "hidden" }}>
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Learning Allied", href: "/home" },
          { label: activeChat ? activeChat.title : "AI Chat" },
        ]}
        actions={
          <>
            <button
              type="button"
              className={`ws-btn ws-btn-sm ${railOpen ? "ws-btn-accent" : ""}`}
              onClick={() => setRailOpen((v) => !v)}
              aria-expanded={railOpen}
              aria-label="Toggle conversations"
              title="Conversations"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" />
                <line x1="3" y1="12" x2="3.01" y2="12" />
                <line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
            </button>
            {activeChat ? (
              <>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  aria-label="Project Memory"
                  title="Project Memory"
                  onClick={handleOpenMemory}
                >
                  <IconMemory size={14} />
                  <span className="ws-btn-label">Memory</span>
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  aria-label="Convert to Research"
                  title="Convert to Research"
                  disabled={converting !== null}
                  onClick={() => handleConvert("research")}
                >
                  <IconSearch size={14} />
                  <span className="ws-btn-label">{converting === "research" ? "Creating…" : "To Research"}</span>
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              aria-label="New Chat"
              title="New Chat"
              onClick={startNewChat}
            >
              <IconPlus size={15} />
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
        <div className="ws-split-main la-chat-stage" style={{ position: "relative" }}>
          <div
            className={`la-chat-horizon ${isEmptyState ? "" : "is-dimmed"}`}
            aria-hidden="true"
          />
          <div
            ref={scrollLogRef}
            onScroll={handleLogScroll}
            className={`ws-chat-log ${isEmptyState ? "is-empty" : ""}`}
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
              ) : isEmptyState ? (
                <div className="la-chat-empty-stage">
                  <div className="la-chat-hero">
                    <h1 className="la-chat-hero-title">Learning Allied AI</h1>
                    <p className="la-chat-hero-subtitle">
                      Learn faster, explore ideas, and build — just start typing below.
                    </p>
                  </div>

                  <div className="la-chat-empty-composer">
                    {renderComposer(true)}
                  </div>

                  {modeSwitcher}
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
                        <div className="ws-chat-msg-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <span className="ws-chat-sender">Learning Allied</span>
                          <button
                            type="button"
                            className="ws-chat-action-mini"
                            onClick={() => handleToggleReadAloud(m.id, m.content)}
                            title={speakingMsgId === m.id ? "Stop speaking" : "Listen to response"}
                          >
                            {speakingMsgId === m.id ? "Stop" : "Listen"}
                          </button>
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

          {/* Composer Dock (shown when conversation is active) */}
          {!isEmptyState ? (
            <div className="ws-chat-dock">
              {renderComposer(false)}
            </div>
          ) : null}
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

      <AiVoiceOverlay
        open={voiceChatOpen}
        audioContext={voiceAudioCtx}
        chatTitle={activeChat?.title}
        onClose={() => {
          setVoiceChatOpen(false);
          setVoiceAudioCtx(null);
        }}
        onFallbackPrompt={async (spokenText) => {
          let reply = "";
          await streamWorkspaceChat(
            {
              chatId: activeChat?.id,
              question: spokenText,
              mode,
              useWebSearch,
              userLevel,
              attachedResourceIds: attachedDocs.map((d) => d.id),
              voiceMode: true,
            },
            {
              onDelta: (c) => {
                reply += c;
              },
            }
          );
          void loadChats();
          return reply;
        }}
      />

      <FocusModeOverlay
        open={focusModeOpen}
        sourceLabel="AI Chat"
        onClose={() => setFocusModeOpen(false)}
        onSendFocusedPrompt={(prompt) => {
          void handleSend(undefined, prompt);
        }}
      />

      <IntegratedToolsDrawer
        tool={drawerTool}
        onClose={() => setDrawerTool(null)}
      />
    </div>
  );
}
