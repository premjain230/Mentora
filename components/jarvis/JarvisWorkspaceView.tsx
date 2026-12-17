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
import { JarvisVoiceOrb } from "./JarvisVoiceOrb";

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

const QUICK_PROMPTS = [
  "What should I work on today?",
  "Show my upcoming plans",
  "What skill lesson is next?",
  "Search my Shared Spaces",
];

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

export function JarvisWorkspaceView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, userData, loading: authLoading } = useAuth();

  const [sessions, setSessions] = useState<JarvisSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");
  const [messages, setMessages] = useState<JarvisMessage[]>([]);
  const [activities, setActivities] = useState<JarvisActivityItem[]>([]);
  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState<"all" | "saved">("all");

  const [voiceState, setVoiceState] = useState<JarvisVoiceState>("idle");
  const [statusMessage, setStatusMessage] = useState("Ready for voice or text");
  const [audioLevel, setAudioLevel] = useState(0);
  const [voiceActive, setVoiceActive] = useState(false);
  const [muted, setMuted] = useState(false);

  const [subtitle, setSubtitle] = useState<{ role: "user" | "assistant"; text: string; isFinal: boolean } | null>(null);
  const [composerText, setComposerText] = useState("");
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string>("");

  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [rightTab, setRightTab] = useState<"transcript" | "activity">("transcript");
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);

  // Settings modal state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [prefs, setPrefs] = useState<JarvisPreferences>({
    preferredVoice: "Puck",
    speechEnabled: true,
    subtitlesEnabled: true,
    preferredInteractionMode: "hybrid",
    personalizationEnabled: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

  const voiceEngineRef = useRef<JarvisVoiceEngine | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const activeSessionRef = useRef<string>("");

  useEffect(() => {
    activeSessionRef.current = activeSessionId;
  }, [activeSessionId]);

  const scrollTranscriptToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      transcriptEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    });
  }, []);

  useEffect(() => {
    scrollTranscriptToBottom();
  }, [messages, scrollTranscriptToBottom]);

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
      setMessages(res.messages || []);
      setActivities(res.activities || []);
      voiceEngineRef.current?.setSessionId(res.session.id);
      setErrorBanner("");
    } catch (err: any) {
      setErrorBanner(err?.message || "Could not load conversation.");
    }
  }, []);

  const createNewSession = useCallback(async () => {
    if (!user) return "";
    const res = await jarvisFetch<{ session: JarvisSession }>("/api/jarvis/session", {
      method: "POST",
      body: { action: "create", interactionMode: "hybrid" },
    });
    const newId = res.session.id;
    setActiveSessionId(newId);
    setMessages([]);
    setActivities([]);
    setSubtitle(null);
    voiceEngineRef.current?.setSessionId(newId);
    router.replace(`/jarvis?sessionId=${encodeURIComponent(newId)}`);
    await loadSessions();
    return newId;
  }, [user, loadSessions, router]);

  // Initial load: restore session from ?sessionId=... or latest session
  useEffect(() => {
    if (authLoading || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await loadSessions();
        if (cancelled) return;
        const urlSid = searchParams?.get("sessionId");
        if (urlSid) {
          await openSession(urlSid);
          await loadActivityAndPrefs(urlSid);
        } else if (list.length > 0) {
          await openSession(list[0].id);
          await loadActivityAndPrefs(list[0].id);
        } else {
          const sid = await createNewSession();
          await loadActivityAndPrefs(sid);
        }
      } catch (err: any) {
        if (!cancelled) setErrorBanner(err?.message || "Failed to initialize JARVIS.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user]); // eslint-disable-line react-hooks/exhaustive-deps

  // Refresh sessions list when search/filter changes
  useEffect(() => {
    if (!user) return;
    const t = setTimeout(() => {
      void loadSessions().catch(() => {});
    }, 180);
    return () => clearTimeout(t);
  }, [user, historyFilter, historySearch, loadSessions]);

  // Cleanup voice engine on unmount
  useEffect(() => {
    return () => {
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
      if (voiceState === "speaking" || voiceEngineRef.current?.getState() === "speaking") {
        voiceEngineRef.current?.interruptSpeech();
      }

      setErrorBanner("");
      setSending(true);
      setComposerText("");

      const sid = await ensureSessionId();
      const tempUserId = `tmp_u_${Date.now()}`;
      const tempAiId = `tmp_a_${Date.now()}`;

      setMessages((prev) => [
        ...prev,
        {
          id: tempUserId,
          role: "user",
          text,
          inputMode: "text",
          transcriptStatus: "final",
        },
        {
          id: tempAiId,
          role: "assistant",
          text: "",
          inputMode: "text",
          transcriptStatus: "streaming",
        },
      ]);

      setSubtitle({ role: "user", text, isFinal: true });
      if (!voiceActive) {
        setVoiceState("processing");
        setStatusMessage("Thinking...");
      }

      try {
        const meta = await streamJarvisTurn(
          {
            sessionId: sid,
            message: text,
            inputMode: "text",
            idempotencyKey: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          },
          {
            onStatus: (stage) => {
              if (stage === "resolving_context") setStatusMessage("Checking Learning Allied...");
              else if (stage === "running_tool") setStatusMessage("Executing authorized action...");
              else setStatusMessage("Thinking...");
            },
            onDelta: (chunk) => {
              setMessages((prev) =>
                prev.map((m) => (m.id === tempAiId ? { ...m, text: m.text + chunk } : m))
              );
              setSubtitle({ role: "assistant", text: chunk, isFinal: false });
            },
            onError: (errMsg) => {
              setErrorBanner(errMsg);
            },
          }
        );

        if (meta?.userMessage && meta?.assistantMessage) {
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id === tempUserId) return meta.userMessage;
              if (m.id === tempAiId) return meta.assistantMessage;
              return m;
            })
          );
          setSubtitle({
            role: "assistant",
            text: meta.assistantMessage.text,
            isFinal: true,
          });

          // Synchronize typed turn into live voice session context if voice is connected
          voiceEngineRef.current?.syncTypedContextToLive(text, meta.assistantMessage.text);

          // Speak in Web Speech fallback if active
          if (voiceActive && voiceEngineRef.current?.getTransport() === "web_speech" && prefs.speechEnabled) {
            voiceEngineRef.current.speakTextWithFallback(meta.assistantMessage.text);
          }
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
          setStatusMessage("Ready for voice or text");
        }
      }
    },
    [sending, voiceState, ensureSessionId, voiceActive, prefs.speechEnabled, loadSessions, loadActivityAndPrefs]
  );

  const handleToggleVoice = async () => {
    if (voiceActive) {
      await voiceEngineRef.current?.stop();
      setVoiceActive(false);
      setMuted(false);
      setVoiceState("idle");
      setStatusMessage("Ready for voice or text");
      return;
    }

    const sid = await ensureSessionId();
    setErrorBanner("");
    setVoiceActive(true);

    const engine = new JarvisVoiceEngine({
      sessionId: sid,
      onSessionIdResolved: (resolvedSid) => {
        setActiveSessionId(resolvedSid);
      },
      onStateChange: (nextState, details) => {
        setVoiceState(nextState);
        if (details?.message) setStatusMessage(details.message);
        else setStatusMessage(STATE_LABELS[nextState]);
        if (nextState === "error") {
          setVoiceActive(false);
          if (details?.message) setErrorBanner(details.message);
        }
      },
      onSubtitle: (sub) => {
        setSubtitle(sub);
      },
      onTurnFinalized: ({ role, text }) => {
        if (voiceEngineRef.current?.getTransport() === "web_speech" && role === "user") {
          void sendTextTurn(text);
          return;
        }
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
        if (execRes?.result?.href) {
          setMessages((prev) => [
            ...prev,
            {
              id: `tool_${Date.now()}`,
              role: "assistant",
              text:
                execRes.status === "denied"
                  ? execRes.error || "Access denied."
                  : `Completed: ${execRes.toolName.replace(/_/g, " ")}`,
              inputMode: "voice",
              transcriptStatus: "final",
              actionCards: [
                {
                  id: `vc_${Date.now()}`,
                  toolName: execRes.toolName,
                  module: execRes.module,
                  status: execRes.status,
                  title: execRes.toolName.replace(/_/g, " "),
                  summary: execRes.status,
                  href: execRes.result?.href,
                },
              ],
            },
          ]);
        }
      },
      onAudioLevel: (lvl) => setAudioLevel(lvl),
    });

    voiceEngineRef.current = engine;
    await engine.start();
  };

  const handleToggleMute = () => {
    if (!voiceEngineRef.current) return;
    const nextMuted = voiceEngineRef.current.toggleMute();
    setMuted(nextMuted);
  };

  const handleInterrupt = () => {
    voiceEngineRef.current?.interruptSpeech();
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
          ? `Message sent to ${res.result?.recipientName || candidate.displayName || "your friend"}.`
          : `Confirmed and updated ${res.result?.plan?.title || "your selection"}.`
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
                    title: ok ? "Action Verified" : "Action Status",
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

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const res = await jarvisFetch<{ jarvisPreferences: JarvisPreferences }>("/api/jarvis/session", {
        method: "POST",
        body: { action: "update_preferences", preferences: prefs },
      });
      if (res.jarvisPreferences) setPrefs(res.jarvisPreferences);
      setSettingsOpen(false);
    } catch (err: any) {
      setErrorBanner(err?.message || "Could not save JARVIS preferences.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const firstName = useMemo(() => {
    const raw = userData?.displayName || user?.displayName || "";
    return raw ? raw.split(" ")[0] : "";
  }, [userData, user]);

  return (
    <div className="jarvis-shell">
      <div className={`jarvis-layout ${rightCollapsed ? "is-right-collapsed" : ""}`}>
        {/* ── LEFT SIDEBAR ── */}
        <aside className={`jarvis-left ${mobileLeftOpen ? "is-mobile-open" : ""}`} aria-label="JARVIS conversations">
          <div className="jarvis-left-head">
            <div className="jarvis-brand">
              <JarvisLogoMark />
              <div>
                <h1 className="jarvis-brand-title">JARVIS</h1>
                <div className="jarvis-brand-sub">Learning Allied Intelligence</div>
              </div>
            </div>
            <button
              type="button"
              className="jarvis-ctrl-btn jarvis-mobile-only"
              onClick={() => setMobileLeftOpen(false)}
              aria-label="Close history"
            >
              Close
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
                    router.replace(`/jarvis?sessionId=${encodeURIComponent(s.id)}`);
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
            <button type="button" className="jarvis-ctrl-btn" style={{ width: "100%", justifyContent: "center" }} onClick={() => setSettingsOpen(true)}>
              Voice &amp; Subtitle Settings
            </button>
          </div>
        </aside>

        {/* ── CENTER STAGE ── */}
        <section className="jarvis-center" aria-label="JARVIS Voice and Live Subtitles">
          <header className="jarvis-center-head">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                className="jarvis-ctrl-btn jarvis-mobile-only"
                onClick={() => setMobileLeftOpen(true)}
              >
                History
              </button>
              <div className={`jarvis-status-chip is-${voiceState}`}>
                <span className="jarvis-status-dot" />
                <span>{statusMessage || STATE_LABELS[voiceState]}</span>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                className="jarvis-ctrl-btn jarvis-mobile-only"
                onClick={() => setMobileRightOpen(true)}
              >
                Transcript ({messages.length})
              </button>
              <button
                type="button"
                className="jarvis-ctrl-btn"
                style={{ display: "inline-flex" }}
                onClick={() => setRightCollapsed((p) => !p)}
                title={rightCollapsed ? "Show transcript panel" : "Collapse transcript panel"}
              >
                {rightCollapsed ? "Show Transcript" : "Hide Transcript"}
              </button>
            </div>
          </header>

          <div className="jarvis-stage">
            {errorBanner && (
              <div
                role="alert"
                style={{
                  width: "100%",
                  maxWidth: 620,
                  padding: "10px 14px",
                  borderRadius: 10,
                  border: "1px solid rgba(239,68,68,0.45)",
                  background: "rgba(239,68,68,0.1)",
                  fontSize: 13,
                }}
              >
                {errorBanner}
              </div>
            )}

            <div className="jarvis-greeting-block">
              <h2 className="jarvis-greeting-title">
                {firstName ? `Hello, ${firstName}` : "Learning Allied JARVIS"}
              </h2>
              <p className="jarvis-greeting-sub">
                Speak or type in the same session across your plans, skills, dashboard, friends, messages, and shared spaces.
              </p>
            </div>

            <JarvisVoiceOrb state={voiceState} audioLevel={audioLevel} />

            {/* Live Subtitles (Mandatory) */}
            {prefs.subtitlesEnabled && (
              <div className="jarvis-subtitles" aria-live="polite" aria-label="Live subtitles">
                <div className="jarvis-subtitle-label">
                  {subtitle
                    ? subtitle.role === "user"
                      ? "You (Live)"
                      : "JARVIS (Live Subtitles)"
                    : "Live Subtitles"}
                </div>
                {subtitle ? (
                  <p className="jarvis-subtitle-text">{subtitle.text}</p>
                ) : (
                  <p className="jarvis-subtitle-placeholder">
                    Synchronized subtitles appear here while you speak or JARVIS responds.
                  </p>
                )}
              </div>
            )}

            {/* Voice Controls */}
            <div className="jarvis-controls">
              <button
                type="button"
                className={`jarvis-mic-btn ${voiceActive ? "is-active" : ""}`}
                onClick={handleToggleVoice}
              >
                {voiceActive ? "End Voice" : "Start Voice"}
              </button>

              {voiceActive && (
                <button type="button" className="jarvis-ctrl-btn" onClick={handleToggleMute}>
                  {muted ? "Unmute Mic" : "Pause / Mute"}
                </button>
              )}

              {voiceState === "speaking" && (
                <button type="button" className="jarvis-ctrl-btn is-danger" onClick={handleInterrupt}>
                  Interrupt
                </button>
              )}
            </div>

            {/* Quick grounded starter suggestions */}
            {messages.length === 0 && (
              <div className="jarvis-suggestions-row">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="jarvis-suggestion-chip"
                    onClick={() => void sendTextTurn(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* Always-accessible inline text composer for mobile & collapsed right-panel mode */}
            <form
              className={`jarvis-center-composer-wrap ${rightCollapsed ? "" : "jarvis-mobile-only"}`}
              style={{ width: "100%", gap: 8 }}
              onSubmit={(e) => {
                e.preventDefault();
                void sendTextTurn(composerText);
              }}
            >
              <input
                type="text"
                className="jarvis-search-input"
                style={{ height: 42, fontSize: 13.5, flex: 1 }}
                placeholder="Type to JARVIS anytime (even while speaking)..."
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
              />
              <button type="submit" className="jarvis-send-btn" disabled={!composerText.trim() || sending}>
                {sending ? "..." : "Send"}
              </button>
            </form>
          </div>
        </section>

        {/* ── RIGHT PANEL (Transcript, Composer, Cards, Activity) ── */}
        <aside className={`jarvis-right ${mobileRightOpen ? "is-mobile-open" : ""}`} aria-label="Transcript and Actions">
          <div className="jarvis-right-head">
            <div className="jarvis-right-tabs">
              <button
                type="button"
                className={`jarvis-tab-btn ${rightTab === "transcript" ? "is-active" : ""}`}
                onClick={() => setRightTab("transcript")}
              >
                Transcript
              </button>
              <button
                type="button"
                className={`jarvis-tab-btn ${rightTab === "activity" ? "is-active" : ""}`}
                onClick={() => setRightTab("activity")}
              >
                Activity ({activities.length})
              </button>
            </div>
            <button
              type="button"
              className="jarvis-ctrl-btn jarvis-mobile-only"
              onClick={() => setMobileRightOpen(false)}
            >
              Done
            </button>
          </div>

          {rightTab === "transcript" ? (
            <div className="jarvis-transcript-scroll">
              {messages.length === 0 ? (
                <div style={{ padding: "24px 8px", fontSize: 13, color: "var(--jv-text-muted)", lineHeight: 1.55 }}>
                  Voice and text stay synchronized in this single session. Ask about your plans, skills, dashboard, friends, or shared spaces.
                </div>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className={`jarvis-msg is-${m.role}`}>
                    <div className="jarvis-msg-head">
                      <span className="jarvis-msg-role">{m.role === "user" ? "You" : "JARVIS"}</span>
                      <span className="jarvis-mode-tag">{m.inputMode}</span>
                    </div>
                    <div className="jarvis-msg-bubble">{m.text || (m.transcriptStatus === "streaming" ? "..." : "")}</div>

                    {/* Contextual Action Cards */}
                    {m.actionCards && m.actionCards.length > 0 && (
                      <div className="jarvis-cards-stack">
                        {m.actionCards.map((card) => (
                          <div key={card.id} className="jarvis-action-card">
                            <div style={{ minWidth: 0 }}>
                              <div className="jarvis-action-card-title">{card.title}</div>
                              {card.summary && <div className="jarvis-action-card-sub">{card.summary}</div>}
                            </div>
                            {card.href && (
                              <Link href={card.href} className="jarvis-action-link">
                                Open →
                              </Link>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Pending Clarification / Confirmation Card */}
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

                    {/* Source References */}
                    {m.sourceRefs && m.sourceRefs.length > 0 && (
                      <div className="jarvis-source-row">
                        {m.sourceRefs.map((ref) => (
                          <Link key={ref.href} href={ref.href} className="jarvis-source-pill">
                            {ref.label} ↗
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
              <div ref={transcriptEndRef} />
            </div>
          ) : (
            <div className="jarvis-transcript-scroll">
              {activities.length === 0 ? (
                <div style={{ padding: "24px 8px", fontSize: 13, color: "var(--jv-text-muted)" }}>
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
          )}

          {/* Right Panel Text Composer */}
          <form
            className="jarvis-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void sendTextTurn(composerText);
            }}
          >
            <textarea
              className="jarvis-composer-input"
              rows={1}
              placeholder="Message JARVIS (interrupts active speech)..."
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendTextTurn(composerText);
                }
              }}
            />
            <button type="submit" className="jarvis-send-btn" disabled={!composerText.trim() || sending}>
              {sending ? "..." : "Send"}
            </button>
          </form>
        </aside>
      </div>

      {/* ── Voice & Subtitle Settings Modal ── */}
      {settingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="JARVIS Preferences"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            background: "rgba(0,0,0,0.7)",
            display: "grid",
            placeItems: "center",
            padding: 16,
          }}
        >
          <form
            onSubmit={handleSavePrefs}
            style={{
              width: "100%",
              maxWidth: 420,
              background: "var(--bg-card)",
              border: "1px solid var(--border-strong)",
              borderRadius: 14,
              padding: 20,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 16 }}>JARVIS Settings</h3>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
              <span>Preferred Voice</span>
              <select
                className="ws-input"
                value={prefs.preferredVoice}
                onChange={(e) => setPrefs((p) => ({ ...p, preferredVoice: e.target.value as any }))}
              >
                <option value="Puck">Puck (Balanced)</option>
                <option value="Charon">Charon (Deep)</option>
                <option value="Kore">Kore (Warm)</option>
                <option value="Fenrir">Fenrir (Crisp)</option>
                <option value="Aoede">Aoede (Bright)</option>
              </select>
            </label>
            <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13 }}>
              <span>Live Subtitles</span>
              <input
                type="checkbox"
                checked={prefs.subtitlesEnabled}
                onChange={(e) => setPrefs((p) => ({ ...p, subtitlesEnabled: e.target.checked }))}
              />
            </label>
            <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13 }}>
              <span>Voice Speech Output</span>
              <input
                type="checkbox"
                checked={prefs.speechEnabled}
                onChange={(e) => setPrefs((p) => ({ ...p, speechEnabled: e.target.checked }))}
              />
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
              <button type="button" className="ws-btn ws-btn-sm" onClick={() => setSettingsOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="ws-btn ws-btn-primary ws-btn-sm" disabled={savingPrefs}>
                {savingPrefs ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
