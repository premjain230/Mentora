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
import { VOICE_CATALOG, VoicePickerView, type GeminiVoiceName } from "@/components/voice/VoicePickerView";
import { MarkdownView } from "@/components/workspace/MarkdownView";
import { JarvisInlineTeamPanel } from "@/components/jarvis/JarvisInlineTeamPanel";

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

  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileTranscriptOpen, setMobileTranscriptOpen] = useState(false);
  const [activityDrawerOpen, setActivityDrawerOpen] = useState(false);
  const [voicePickerOpen, setVoicePickerOpen] = useState(false);
  const [feedbackGiven, setFeedbackGiven] = useState<Record<string, "helpful" | "not_helpful">>({});
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [explicitTeamMode, setExplicitTeamMode] = useState(false);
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
    setVoicePickerOpen(false);
    setActivityDrawerOpen(false);
    setMobileLeftOpen(false);
    setMobileTranscriptOpen(false);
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
    setVoicePickerOpen(false);
    setMobileLeftOpen(false);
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
      const readyFiles = attachedFiles.filter((f) => f.status === "ready");
      const fileContextBlock = readyFiles.length
        ? `\n\n[Attached files:\n${readyFiles.map((f) => `--- ${f.name} (${f.size} bytes) ---\n${f.content.slice(0, 6000)}`).join("\n\n")}\n]`
        : "";
      const finalPrompt = `${text}${fileContextBlock}`;
      setComposerText("");
      setExplicitTeamMode(false);
      setAttachedFiles([]);
      setPlusMenuOpen(false);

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

        const meta = await streamJarvisTurn(
          {
            sessionId: sid,
            message: finalPrompt,
            inputMode: "text",
            explicitTeamRequest: useTeam,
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
        if (!voiceActive) {
          setVoiceState("idle");
          setStatusMessage("Ready");
        }
      }
    },
    [sending, voiceState, voiceActive, prefs.speechEnabled, loadSessions, loadActivityAndPrefs, replaceSessionUrl, explicitTeamMode, attachedFiles]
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

  const handleVoiceSelected = async (voice: GeminiVoiceName) => {
    const nextPrefs = { ...prefs, preferredVoice: voice };
    setPrefs(nextPrefs);
    setVoicePickerOpen(false);
    try {
      await jarvisFetch("/api/jarvis/session", {
        method: "POST",
        body: { action: "update_preferences", preferences: nextPrefs },
      });
    } catch {}
    if (voiceActive) {
      await stopVoiceSession();
      await startVoiceSession();
    }
  };

  const firstName = useMemo(() => {
    const raw = userData?.displayName || user?.displayName || "";
    return raw ? raw.split(" ")[0] : "";
  }, [userData, user]);

  const currentVoiceMeta =
    VOICE_CATALOG.find((v) => v.id === prefs.preferredVoice) || VOICE_CATALOG[0];

  return (
    <div className="jarvis-shell">
      <div className={`jarvis-layout ${leftCollapsed ? "is-left-collapsed" : ""}`}>
        {/* ── LEFT HISTORY SIDEBAR ── */}
        <aside className={`jarvis-left ${mobileLeftOpen ? "is-mobile-open" : ""}`} aria-label="JARVIS conversations">
          <div className="jarvis-left-head">
            <div className="jarvis-brand">
              <JarvisLogoMark />
              <div>
                <h1 className="jarvis-brand-title">JARVIS</h1>
                <div className="jarvis-brand-sub">Learning Allied</div>
              </div>
            </div>
            <button
              type="button"
              className="jarvis-ctrl-btn jarvis-mobile-only"
              onClick={() => setMobileLeftOpen(false)}
              aria-label="Close history"
              title="Close history"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="jarvis-left-actions">
            <button type="button" className="jarvis-new-btn" onClick={() => void createNewSession()}>
              <span>+ New Conversation</span>
            </button>
            <input
              type="search"
              className="jarvis-search-input"
              placeholder="Search history..."
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              aria-label="Search JARVIS conversation history"
            />
          </div>

          <div className="jarvis-filter-row">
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
                    setMobileLeftOpen(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      void openSession(s.id);
                      setMobileLeftOpen(false);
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

          <div className="jarvis-left-foot">
            <button
              type="button"
              className="jarvis-ctrl-btn"
              style={{ width: "100%", justifyContent: "center" }}
              onClick={() => {
                setVoicePickerOpen(true);
                setMobileLeftOpen(false);
              }}
            >
              Voice: {prefs.preferredVoice}
            </button>
          </div>
        </aside>

        {/* ── UNIFIED VOICE + CONVERSATION STAGE (Reference Architecture) ── */}
        <section className="la-vs-shell" aria-label="JARVIS Voice and Conversation Stage">
          <header className="la-vs-topbar">
            <div className="la-vs-topbar-left">
              <button
                type="button"
                className="la-vs-icon-btn jarvis-mobile-only"
                onClick={() => setMobileLeftOpen(true)}
                aria-label="Conversation history"
                title="History"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                  <path d="M12 7v5l3 2" />
                </svg>
                <span className="la-vs-btn-label">History</span>
              </button>
              <button
                type="button"
                className="la-vs-icon-btn jarvis-desktop-only-btn"
                onClick={() => setLeftCollapsed((p) => !p)}
                title={leftCollapsed ? "Show history" : "Hide history"}
                aria-label="Toggle history sidebar"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <path d="M9 4v16" />
                </svg>
              </button>
              <span className="la-vs-topbar-title">JARVIS</span>
              <span className="la-vs-topbar-context">· {activeTitle}</span>
            </div>

            <div className="la-vs-topbar-actions">
              {voiceActive && messages.length > 0 && (
                <button
                  type="button"
                  className={`la-vs-icon-btn jarvis-mobile-only ${mobileTranscriptOpen ? "is-active" : ""}`}
                  onClick={() => setMobileTranscriptOpen((v) => !v)}
                  aria-label={mobileTranscriptOpen ? "Focus voice orb" : "Show transcript"}
                  title={mobileTranscriptOpen ? "Voice view" : "Transcript"}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                className="la-vs-icon-btn jarvis-mobile-only"
                onClick={() => void createNewSession()}
                aria-label="New JARVIS chat"
                title="New chat"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
              <button
                type="button"
                className={`la-vs-icon-btn ${activityDrawerOpen ? "is-active" : ""}`}
                onClick={() => setActivityDrawerOpen((v) => !v)}
                aria-label={`Activity (${activities.length})`}
                title={`Activity (${activities.length})`}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                </svg>
                <span className="la-vs-btn-label">Activity ({activities.length})</span>
                {activities.length > 0 && (
                  <span className="la-vs-badge-dot" aria-hidden="true">{activities.length}</span>
                )}
              </button>
              <button
                type="button"
                className={`la-vs-icon-btn ${voicePickerOpen ? "is-active" : ""}`}
                onClick={() => setVoicePickerOpen((v) => !v)}
                title="Choose a voice"
                aria-label="Choose a voice"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="4" y1="21" x2="4" y2="14" />
                  <line x1="4" y1="10" x2="4" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12" y2="3" />
                  <line x1="20" y1="21" x2="20" y2="16" />
                  <line x1="20" y1="12" x2="20" y2="3" />
                  <line x1="1" y1="14" x2="7" y2="14" />
                  <line x1="9" y1="8" x2="15" y2="8" />
                  <line x1="17" y1="16" x2="23" y2="16" />
                </svg>
                <span className="la-vs-btn-label">{prefs.preferredVoice}</span>
              </button>
            </div>
          </header>

          {voicePickerOpen ? (
            <VoicePickerView
              initialVoice={prefs.preferredVoice}
              primaryLabel="Get Started"
              onConfirm={(v) => void handleVoiceSelected(v)}
              onCancel={() => setVoicePickerOpen(false)}
            />
          ) : (
            <main
              className={`la-vs-main ${voiceActive && !mobileTranscriptOpen ? "is-mobile-voice-hero" : ""} ${
                messages.length === 0 && !sending && !voiceActive ? "is-empty-hero" : ""
              }`}
              style={{ position: "relative" }}
            >
              <div
                className={`la-chat-horizon ${messages.length === 0 && !sending && !voiceActive ? "" : "is-dimmed"}`}
                aria-hidden="true"
              />
              {/* Upper Scrollable Live Conversation & Verified Action Steps */}
              <div className="la-vs-feed" style={{ position: "relative", zIndex: 2 }}>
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

                {messages.length === 0 ? (
                  <div className="la-chat-empty-stage" style={{ minHeight: "auto", padding: "0 18px" }}>
                    <div className="la-chat-hero">
                      <h1 className="la-chat-hero-title">
                        Jarvis AI
                      </h1>
                      <p className="la-chat-hero-subtitle">
                        Plan, execute, and connect your tools — just start typing below.
                      </p>
                    </div>
                  </div>
                ) : (
                  messages.map((m) =>
                    m.role === "user" ? (
                      <div key={m.id} className="la-vs-turn-user">
                        {m.text}
                      </div>
                    ) : (
                      <div key={m.id} className="la-vs-turn-ai">
                        {m.text ? (
                          <div className="la-vs-turn-ai-text">
                            <MarkdownView content={m.text} />
                          </div>
                        ) : m.transcriptStatus === "streaming" ? (
                          <div className="la-vs-turn-ai-text" style={{ color: "var(--text-muted)" }}>
                            Thinking...
                          </div>
                        ) : null}

                        {/* Inline Adaptive Multi-Agent Execution Panel (real backend state) */}
                        {m.adaptiveExecution && (
                          <JarvisInlineTeamPanel execution={m.adaptiveExecution} />
                        )}

                        {/* Inline Checkmark Execution Steps (Reference Image 3 style) */}
                        {m.actionCards && m.actionCards.length > 0 && (
                          <div className="la-vs-step-list">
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

                        {/* Pending Clarification / Confirmation Candidates */}
                        {m.pendingAction && m.pendingAction.status === "pending" && (
                          <div className="jarvis-pending-card">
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

                        {/* Source Pills & Listen Action */}
                        {(m.text || (m.sourceRefs && m.sourceRefs.length > 0)) && (
                          <div className="la-vs-turn-meta">
                            {m.text && (
                              <button
                                type="button"
                                className="la-vs-chip"
                                style={{ padding: "2px 9px", fontSize: 11 }}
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
                  )
                )}
                <div ref={feedEndRef} />
              </div>

              {/* Centered Luminous Voice Orb & Live Subtitles (shown when voice is active or speaking) */}
              {(voiceActive || voiceState !== "idle") && (
                <div className="la-vs-orb-stage">
                  <VoiceSessionOrb
                    state={voiceState}
                    audioLevel={audioLevel}
                    size={voiceActive ? 142 : 104}
                    accentHue={currentVoiceMeta.hue}
                  />
                  <div className="la-vs-state-label">{statusMessage || STATE_LABELS[voiceState]}</div>
                  {prefs.subtitlesEnabled && subtitle && (
                    <div className="la-vs-live-caption" aria-live="polite">
                      {subtitle.role === "user" ? "You: " : ""}
                      {subtitle.text}
                    </div>
                  )}
                  {voiceActive && messages.length > 0 && !mobileTranscriptOpen && (
                    <button
                      type="button"
                      className="la-vs-chip la-vs-mobile-transcript-pill"
                      onClick={() => setMobileTranscriptOpen(true)}
                    >
                      {messages.length} {messages.length === 1 ? "message" : "messages"} · View transcript
                    </button>
                  )}
                </div>
              )}

              {/* Bottom Floating Composer Dock ("Add to the conversation") */}
              <form
                className="la-vs-dock"
                style={{ position: "relative", zIndex: 2 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendTextTurn(composerText);
                }}
              >
                <div className="la-vs-dock-row-mobile">
                  <button
                    type="button"
                    className={`la-vs-round-btn la-vs-dock-mic-mobile ${
                      voiceActive
                        ? muted
                          ? "is-muted"
                          : "is-listening"
                        : ""
                    }`}
                    onClick={() => void handleMicButton()}
                    aria-label={
                      !voiceActive
                        ? "Start voice"
                        : muted
                        ? "Unmute microphone"
                        : "Mute microphone"
                    }
                  >
                    {muted ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <line x1="2" y1="2" x2="22" y2="22" />
                        <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />
                        <path d="M5 10v2a7 7 0 0 0 12 5" />
                        <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />
                        <line x1="12" y1="19" x2="12" y2="22" />
                      </svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                        <line x1="12" y1="19" x2="12" y2="22" />
                      </svg>
                    )}
                  </button>

                  <div className="la-vs-dock-pill" style={{ position: "relative" }}>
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

                    {(explicitTeamMode || attachedFiles.length > 0) && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "8px 12px 0" }}>
                        {explicitTeamMode && (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              fontSize: 11.5,
                              fontWeight: 600,
                              padding: "3px 9px",
                              borderRadius: 999,
                              background: "rgba(99,102,241,0.14)",
                              color: "var(--accent, #6366f1)",
                              border: "1px solid rgba(99,102,241,0.28)",
                            }}
                          >
                            AI Agent Team
                            <button
                              type="button"
                              aria-label="Cancel AI Agent Team mode"
                              onClick={() => setExplicitTeamMode(false)}
                              style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", padding: 0, lineHeight: 1 }}
                            >
                              ×
                            </button>
                          </span>
                        )}
                        {attachedFiles.map((f) => (
                          <span
                            key={f.id}
                            title={f.error || f.name}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              fontSize: 11.5,
                              padding: "3px 9px",
                              borderRadius: 999,
                              background: f.status === "error" ? "rgba(239,68,68,0.12)" : "var(--bg-subtle, rgba(127,127,127,0.12))",
                              color: f.status === "error" ? "#ef4444" : "var(--text-primary)",
                              border: "1px solid var(--border)",
                            }}
                          >
                            {f.name}
                            {f.error ? ` (${f.error})` : ""}
                            <button
                              type="button"
                              aria-label={`Remove ${f.name}`}
                              onClick={() => setAttachedFiles((prev) => prev.filter((item) => item.id !== f.id))}
                              style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", padding: 0, lineHeight: 1 }}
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
                            href="/settings"
                            role="menuitem"
                            onClick={() => setPlusMenuOpen(false)}
                            style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "9px 10px", borderRadius: 9, color: "inherit", fontSize: 13, textDecoration: "none" }}
                          >
                            <span>Connect plugins</span>
                            <span style={{ fontSize: 11, fontWeight: 600, color: googleConnected ? "#10b981" : "var(--text-tertiary, #71717a)" }}>
                              {googleConnected === true ? "Google Connected" : googleConnected === false ? "Not connected" : "Manage"}
                            </span>
                          </Link>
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
                        </div>
                      </>
                    )}

                    <textarea
                      ref={composerInputRef}
                      className="la-vs-dock-input"
                      rows={1}
                      placeholder={explicitTeamMode ? "Describe the task for your AI Agent Team..." : "Type your request..."}
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          void sendTextTurn(composerText);
                        }
                      }}
                    />
                    <div className="la-vs-dock-bar">
                      <div className="la-vs-dock-left">
                        <button
                          type="button"
                          className="la-vs-round-btn"
                          title="Attach files"
                          aria-label="Attach files"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          className={`la-vs-round-btn ${plusMenuOpen ? "is-active" : ""}`}
                          title="Add files, plugins, or AI Agent Team"
                          aria-label="Open capabilities and attachments menu"
                          aria-expanded={plusMenuOpen}
                          onClick={() => {
                            const next = !plusMenuOpen;
                            setPlusMenuOpen(next);
                            if (next && googleConnected === null) {
                              fetch("/api/integrations/google/status", { credentials: "same-origin" })
                                .then((r) => (r.ok ? r.json() : null))
                                .then((d) => setGoogleConnected(Boolean(d?.connected)))
                                .catch(() => setGoogleConnected(false));
                            }
                          }}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                            <path d="M12 5v14M5 12h14" />
                          </svg>
                        </button>
                      </div>
                      <div className="la-vs-dock-right">
                        <button
                          type="submit"
                          className="ws-chat-send-btn"
                          disabled={sending || !composerText.trim()}
                          aria-label="Send message"
                        >
                          {sending ? "..." : (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M12 19V5M5 12l7-7 7 7" />
                            </svg>
                          )}
                        </button>
                        <button
                          type="button"
                          className={`la-vs-round-btn la-vs-dock-mic-desktop ${
                            voiceActive
                              ? muted
                                ? "is-muted"
                                : "is-listening"
                              : ""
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
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <line x1="2" y1="2" x2="22" y2="22" />
                              <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />
                              <path d="M5 10v2a7 7 0 0 0 12 5" />
                              <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />
                              <line x1="12" y1="19" x2="12" y2="22" />
                            </svg>
                          ) : (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                              <line x1="12" y1="19" x2="12" y2="22" />
                            </svg>
                          )}
                        </button>
                        <button
                          type="button"
                          className="la-vs-round-btn"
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
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                            </svg>
                          ) : (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                              <line x1="23" y1="9" x2="17" y2="15" />
                              <line x1="17" y1="9" x2="23" y2="15" />
                            </svg>
                          )}
                        </button>
                        {(voiceActive || voiceState === "speaking") && (
                          <button
                            type="button"
                            className="la-vs-round-btn is-close-pill la-vs-dock-end-desktop"
                            onClick={() => void handleEndOrInterrupt()}
                            aria-label={voiceState === "speaking" ? "Interrupt speech" : "End voice session"}
                            title={voiceState === "speaking" ? "Interrupt" : "End voice"}
                          >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                              <path d="M18 6 6 18M6 6l12 12" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {(voiceActive || voiceState === "speaking") && (
                    <button
                      type="button"
                      className="la-vs-round-btn is-close-pill la-vs-dock-end-mobile"
                      onClick={() => void handleEndOrInterrupt()}
                      aria-label={voiceState === "speaking" ? "Interrupt speech" : "End voice session"}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
              </form>
              {messages.length === 0 && !sending && !voiceActive ? (
                <div className="jarvis-hero-starters-wrap">
                  <div className="la-chat-starters" role="group" aria-label="Quick actions">
                    {JARVIS_STARTERS.map((item) => {
                      const isTeamActive = item.action === "team" && explicitTeamMode;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`la-chat-starter-pill ${isTeamActive ? "is-active" : ""}`}
                          onClick={() => {
                            if (item.action === "upload") {
                              fileInputRef.current?.click();
                              return;
                            }
                            if (item.action === "team") {
                              setExplicitTeamMode((prev) => !prev);
                              composerInputRef.current?.focus();
                              return;
                            }
                            if (item.action === "voice") {
                              void handleMicButton();
                              return;
                            }
                            if (item.prompt) {
                              void sendTextTurn(item.prompt);
                            }
                          }}
                        >
                          <JarvisStarterIcon icon={item.icon} />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  {modeSwitcher}
                </div>
              ) : null}
            </main>
          )}
        </section>
      </div>

      {/* ── Slide-over Activity Log Drawer ── */}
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
    </div>
  );
}
