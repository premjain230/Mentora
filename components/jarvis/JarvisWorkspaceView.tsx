"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import {
  jarvisFetch,
  streamJarvisTurn,
  type JarvisActivityItem,
  type JarvisMessage,
  type JarvisPendingCandidate,
  type JarvisPreferences,
  type JarvisSession,
  type JarvisVoiceState,
} from "@/lib/jarvis/client";
import { JarvisVoiceEngine } from "@/lib/jarvis/voice-engine";
import { createUnlockedAudioContext, speakText, stopSpeaking } from "@/lib/voice/speech";
import { VoiceSessionOrb } from "@/components/voice/VoiceSessionOrb";
import { VOICE_CATALOG, type GeminiVoiceName } from "@/components/voice/VoicePickerView";
import { MarkdownView } from "@/components/workspace/MarkdownView";
import { JarvisInlineTeamPanel } from "@/components/jarvis/JarvisInlineTeamPanel";
import { JarvisBuildPreviewPane } from "@/components/jarvis/JarvisBuildPreviewPane";
import { JarvisTurboPanel } from "@/components/jarvis/JarvisTurboPanel";
import { FocusModeOverlay } from "@/components/ai/FocusModeOverlay";
import { IntegratedToolsDrawer, type IntegratedToolId } from "@/components/ai/IntegratedToolsDrawer";
import {
  deriveAppNameFromPrompt,
  isWebsiteBuildIntent,
  resolveBuildOutput,
} from "@/lib/build/jarvis-build";
import { slugify } from "@/components/build/build-types";
import { WorkspaceTopbar } from "@/components/workspace/UiPrimitives";
import { IconPlus } from "@/components/workspace/WorkspaceSvgs";

const STATE_LABELS: Record<JarvisVoiceState, string> = {
  idle: "Ready",
  connecting: "Connecting...",
  listening: "Listening",
  processing: "Thinking...",
  speaking: "Speaking",
  interrupted: "Interrupted",
  paused: "Paused",
  error: "Voice unavailable",
};

type JarvisStarterItem = {
  id: string;
  label: string;
  prompt?: string;
  action?: "upload" | "team" | "voice";
  icon: "sparkles" | "compass" | "layers" | "calendar" | "users" | "upload" | "globe" | "mic";
};

const JARVIS_STARTERS: JarvisStarterItem[] = [
  {
    id: "focus",
    label: "Today's Focus",
    prompt: "What should I work on today based on my current plans and tasks?",
    icon: "sparkles",
  },
  {
    id: "missed",
    label: "What Did I Miss?",
    prompt: "What did I miss recently across my plans, tasks, and updates?",
    icon: "compass",
  },
  {
    id: "projects",
    label: "Active Projects",
    prompt: "What's happening with my active projects and upcoming milestones?",
    icon: "layers",
  },
  {
    id: "roadmap",
    label: "7-Day Plan",
    prompt: "Help me organize my unfinished tasks into a realistic 7-day plan.",
    icon: "calendar",
  },
  {
    id: "team",
    label: "AI Agent Team",
    action: "team",
    icon: "users",
  },
  {
    id: "upload",
    label: "Upload Docs",
    action: "upload",
    icon: "upload",
  },
  {
    id: "google",
    label: "Google Workspace",
    prompt: "Check my Google Workspace calendar, Drive files, and recent emails.",
    icon: "globe",
  },
  {
    id: "voice",
    label: "Voice Mode",
    action: "voice",
    icon: "mic",
  },
];

function JarvisStarterIcon({ icon }: { icon: JarvisStarterItem["icon"] }) {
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
    case "sparkles":
      return (
        <svg {...common}>
          <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z" />
        </svg>
      );
    case "compass":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10" />
          <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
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
    case "calendar":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      );
    case "users":
      return (
        <svg {...common}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "upload":
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="12" y1="18" x2="12" y2="12" />
          <polyline points="9 15 12 12 15 15" />
        </svg>
      );
    case "globe":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
      );
    case "mic":
      return (
        <svg {...common}>
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="22" />
        </svg>
      );
  }
}

function JarvisLogoMark() {
  return (
    <div className="jarvis-brand-mark" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="3" />
        <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
      </svg>
    </div>
  );
}

export function JarvisWorkspaceView({
  modeSwitcher,
}: {
  modeSwitcher?: React.ReactNode;
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, userData, loading: authLoading } = useAuth();

  const [sessions, setSessions] = useState<JarvisSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");
  const [activeTitle, setActiveTitle] = useState<string>("JARVIS");
  const [messages, setMessages] = useState<JarvisMessage[]>([]);
  const [activities, setActivities] = useState<JarvisActivityItem[]>([]);
  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState<"all" | "saved">("all");

  const [voiceState, setVoiceState] = useState<JarvisVoiceState>("idle");
  const [statusMessage, setStatusMessage] = useState("Ready");
  const [audioLevel, setAudioLevel] = useState(0);
  const [voiceActive, setVoiceActive] = useState(false);
  const [muted, setMuted] = useState(false);

  const [subtitle, setSubtitle] = useState<{ role: "user" | "assistant"; text: string; isFinal: boolean } | null>(null);
  const [composerText, setComposerText] = useState("");
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string>("");

  const [railOpen, setRailOpen] = useState(false);
  const [activityDrawerOpen, setActivityDrawerOpen] = useState(false);
  const [feedbackGiven, setFeedbackGiven] = useState<Record<string, "helpful" | "not_helpful">>({});
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [focusModeOpen, setFocusModeOpen] = useState(false);
  const [drawerTool, setDrawerTool] = useState<IntegratedToolId>(null);
  const [explicitTeamMode, setExplicitTeamMode] = useState(false);
  const [buildMode, setBuildMode] = useState(false);
  const [autoPromptMode, setAutoPromptMode] = useState(false);
  const [studyMode, setStudyMode] = useState(false);
  const [turboMode, setTurboMode] = useState(false);
  const [turboStatus, setTurboStatus] = useState<"inactive" | "active" | "paused" | "stopped">("inactive");
  const [turboPanelOpen, setTurboPanelOpen] = useState(false);
  const [selectedModel, setSelectedModel] = useState<string>("auto");

  useEffect(() => {
    try {
      setStudyMode(window.localStorage.getItem("la_study_mode") === "1");
      setTurboMode(window.localStorage.getItem("la_jarvis_turbo_mode") === "1");
      const savedModel = window.localStorage.getItem("la_chat_model");
      if (savedModel) setSelectedModel(savedModel);
    } catch {}
  }, []);

  const toggleStudyMode = () => {
    setStudyMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("la_study_mode", next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  const toggleTurboMode = async () => {
    const next = !turboMode;
    setTurboMode(next);
    try {
      window.localStorage.setItem("la_jarvis_turbo_mode", next ? "1" : "0");
    } catch {}
    if (next) {
      const tz =
        typeof Intl !== "undefined"
          ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
          : "UTC";
      jarvisFetch("/api/jarvis/turbo", {
        method: "POST",
        body: { action: "enable", timeZone: tz },
      })
        .then(() => setTurboStatus("active"))
        .catch(() => {});
    } else {
      jarvisFetch("/api/jarvis/turbo", {
        method: "POST",
        body: { action: "pause" },
      })
        .then(() => setTurboStatus("paused"))
        .catch(() => {});
    }
  };
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewAppName, setPreviewAppName] = useState("Jarvis App");
  const [previewBuilding, setPreviewBuilding] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<Array<{ id: string; name: string; size: number; type: string; content: string; status: "ready" | "error"; error?: string }>>([]);
  const [googleConnected, setGoogleConnected] = useState<boolean | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);

  const [prefs, setPrefs] = useState<JarvisPreferences>({
    preferredVoice: "Sulafat",
    speechEnabled: true,
    subtitlesEnabled: true,
    preferredInteractionMode: "hybrid",
    personalizationEnabled: true,
  });

  const voiceEngineRef = useRef<JarvisVoiceEngine | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const activeSessionRef = useRef<string>("");

  useEffect(() => {
    activeSessionRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const loadSessions = useCallback(async () => {
    if (!user) return [];
    const res = await jarvisFetch<{ sessions: JarvisSession[] }>(
      `/api/jarvis/sessions?saved=${historyFilter === "saved" ? "true" : "false"}&q=${encodeURIComponent(historySearch)}`
    );
    setSessions(res.sessions || []);
    return res.sessions || [];
  }, [user, historyFilter, historySearch]);

  const loadActivityAndPrefs = useCallback(async (sid?: string) => {
    if (!user) return;
    try {
      const res = await jarvisFetch<{
        activities: JarvisActivityItem[];
        jarvisPreferences?: JarvisPreferences;
      }>(`/api/jarvis/activity${sid ? `?sessionId=${encodeURIComponent(sid)}` : ""}`);
      setActivities(res.activities || []);
      if (res.jarvisPreferences) {
        setPrefs(res.jarvisPreferences);
      }
    } catch {}
  }, [user]);

  const openSession = useCallback(async (sessionId: string) => {
    if (!sessionId) return;
    try {
      const res = await jarvisFetch<{
        session: JarvisSession;
        messages: JarvisMessage[];
        activities: JarvisActivityItem[];
      }>(`/api/jarvis/session/${encodeURIComponent(sessionId)}`);
      setActiveSessionId(res.session.id);
      setActiveTitle(res.session.title || "JARVIS");
      setMessages(res.messages || []);
      setActivities(res.activities || []);
      voiceEngineRef.current?.setSessionId(res.session.id);
      setErrorBanner("");
    } catch (err: any) {
      setErrorBanner(err?.message || "Could not load conversation.");
    }
  }, []);

  const resetToFreshChat = useCallback(() => {
    stopSpeaking();
    void voiceEngineRef.current?.stop();
    voiceEngineRef.current?.setSessionId("");
    activeSessionRef.current = "";
    setActiveSessionId("");
    setActiveTitle("New conversation");
    setMessages([]);
    setActivities([]);
    setSubtitle(null);
    setComposerText("");
    setVoiceActive(false);
    setMuted(false);
    setVoiceState("idle");
    setStatusMessage("Ready");
    setErrorBanner("");
    setActivityDrawerOpen(false);
    setRailOpen(false);
    setBuildMode(false);
    setPreviewOpen(false);
    setPreviewHtml("");
    setPreviewBuilding(false);
  }, []);

  const replaceSessionUrl = useCallback((sid?: string) => {
    if (typeof window === "undefined") return;
    try {
      const url = new URL(window.location.href);
      if (url.pathname === "/chat") {
        url.searchParams.set("mode", "jarvis");
      }
      url.searchParams.delete("new");
      if (sid) {
        url.searchParams.set("sessionId", sid);
      } else {
        url.searchParams.delete("sessionId");
      }
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    } catch {}
  }, []);

  const createNewSession = useCallback(async () => {
    if (!user) return "";
    stopSpeaking();
    const res = await jarvisFetch<{ session: JarvisSession }>("/api/jarvis/session", {
      method: "POST",
      body: { action: "create", interactionMode: "hybrid" },
    });
    const newId = res.session.id;
    activeSessionRef.current = newId;
    setActiveSessionId(newId);
    setActiveTitle("New conversation");
    setMessages([]);
    setActivities([]);
    setSubtitle(null);
    setRailOpen(false);
    voiceEngineRef.current?.setSessionId(newId);
    replaceSessionUrl(newId);
    void loadSessions().catch(() => {});
    return newId;
  }, [user, loadSessions, replaceSessionUrl]);

  useEffect(() => {
    if (authLoading || !user) return;
    let cancelled = false;
    (async () => {
      try {
        await loadSessions();
        if (cancelled) return;
        const urlSid = searchParams?.get("sessionId");
        let forceNew = searchParams?.get("new") === "1";
        try {
          if (sessionStorage.getItem("la-jarvis-force-new") === "1") {
            sessionStorage.removeItem("la-jarvis-force-new");
            forceNew = true;
          }
        } catch {}
        if (urlSid && !forceNew) {
          await openSession(urlSid);
          await loadActivityAndPrefs(urlSid);
        } else if (!forceNew && activeSessionRef.current) {
          // The user may have sent a message (creating a fresh session) while
          // conversation history was still loading. Keep that active session
          // instead of resetting the chat and wiping the visible turn.
          await loadActivityAndPrefs(activeSessionRef.current);
        } else {
          resetToFreshChat();
          await loadActivityAndPrefs();
          if (forceNew) {
            replaceSessionUrl();
          }
        }
      } catch (err: any) {
        if (!cancelled) setErrorBanner(err?.message || "Failed to initialize JARVIS.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onNavbarNewChat = () => {
      try {
        sessionStorage.removeItem("la-jarvis-force-new");
      } catch {}
      resetToFreshChat();
      void loadSessions().catch(() => {});
      void loadActivityAndPrefs().catch(() => {});
      replaceSessionUrl();
    };
    window.addEventListener("la:jarvis-new-chat", onNavbarNewChat);
    return () => window.removeEventListener("la:jarvis-new-chat", onNavbarNewChat);
  }, [resetToFreshChat, loadSessions, loadActivityAndPrefs, replaceSessionUrl]);

  useEffect(() => {
    if (searchParams?.get("build") === "1") {
      setBuildMode(true);
      setPreviewOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (searchParams?.get("new") === "1" && user && !authLoading) {
      resetToFreshChat();
      void loadSessions().catch(() => {});
      void loadActivityAndPrefs().catch(() => {});
      replaceSessionUrl();
    }
  }, [searchParams, user, authLoading, resetToFreshChat, loadSessions, loadActivityAndPrefs, replaceSessionUrl]);

  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => {
      void loadSessions().catch(() => {});
    }, 180);
    return () => clearTimeout(t);
  }, [user, historyFilter, historySearch, loadSessions]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      voiceEngineRef.current?.destroy();
      voiceEngineRef.current = null;
    };
  }, []);

  const ensureSessionId = useCallback(async (): Promise<string> => {
    if (activeSessionRef.current) return activeSessionRef.current;
    return createNewSession();
  }, [createNewSession]);

  const sendTextTurn = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || sending) return;

      // Interrupt any active speech immediately while preserving transcript & same session
      stopSpeaking();
      if (voiceState === "speaking" || voiceEngineRef.current?.getState() === "speaking") {
        voiceEngineRef.current?.interruptSpeech();
      }

      setErrorBanner("");
      setSending(true);
      const useTeam = explicitTeamMode;
      const useBuild = buildMode || isWebsiteBuildIntent(text);
      const useAutoPrompt = autoPromptMode;
      const readyFiles = attachedFiles.filter((f) => f.status === "ready");
      const fileContextBlock = readyFiles.length
        ? `\n\n[Attached files:\n${readyFiles.map((f) => `--- ${f.name} (${f.size} bytes) ---\n${f.content.slice(0, 6000)}`).join("\n\n")}\n]`
        : "";
      const finalPrompt = `${text}${fileContextBlock}`;
      setComposerText("");
      setExplicitTeamMode(false);
      setBuildMode(false);
      setAutoPromptMode(false);
      setAttachedFiles([]);
      setPlusMenuOpen(false);

      if (useBuild) {
        setPreviewAppName(deriveAppNameFromPrompt(text));
        setPreviewHtml("");
        setPreviewBuilding(true);
        setPreviewOpen(true);
      }

      const tempUserId = `tmp_u_${Date.now()}`;
      const tempAiId = `tmp_a_${Date.now()}`;

      setMessages((prev) => [
        ...prev,
        { id: tempUserId, role: "user", text, inputMode: "text", transcriptStatus: "final" },
        { id: tempAiId, role: "assistant", text: "", inputMode: "text", transcriptStatus: "streaming" },
      ]);

      setSubtitle(null);
      if (!voiceActive) {
        setVoiceState("processing");
        setStatusMessage("Thinking...");
      }

      try {
        let sid = activeSessionRef.current;
        if (!sid) {
          const created = await jarvisFetch<{ session: JarvisSession }>("/api/jarvis/session", {
            method: "POST",
            body: { action: "create", interactionMode: "hybrid" },
          });
          sid = created.session.id;
          activeSessionRef.current = sid;
          setActiveSessionId(sid);
          voiceEngineRef.current?.setSessionId(sid);
          replaceSessionUrl(sid);
        }

        const modelProvider =
          selectedModel === "nemotron-3.5-super-vl-120b-a12b"
            ? "nvidia"
            : selectedModel === "openai/gpt-oss-120b"
            ? "groq"
            : selectedModel.startsWith("gemini-")
            ? "gemini"
            : "auto";
        const meta = await streamJarvisTurn(
          {
            sessionId: sid,
            message: finalPrompt,
            inputMode: "text",
            explicitTeamRequest: useTeam,
            buildWebsite: useBuild,
            autoPrompt: useAutoPrompt,
            studyMode,
            turboMode,
            model: selectedModel !== "auto" ? selectedModel : undefined,
            provider: modelProvider !== "auto" ? modelProvider : undefined,
            idempotencyKey: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          },
          {
            onStatus: (stage, detail) => {
              if (detail?.adaptiveExecution) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === tempAiId
                      ? {
                          ...m,
                          adaptiveExecution: detail.adaptiveExecution,
                          executionMode: detail.executionMode || m.executionMode,
                        }
                      : m
                  )
                );
              }
              if (stage === "adaptive_team_activated") setStatusMessage("Assembling specialist team...");
              else if (stage === "adaptive_team_progress") setStatusMessage("Team collaborating...");
              else if (stage === "resolving_context") setStatusMessage("Checking workspace...");
              else if (stage === "running_tool") setStatusMessage("Running action...");
              else setStatusMessage("Thinking...");
            },
            onDelta: (chunk) => {
              setMessages((prev) =>
                prev.map((m) => (m.id === tempAiId ? { ...m, text: m.text + chunk } : m))
              );
            },
            onError: (errMsg) => setErrorBanner(errMsg),
          }
        );

        if (meta?.sessionId) {
          activeSessionRef.current = meta.sessionId;
          setActiveSessionId(meta.sessionId);
        }
        if (meta?.sessionTitle) {
          setActiveTitle(meta.sessionTitle);
        }

        if (meta?.userMessage && meta?.assistantMessage) {
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id === tempUserId) return meta.userMessage;
              if (m.id === tempAiId) return meta.assistantMessage;
              return m;
            })
          );

          const resolvedBuild = resolveBuildOutput(
            meta.assistantMessage.text || "",
            deriveAppNameFromPrompt(text)
          );
          if (resolvedBuild.html) {
            setPreviewHtml(resolvedBuild.html);
            setPreviewAppName((prev) => prev || deriveAppNameFromPrompt(text));
            setPreviewOpen(true);
          }

          voiceEngineRef.current?.syncTypedContextToLive(text, meta.assistantMessage.text);

          if (prefs.speechEnabled) {
            const transport = voiceEngineRef.current?.getTransport();
            if (transport === "web_speech" && voiceActive) {
              voiceEngineRef.current?.speakTextWithFallback(meta.assistantMessage.text);
            } else if (!voiceActive || transport !== "gemini_live") {
              speakText(meta.assistantMessage.text, {
                onStart: () => {
                  if (!voiceActive) {
                    setVoiceState("speaking");
                    setStatusMessage("Speaking");
                  }
                },
                onEnd: () => {
                  if (!voiceActive) {
                    setVoiceState("idle");
                    setStatusMessage("Ready");
                  }
                },
                onError: () => {
                  if (!voiceActive) {
                    setVoiceState("idle");
                    setStatusMessage("Ready");
                  }
                },
              });
            }
          }
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAiId ? { ...m, transcriptStatus: "final" } : m
            )
          );
        }

        await Promise.all([loadSessions(), loadActivityAndPrefs(sid)]);
      } catch (err: any) {
        setErrorBanner(err?.message || "Failed to process message.");
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAiId
              ? {
                  ...m,
                  text: "I couldn't complete that request right now. Please try again.",
                  transcriptStatus: "final",
                }
              : m
          )
        );
      } finally {
        setSending(false);
        setPreviewBuilding(false);
        if (!voiceActive) {
          setVoiceState("idle");
          setStatusMessage("Ready");
        }
      }
    },
    [sending, voiceState, voiceActive, prefs.speechEnabled, loadSessions, loadActivityAndPrefs, replaceSessionUrl, explicitTeamMode, buildMode, autoPromptMode, studyMode, turboMode, selectedModel, attachedFiles]
  );

  const startVoiceSession = async () => {
    stopSpeaking();
    const unlockedAudioCtx = createUnlockedAudioContext();
    const sid = await ensureSessionId();
    setErrorBanner("");
    setVoiceActive(true);
    setMuted(false);

    const engine = new JarvisVoiceEngine({
      sessionId: sid,
      audioContext: unlockedAudioCtx,
      onSessionIdResolved: (resolvedSid) => setActiveSessionId(resolvedSid),
      onStateChange: (nextState, details) => {
        setVoiceState(nextState);
        setStatusMessage(
          nextState === "error"
            ? details?.message || "Voice unavailable"
            : STATE_LABELS[nextState]
        );
        if (nextState === "error") {
          setVoiceActive(false);
          if (details?.message) setErrorBanner(details.message);
        }
      },
      onSubtitle: (sub) => setSubtitle(sub),
      onTurnFinalized: ({ role, text }) => {
        if (voiceEngineRef.current?.getTransport() === "web_speech" && role === "user") {
          void sendTextTurn(text);
          return;
        }
        setSubtitle(null);
        setMessages((prev) => [
          ...prev,
          {
            id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            role,
            text,
            inputMode: "voice",
            transcriptStatus: "final",
          },
        ]);
        void loadSessions();
      },
      onToolExecuted: (execRes) => {
        void loadActivityAndPrefs(activeSessionRef.current);
        setMessages((prev) => [
          ...prev,
          {
            id: `tool_${Date.now()}`,
            role: "assistant",
            text: "",
            inputMode: "voice",
            transcriptStatus: "final",
            actionCards: [
              {
                id: `vc_${Date.now()}`,
                toolName: execRes.toolName,
                module: execRes.module,
                status: execRes.status,
                title:
                  execRes.status === "denied"
                    ? execRes.error || "Access denied"
                    : execRes.toolName.replace(/_/g, " "),
                summary: execRes.status,
                href: execRes.result?.href || null,
              },
            ],
          },
        ]);
      },
      onAudioLevel: (lvl) => setAudioLevel(lvl),
    });

    voiceEngineRef.current = engine;
    await engine.start();
  };

  const stopVoiceSession = async () => {
    stopSpeaking();
    await voiceEngineRef.current?.stop();
    setVoiceActive(false);
    setMuted(false);
    setSubtitle(null);
    setVoiceState("idle");
    setStatusMessage("Ready");
  };

  const handleMicButton = async () => {
    if (!voiceActive) {
      await startVoiceSession();
      return;
    }
    if (!voiceEngineRef.current) return;
    const nextMuted = voiceEngineRef.current.toggleMute();
    setMuted(nextMuted);
  };

  const handleEndOrInterrupt = async () => {
    stopSpeaking();
    if (voiceState === "speaking") {
      voiceEngineRef.current?.interruptSpeech();
      if (!voiceActive) {
        setVoiceState("idle");
        setStatusMessage("Ready");
      }
      return;
    }
    if (voiceActive) {
      await stopVoiceSession();
    }
  };

  const handleConfirmCandidate = async (actionId: string, candidate: JarvisPendingCandidate) => {
    const sid = activeSessionId;
    if (!sid) return;
    try {
      const selectedArgs = candidate.friendUid
        ? { friendUid: candidate.friendUid }
        : candidate.id
        ? { planId: candidate.id }
        : {};
      const res = await jarvisFetch<any>("/api/jarvis/action/confirm", {
        method: "POST",
        body: { sessionId: sid, actionId, selectedArgs },
      });

      const ok = res.status === "completed" && res.result?.verified;
      const followUpText = ok
        ? res.toolName === "send_friend_message"
          ? `Sent message to ${res.result?.recipientName || candidate.displayName || "your friend"}.`
          : `Confirmed update for ${res.result?.plan?.title || "your selection"}.`
        : res.error || "Could not complete that action.";

      setMessages((prev) =>
        prev
          .map((m) =>
            m.pendingAction?.id === actionId
              ? { ...m, pendingAction: { ...m.pendingAction, status: "confirmed" as const } }
              : m
          )
          .concat({
            id: `conf_${Date.now()}`,
            role: "assistant",
            text: followUpText,
            inputMode: "text",
            transcriptStatus: "final",
            actionCards: res.result?.href
              ? [
                  {
                    id: `cc_${Date.now()}`,
                    toolName: res.toolName,
                    module: res.module,
                    status: res.status,
                    title: ok ? "Action verified" : "Action status",
                    summary: followUpText,
                    href: res.result.href,
                  },
                ]
              : [],
          })
      );
      await loadActivityAndPrefs(sid);
    } catch (err: any) {
      setErrorBanner(err?.message || "Could not confirm action.");
    }
  };

  const handleCancelPending = async (actionId: string) => {
    if (!activeSessionId) return;
    try {
      await jarvisFetch("/api/jarvis/action/cancel", {
        method: "POST",
        body: { sessionId: activeSessionId, actionId },
      });
      setMessages((prev) =>
        prev.map((m) =>
          m.pendingAction?.id === actionId
            ? { ...m, pendingAction: { ...m.pendingAction, status: "cancelled" as const } }
            : m
        )
      );
    } catch {}
  };

  const handleToggleSaveSession = async (sess: JarvisSession, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await jarvisFetch<{ session: JarvisSession }>("/api/jarvis/session", {
        method: "POST",
        body: { action: "toggle_save", sessionId: sess.id, saved: !sess.saved },
      });
      setSessions((prev) => prev.map((s) => (s.id === sess.id ? res.session : s)));
    } catch {}
  };

  const handleDeleteSession = async (sessId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await jarvisFetch("/api/jarvis/session", {
        method: "POST",
        body: { action: "delete", sessionId: sessId },
      });
      setSessions((prev) => prev.filter((s) => s.id !== sessId));
      if (sessId === activeSessionId) {
        await createNewSession();
      }
    } catch {}
  };

  const firstName = useMemo(() => {
    const raw = userData?.displayName || user?.displayName || "";
    return raw ? raw.split(" ")[0] : "";
  }, [userData, user]);

  const userHandle = useMemo(() => {
    const raw =
      (userData as any)?.username ||
      user?.displayName ||
      (user?.email ? user.email.split("@")[0] : "") ||
      "builder";
    return slugify(raw) || "builder";
  }, [user, userData]);

  const currentVoiceMeta =
    VOICE_CATALOG.find((v) => v.id === prefs.preferredVoice) || VOICE_CATALOG[0];

  const isEmptyState = messages.length === 0 && !sending && !voiceActive;

  const renderComposer = (isHero: boolean) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void sendTextTurn(composerText);
      }}
      className="ws-chat-composer-form"
      style={{ position: "relative" }}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".txt,.md,.csv,.json,.js,.ts,.tsx,.jsx,.py,.html,.css,.sql,.pdf"
        style={{ display: "none" }}
        onChange={async (e) => {
          const list = Array.from(e.target.files || []);
          e.target.value = "";
          const allowedExt = /\.(txt|md|csv|json|js|ts|tsx|jsx|py|html|css|sql|pdf)$/i;
          const maxBytes = 5 * 1024 * 1024;
          for (const file of list) {
            const id = `file_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            if (!allowedExt.test(file.name)) {
              setAttachedFiles((prev) => [
                ...prev,
                { id, name: file.name, size: file.size, type: file.type, content: "", status: "error", error: "Unsupported format." },
              ]);
              continue;
            }
            if (file.size > maxBytes) {
              setAttachedFiles((prev) => [
                ...prev,
                { id, name: file.name, size: file.size, type: file.type, content: "", status: "error", error: "File exceeds 5 MB limit." },
              ]);
              continue;
            }
            try {
              const content = file.name.toLowerCase().endsWith(".pdf")
                ? `[PDF attached: ${file.name} (${Math.round(file.size / 1024)} KB). Paste text or convert to .txt/.md for inline reading.]`
                : await file.text();
              setAttachedFiles((prev) => [
                ...prev,
                { id, name: file.name, size: file.size, type: file.type || "text/plain", content, status: "ready" },
              ]);
            } catch {
              setAttachedFiles((prev) => [
                ...prev,
                { id, name: file.name, size: file.size, type: file.type, content: "", status: "error", error: "Could not read file." },
              ]);
            }
          }
        }}
      />

      {(turboMode || studyMode || explicitTeamMode || buildMode || autoPromptMode || attachedFiles.length > 0) && (
        <div className="ws-chat-attachments-row">
          {turboMode && (
            <span className="ws-pill ws-pill-accent" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <button
                type="button"
                onClick={() => setTurboPanelOpen(true)}
                title="Open Jarvis Turbo Mode panel (goals, approvals, permissions & activity)"
                style={{ background: "none", border: "none", color: "inherit", padding: 0, cursor: "pointer", font: "inherit" }}
              >
                ⚡ Turbo {turboStatus === "active" ? "Active" : turboStatus === "paused" ? "Paused" : "ON"}
              </button>
              <button
                type="button"
                aria-label="Turn off Turbo Mode"
                onClick={() => void toggleTurboMode()}
                style={{ marginLeft: 4, fontWeight: 700 }}
              >
                ×
              </button>
            </span>
          )}
          {studyMode && (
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
          )}
          {explicitTeamMode && (
            <span className="ws-pill ws-pill-accent">
              AI Agent Team
              <button
                type="button"
                aria-label="Cancel AI Agent Team mode"
                onClick={() => setExplicitTeamMode(false)}
                style={{ marginLeft: 4, fontWeight: 700 }}
              >
                ×
              </button>
            </span>
          )}
          {buildMode && (
            <span className="ws-pill ws-pill-accent">
              ✦ Build Website / App
              <button
                type="button"
                aria-label="Cancel Build mode"
                onClick={() => setBuildMode(false)}
                style={{ marginLeft: 4, fontWeight: 700 }}
              >
                ×
              </button>
            </span>
          )}
          {autoPromptMode && (
            <span className="ws-pill ws-pill-accent">
              ✨ Auto-Prompt
              <button
                type="button"
                aria-label="Cancel Auto-Prompt mode"
                onClick={() => setAutoPromptMode(false)}
                style={{ marginLeft: 4, fontWeight: 700 }}
              >
                ×
              </button>
            </span>
          )}
          {attachedFiles.map((f) => (
            <span
              key={f.id}
              title={f.error || f.name}
              className={`ws-pill ${f.status === "error" ? "" : "ws-pill-accent"}`}
              style={f.status === "error" ? { color: "#ef4444" } : undefined}
            >
              {f.name}
              {f.error ? ` (${f.error})` : ""}
              <button
                type="button"
                aria-label={`Remove ${f.name}`}
                onClick={() => setAttachedFiles((prev) => prev.filter((item) => item.id !== f.id))}
                style={{ marginLeft: 4, fontWeight: 700 }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {plusMenuOpen && (
        <>
          <div
            style={{ position: "fixed", inset: 0, zIndex: 40 }}
            onClick={() => setPlusMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            role="menu"
            aria-label="Capabilities and attachments"
            style={{
              position: "absolute",
              bottom: "calc(100% + 10px)",
              left: 8,
              width: 280,
              borderRadius: 14,
              border: "1px solid var(--border-strong, var(--border))",
              background: "var(--bg-elevated, #18181b)",
              color: "var(--text-primary)",
              boxShadow: "0 16px 40px rgba(0,0,0,0.28)",
              padding: 6,
              zIndex: 50,
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            <div style={{ padding: "6px 10px 4px", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", opacity: 0.55 }}>
              Add to conversation
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPlusMenuOpen(false);
                fileInputRef.current?.click();
              }}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "9px 10px", borderRadius: 9, background: "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span>Upload files</span>
              <span style={{ fontSize: 11, opacity: 0.55 }}>Code, CSV, MD, TXT</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPlusMenuOpen(false);
                fileInputRef.current?.click();
              }}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "9px 10px", borderRadius: 9, background: "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span>Attach documents</span>
              <span style={{ fontSize: 11, opacity: 0.55 }}>Max 5 MB</span>
            </button>
            <Link
              href="/plugins"
              role="menuitem"
              onClick={() => setPlusMenuOpen(false)}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "9px 10px", borderRadius: 9, color: "inherit", fontSize: 13, textDecoration: "none" }}
            >
              <span>Connect plugins</span>
              <span style={{ fontSize: 11, fontWeight: 600, color: googleConnected ? "#10b981" : "var(--text-tertiary, #71717a)" }}>
                {googleConnected === true ? "Google Connected" : "Browse"}
              </span>
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPlusMenuOpen(false);
                setActivityDrawerOpen(true);
              }}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "9px 10px", borderRadius: 9, background: "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span>Activity log</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>{activities.length}</span>
            </button>
            <div style={{ height: 1, background: "var(--border)", margin: "4px 6px" }} />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setExplicitTeamMode(true);
                setPlusMenuOpen(false);
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "9px 10px", borderRadius: 9, background: explicitTeamMode ? "rgba(99,102,241,0.12)" : "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 600 }}>Create AI Agent Team</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Coordinate specialists for one complex task</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setBuildMode(true);
                setPreviewOpen(true);
                setPlusMenuOpen(false);
                composerInputRef.current?.focus();
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "9px 10px", borderRadius: 9, background: buildMode ? "rgba(168,85,247,0.14)" : "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 600 }}>✦ Build Website / App</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Open Canvas to build, edit, preview &amp; publish</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPlusMenuOpen(false);
                setTurboPanelOpen(true);
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "9px 10px", borderRadius: 9, background: turboMode ? "rgba(245,158,11,0.14)" : "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 600 }}>⚡ Turbo Mode (Autonomous) {turboMode ? "· ON" : ""}</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Goals, daily planning, approvals &amp; activity log</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                toggleStudyMode();
                setPlusMenuOpen(false);
                composerInputRef.current?.focus();
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "9px 10px", borderRadius: 9, background: studyMode ? "rgba(16,185,129,0.14)" : "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 600 }}>🧠 Study Mode (Neuroscience) {studyMode ? "· ON" : ""}</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Chunking, active recall, dual coding &amp; web photos</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setAutoPromptMode((v) => !v);
                setPlusMenuOpen(false);
                composerInputRef.current?.focus();
              }}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "9px 10px", borderRadius: 9, background: autoPromptMode ? "rgba(59,130,246,0.14)" : "transparent", border: "none", color: "inherit", fontSize: 13, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ fontWeight: 600 }}>✨ Auto-Prompt {autoPromptMode ? "(ON)" : ""}</span>
              <span style={{ fontSize: 11, opacity: 0.65 }}>Add hidden design &amp; 3D quality rules automatically</span>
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
          </div>
        </>
      )}

      <div className={`ws-chat-composer-box ${isHero ? "is-hero" : ""}`}>
        <textarea
          ref={composerInputRef}
          className="ws-chat-textarea"
          value={composerText}
          onChange={(e) => setComposerText(e.target.value)}
          placeholder={
            buildMode
              ? "Describe the website or app to build (live preview included)..."
              : explicitTeamMode
              ? "Describe the task for your AI Agent Team..."
              : isHero
              ? "Type your request..."
              : "Ask JARVIS a follow-up..."
          }
          rows={1}
          disabled={sending}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void sendTextTurn(composerText);
            }
          }}
        />
        <div className="ws-chat-composer-bar">
          <div className="ws-chat-composer-tools">
            <button
              type="button"
              className={`la-chat-icon-btn ${plusMenuOpen ? "active" : ""}`}
              title="Add files, plugins, activity, or AI Agent Team"
              aria-label="Open capabilities and attachments menu"
              aria-expanded={plusMenuOpen}
              onClick={() => {
                const next = !plusMenuOpen;
                setPlusMenuOpen(next);
                if (next && googleConnected === null) {
                  if (!user) {
                    setGoogleConnected(false);
                  } else {
                    user
                      .getIdToken()
                      .then((token) =>
                        fetch("/api/integrations/google/status", {
                          headers: { Authorization: `Bearer ${token}` },
                          credentials: "same-origin",
                        })
                      )
                      .then((r) => (r.ok ? r.json() : null))
                      .then((d) => setGoogleConnected(Boolean(d?.connected)))
                      .catch(() => setGoogleConnected(false));
                  }
                }
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
            <button
              type="button"
              className={`la-chat-icon-btn ${attachedFiles.length > 0 ? "active" : ""}`}
              aria-label="Attach files"
              title="Attach files"
              onClick={() => fileInputRef.current?.click()}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
              </svg>
              {attachedFiles.length > 0 ? <span>{attachedFiles.length}</span> : null}
            </button>
            <button
              type="button"
              className={`ws-chat-tool-btn ${turboMode ? "active" : ""}`}
              aria-pressed={turboMode}
              title="Turbo Mode: Give Jarvis ongoing goals for daily planning, prepared deliverables & approval-gated actions"
              onClick={() => void toggleTurboMode()}
            >
              <span>⚡ {turboMode ? "Turbo ON" : "Turbo"}</span>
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
              className={`la-chat-icon-btn ${
                voiceActive ? (muted ? "" : "active") : ""
              }`}
              onClick={() => void handleMicButton()}
              aria-label={
                !voiceActive
                  ? "Start voice"
                  : muted
                  ? "Unmute microphone"
                  : "Mute microphone"
              }
              title={
                !voiceActive
                  ? "Start live voice"
                  : muted
                  ? "Unmute microphone"
                  : "Mute microphone"
              }
            >
              {muted ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="2" y1="2" x2="22" y2="22" />
                  <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />
                  <path d="M5 10v2a7 7 0 0 0 12 5" />
                  <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />
                  <line x1="12" y1="19" x2="12" y2="22" />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="22" />
                </svg>
              )}
            </button>
            <button
              type="button"
              className={`la-chat-icon-btn ${prefs.speechEnabled ? "active" : ""}`}
              onClick={() => {
                const next = !prefs.speechEnabled;
                if (!next) stopSpeaking();
                const nextPrefs = { ...prefs, speechEnabled: next };
                setPrefs(nextPrefs);
                void jarvisFetch("/api/jarvis/session", {
                  method: "POST",
                  body: { action: "update_preferences", preferences: nextPrefs },
                }).catch(() => {});
              }}
              aria-label={prefs.speechEnabled ? "Mute voice output" : "Enable voice output"}
              title={prefs.speechEnabled ? "Sound on" : "Sound off"}
            >
              {prefs.speechEnabled ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              )}
            </button>
            {(voiceActive || voiceState === "speaking") && (
              <button
                type="button"
                className="la-chat-icon-btn"
                onClick={() => void handleEndOrInterrupt()}
                aria-label={voiceState === "speaking" ? "Interrupt speech" : "End voice session"}
                title={voiceState === "speaking" ? "Interrupt" : "End voice"}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            )}
            <button
              type="submit"
              className="ws-chat-send-btn"
              disabled={sending || !composerText.trim()}
              aria-label="Send message"
            >
              {sending ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="6" width="12" height="12" rx="2" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 19V5M5 12l7-7 7 7" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>
    </form>
  );

  return (
    <div className="ws-shell la-chat-shell jarvis-shell" style={{ height: "100%", overflow: "hidden" }}>
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Learning Allied", href: "/home" },
          { label: activeSessionId && activeTitle !== "New conversation" ? activeTitle : "Jarvis AI" },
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
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              aria-label="New Chat"
              title="New Chat"
              onClick={() => {
                resetToFreshChat();
                replaceSessionUrl();
              }}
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
        <aside className={`ws-split-rail ${railOpen ? "open" : ""}`} aria-label="JARVIS conversations">
          <div style={{ padding: 12, borderBottom: "1px solid var(--border)", display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
              <strong style={{ fontSize: 13 }}>Conversations</strong>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => {
                    resetToFreshChat();
                    replaceSessionUrl();
                  }}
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
              placeholder="Search history..."
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              aria-label="Search JARVIS conversation history"
            />
            <div className="jarvis-filter-row" style={{ padding: 0 }}>
              <button
                type="button"
                className={`jarvis-filter-pill ${historyFilter === "all" ? "is-active" : ""}`}
                onClick={() => setHistoryFilter("all")}
              >
                All
              </button>
              <button
                type="button"
                className={`jarvis-filter-pill ${historyFilter === "saved" ? "is-active" : ""}`}
                onClick={() => setHistoryFilter("saved")}
              >
                Saved
              </button>
            </div>
          </div>

          <div className="jarvis-session-list">
            {sessions.length === 0 ? (
              <div style={{ padding: "18px 10px", fontSize: 12.5, color: "var(--jv-text-muted)", textAlign: "center" }}>
                {historyFilter === "saved" ? "No saved conversations yet." : "No conversations yet."}
              </div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  role="button"
                  tabIndex={0}
                  className={`jarvis-session-item ${s.id === activeSessionId ? "is-active" : ""}`}
                  onClick={() => {
                    void openSession(s.id);
                    replaceSessionUrl(s.id);
                    setRailOpen(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      void openSession(s.id);
                      replaceSessionUrl(s.id);
                      setRailOpen(false);
                    }
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="jarvis-session-title">{s.title}</div>
                    <div className="jarvis-session-meta">{s.messageCount || 0} messages</div>
                  </div>
                  <div style={{ display: "flex", gap: 4 }}>
                    <button
                      type="button"
                      className="ws-btn ws-btn-ghost ws-btn-sm"
                      style={{ padding: "2px 6px", fontSize: 11 }}
                      title={s.saved ? "Unsave" : "Save conversation"}
                      onClick={(e) => handleToggleSaveSession(s, e)}
                    >
                      {s.saved ? "★" : "☆"}
                    </button>
                    <button
                      type="button"
                      className="ws-btn ws-btn-ghost ws-btn-sm"
                      style={{ padding: "2px 6px", fontSize: 11 }}
                      title="Delete conversation"
                      onClick={(e) => handleDeleteSession(s.id, e)}
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Main Conversation Pane (Same architecture as /chat mode chat, purple Jarvis horizon) */}
        <div
          className="ws-split-main"
          style={{
            display: "grid",
            gridTemplateColumns: previewOpen ? "minmax(320px, 46%) minmax(0, 54%)" : "minmax(0, 1fr)",
            minWidth: 0,
            minHeight: 0,
            overflow: "hidden",
          }}
        >
        <div className="la-chat-stage" style={{ position: "relative", display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, overflow: "hidden" }}>
          <div
            className={`la-chat-horizon is-jarvis-horizon ${isEmptyState ? "" : "is-dimmed"}`}
            aria-hidden="true"
          />
          <div className={`ws-chat-log ${isEmptyState ? "is-empty" : ""}`}>
            <div className="ws-chat-thread">
              {errorBanner && (
                <div
                  role="alert"
                  style={{
                    padding: "10px 14px",
                    borderRadius: 12,
                    border: "1px solid rgba(239,68,68,0.45)",
                    background: "rgba(239,68,68,0.1)",
                    fontSize: 13,
                  }}
                >
                  {errorBanner}
                </div>
              )}

              {isEmptyState ? (
                <div className="la-chat-empty-stage">
                  <div className="la-chat-hero">
                    <h1 className="la-chat-hero-title">Jarvis AI</h1>
                    <p className="la-chat-hero-subtitle">
                      Plan, execute, and connect your tools — just start typing below.
                    </p>
                  </div>

                  <div className="la-chat-empty-composer">
                    {renderComposer(true)}
                  </div>

                  {modeSwitcher}
                </div>
              ) : (
                <>
                  {messages.map((m) =>
                    m.role === "user" ? (
                      <div key={m.id} className="ws-chat-msg is-user">
                        <div className="ws-chat-bubble-user">{m.text}</div>
                      </div>
                    ) : (
                      <div key={m.id} className="ws-chat-msg is-assistant">
                        <div className="ws-chat-msg-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <span className="ws-chat-sender">Jarvis AI</span>
                          {m.text && (
                            <button
                              type="button"
                              className="ws-chat-action-mini"
                              onClick={() =>
                                speakText(m.text, {
                                  onStart: () => {
                                    if (!voiceActive) {
                                      setVoiceState("speaking");
                                      setStatusMessage("Speaking");
                                    }
                                  },
                                  onEnd: () => {
                                    if (!voiceActive) {
                                      setVoiceState("idle");
                                      setStatusMessage("Ready");
                                    }
                                  },
                                })
                              }
                            >
                              Listen
                            </button>
                          )}
                        </div>
                        <div className="ws-chat-bubble-assistant">
                          {m.text ? (
                            <MarkdownView content={m.text} />
                          ) : m.transcriptStatus === "streaming" ? (
                            <span style={{ color: "var(--text-muted)" }}>Thinking...</span>
                          ) : null}
                        </div>

                        {m.adaptiveExecution && (
                          <JarvisInlineTeamPanel execution={m.adaptiveExecution} />
                        )}

                        {(() => {
                          const msgHtml =
                            m.transcriptStatus !== "streaming"
                              ? resolveBuildOutput(m.text || "").html
                              : "";
                          if (!msgHtml) return null;
                          return (
                            <div
                              style={{
                                marginTop: 10,
                                padding: "10px 12px",
                                borderRadius: 12,
                                border: "1px solid rgba(168,85,247,0.35)",
                                background: "rgba(168,85,247,0.08)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 10,
                                flexWrap: "wrap",
                              }}
                            >
                              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
                                <span style={{ color: "#a855f7", fontWeight: 700 }}>✦</span>
                                <span style={{ fontWeight: 600 }}>Live Website Preview Ready</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setPreviewHtml(msgHtml);
                                  setPreviewOpen(true);
                                }}
                                style={{
                                  padding: "5px 12px",
                                  borderRadius: 999,
                                  border: "none",
                                  background: "#ededed",
                                  color: "#09090b",
                                  fontSize: 12,
                                  fontWeight: 700,
                                  cursor: "pointer",
                                }}
                              >
                                Open Preview →
                              </button>
                            </div>
                          );
                        })()}

                        {m.actionCards && m.actionCards.length > 0 && (
                          <div className="la-vs-step-list" style={{ marginTop: 8 }}>
                            {m.actionCards.map((card) => (
                              <div key={card.id} className="la-vs-step-row">
                                <span
                                  className={`la-vs-step-check ${
                                    card.status === "denied" || card.status === "failed"
                                      ? "is-err"
                                      : card.status === "clarification_required"
                                      ? "is-warn"
                                      : ""
                                  }`}
                                  aria-hidden="true"
                                >
                                  {card.status === "denied" || card.status === "failed" ? "!" : "✓"}
                                </span>
                                <span>
                                  {card.title}
                                  {card.summary ? ` — ${card.summary}` : ""}
                                </span>
                                {card.href && (
                                  <Link href={card.href} className="la-vs-step-link">
                                    Open →
                                  </Link>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {m.pendingAction && m.pendingAction.status === "pending" && (
                          <div className="jarvis-pending-card" style={{ marginTop: 8 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 600 }}>{m.pendingAction.summary}</div>
                            <div className="jarvis-pending-options">
                              {(m.pendingAction.candidates || []).map((cand, idx) => (
                                <button
                                  key={cand.friendUid || cand.id || idx}
                                  type="button"
                                  className="jarvis-ctrl-btn"
                                  onClick={() => void handleConfirmCandidate(m.pendingAction!.id, cand)}
                                >
                                  {cand.displayName || cand.title}
                                  {cand.username ? ` (@${cand.username})` : ""}
                                </button>
                              ))}
                              <button
                                type="button"
                                className="jarvis-ctrl-btn is-danger"
                                onClick={() => void handleCancelPending(m.pendingAction!.id)}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {((m.sourceRefs && m.sourceRefs.length > 0) || m.text) && (
                          <div className="la-vs-turn-meta" style={{ marginTop: 6 }}>
                            {(m.sourceRefs || []).map((ref) => (
                              <Link key={ref.href} href={ref.href} className="la-vs-step-link">
                                {ref.label} ↗
                              </Link>
                            ))}
                            {m.text && (
                              <span style={{ display: "inline-flex", gap: 4, marginLeft: "auto" }}>
                                <button
                                  type="button"
                                  className="la-vs-chip"
                                  style={{
                                    padding: "2px 7px",
                                    fontSize: 11,
                                    opacity: feedbackGiven[m.id] === "helpful" ? 1 : 0.7,
                                  }}
                                  onClick={() => {
                                    setFeedbackGiven((p) => ({ ...p, [m.id]: "helpful" }));
                                    void jarvisFetch("/api/jarvis/feedback", {
                                      method: "POST",
                                      body: { sessionId: activeSessionId, messageId: m.id, rating: "helpful" },
                                    }).catch(() => {});
                                  }}
                                  aria-label="Helpful"
                                >
                                  👍
                                </button>
                                <button
                                  type="button"
                                  className="la-vs-chip"
                                  style={{
                                    padding: "2px 7px",
                                    fontSize: 11,
                                    opacity: feedbackGiven[m.id] === "not_helpful" ? 1 : 0.7,
                                  }}
                                  onClick={() => {
                                    setFeedbackGiven((p) => ({ ...p, [m.id]: "not_helpful" }));
                                    void jarvisFetch("/api/jarvis/feedback", {
                                      method: "POST",
                                      body: { sessionId: activeSessionId, messageId: m.id, rating: "not_helpful" },
                                    }).catch(() => {});
                                  }}
                                  aria-label="Not helpful"
                                >
                                  👎
                                </button>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  )}

                  {(voiceActive || voiceState !== "idle") && (
                    <div className="la-vs-orb-stage" style={{ padding: "12px 0" }}>
                      <VoiceSessionOrb
                        state={voiceState}
                        audioLevel={audioLevel}
                        size={voiceActive ? 120 : 88}
                        accentHue={currentVoiceMeta.hue}
                      />
                      <div className="la-vs-state-label">{statusMessage || STATE_LABELS[voiceState]}</div>
                      {prefs.subtitlesEnabled && subtitle && (
                        <div className="la-vs-live-caption" aria-live="polite">
                          {subtitle.role === "user" ? "You: " : ""}
                          {subtitle.text}
                        </div>
                      )}
                    </div>
                  )}

                  <div ref={feedEndRef} />
                </>
              )}
            </div>
          </div>

          {!isEmptyState && (
            <div className="ws-chat-composer-dock">
              {renderComposer(false)}
            </div>
          )}
        </div>

        {previewOpen && (
          <JarvisBuildPreviewPane
            html={previewHtml}
            appName={previewAppName}
            building={previewBuilding}
            userHandle={userHandle}
            getAuthToken={user ? () => user.getIdToken() : null}
            onClose={() => setPreviewOpen(false)}
          />
        )}
        </div>
      </div>

      {/* Slide-over Activity Log Drawer (opened from + menu) */}
      {activityDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="JARVIS Activity Log"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 90,
            background: "rgba(0,0,0,0.55)",
            display: "flex",
            justifyContent: "flex-end",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActivityDrawerOpen(false);
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 380,
              height: "100%",
              background: "var(--bg-card)",
              borderLeft: "1px solid var(--border)",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div className="jarvis-right-head">
              <strong style={{ fontSize: 14 }}>Authorized Action History</strong>
              <button
                type="button"
                className="la-vs-icon-btn"
                onClick={() => setActivityDrawerOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="jarvis-transcript-scroll">
              {activities.length === 0 ? (
                <div style={{ padding: "20px 8px", fontSize: 13, color: "var(--text-muted)" }}>
                  No authorized actions recorded in this session yet.
                </div>
              ) : (
                activities.map((act) => (
                  <div key={act.id} className="jarvis-action-card">
                    <div style={{ minWidth: 0 }}>
                      <div className="jarvis-action-card-title">
                        {act.actionType.replace(/_/g, " ")} · {act.status}
                      </div>
                      <div className="jarvis-action-card-sub">{act.resultSummary}</div>
                    </div>
                    {act.resourceReferences?.[0]?.href && (
                      <Link href={act.resourceReferences[0].href} className="jarvis-action-link">
                        View →
                      </Link>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <JarvisTurboPanel
        open={turboPanelOpen}
        onClose={() => setTurboPanelOpen(false)}
        onStatusChange={(nextStatus) => {
          setTurboStatus(nextStatus);
          const isActive = nextStatus === "active";
          setTurboMode(isActive);
          try {
            window.localStorage.setItem("la_jarvis_turbo_mode", isActive ? "1" : "0");
          } catch {}
        }}
      />

      <FocusModeOverlay
        open={focusModeOpen}
        sourceLabel="Jarvis"
        onClose={() => setFocusModeOpen(false)}
        onSendFocusedPrompt={(prompt) => {
          void sendTextTurn(prompt);
        }}
      />

      <IntegratedToolsDrawer
        tool={drawerTool}
        onClose={() => setDrawerTool(null)}
      />
    </div>
  );
}
