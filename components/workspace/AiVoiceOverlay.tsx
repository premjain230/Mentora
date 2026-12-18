"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import VoiceSessionCoordinator from "@/vanilla/voice/voice-session";
import { createUnlockedAudioContext, speakText, stopSpeaking } from "@/lib/voice/speech";
import { VoiceSessionOrb } from "@/components/voice/VoiceSessionOrb";
import { VOICE_CATALOG, VoicePickerView, type GeminiVoiceName } from "@/components/voice/VoicePickerView";

type VoiceState = "idle" | "connecting" | "listening" | "speaking" | "muted" | "error";

interface VoiceTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
}

const STATE_TEXT: Record<VoiceState, string> = {
  idle: "Ready",
  connecting: "Connecting...",
  listening: "Listening",
  speaking: "Speaking",
  muted: "Muted",
  error: "Voice unavailable",
};

export function AiVoiceOverlay({
  open,
  onClose,
  audioContext,
  chatTitle,
  onFallbackPrompt,
}: {
  open: boolean;
  onClose: () => void;
  audioContext?: AudioContext | null;
  chatTitle?: string;
  onFallbackPrompt?: (spokenText: string) => Promise<string>;
}) {
  const { user } = useAuth();
  const [voiceState, setVoiceState] = useState<VoiceState>("connecting");
  const [statusMessage, setStatusMessage] = useState("Connecting...");
  const [muted, setMuted] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [audioLevel, setAudioLevel] = useState(0);

  const [selectedVoice, setSelectedVoice] = useState<GeminiVoiceName>("Sulafat");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mobileTranscriptOpen, setMobileTranscriptOpen] = useState(false);
  const [sessionSeed, setSessionSeed] = useState(0);

  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [liveCaption, setLiveCaption] = useState("");
  const [draftText, setDraftText] = useState("");
  const [sendingText, setSendingText] = useState(false);

  const coordRef = useRef<VoiceSessionCoordinator | null>(null);
  const speechRecRef = useRef<any>(null);
  const fallbackActiveRef = useRef(false);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const assistantBufRef = useRef("");
  const userBufRef = useRef("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("la-chat-voice-name") as GeminiVoiceName | null;
      if (saved && VOICE_CATALOG.some((v) => v.id === saved)) {
        setSelectedVoice(saved);
      }
    } catch {}
  }, []);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, liveCaption]);

  useEffect(() => {
    if (!open || pickerOpen) return;
    let cancelled = false;
    fallbackActiveRef.current = false;
    assistantBufRef.current = "";
    userBufRef.current = "";
    setVoiceState("connecting");
    setStatusMessage("Connecting...");
    setMuted(false);
    setLiveCaption("");

    const startSpeechFallback = () => {
      if (cancelled || fallbackActiveRef.current) return false;
      const SpeechRec =
        typeof window !== "undefined" &&
        ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
      if (!SpeechRec || !onFallbackPrompt) {
        return false;
      }
      fallbackActiveRef.current = true;
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      speechRecRef.current = rec;

      rec.onstart = () => {
        if (cancelled) return;
        setVoiceState("listening");
        setStatusMessage("Listening");
      };

      rec.onresult = async (ev: any) => {
        if (cancelled) return;
        let finalText = "";
        let interim = "";
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) finalText += r[0].transcript;
          else interim += r[0].transcript;
        }
        if (interim.trim()) setLiveCaption(interim.trim());
        if (finalText.trim()) {
          const query = finalText.trim();
          setLiveCaption("");
          stopSpeaking();
          setTurns((prev) => [...prev, { id: `vu_${Date.now()}`, role: "user", text: query }]);
          setVoiceState("connecting");
          setStatusMessage("Thinking...");
          try {
            const reply = await onFallbackPrompt(query);
            if (cancelled) return;
            if (reply) {
              setTurns((prev) => [...prev, { id: `va_${Date.now()}`, role: "assistant", text: reply }]);
              if (soundEnabled) {
                speakText(reply, {
                  onStart: () => {
                    if (!cancelled) {
                      setVoiceState("speaking");
                      setStatusMessage("Speaking");
                    }
                  },
                  onEnd: () => {
                    if (!cancelled) {
                      setVoiceState("listening");
                      setStatusMessage("Listening");
                    }
                  },
                });
              } else {
                setVoiceState("listening");
                setStatusMessage("Listening");
              }
            }
          } catch {
            if (!cancelled) {
              setVoiceState("listening");
              setStatusMessage("Listening");
            }
          }
        }
      };

      rec.onerror = (e: any) => {
        if (cancelled) return;
        if (e?.error === "not-allowed") {
          setVoiceState("error");
          setStatusMessage("Mic permission denied");
        }
      };

      rec.onend = () => {
        if (!cancelled && fallbackActiveRef.current) {
          try {
            rec.start();
          } catch {}
        }
      };

      try {
        rec.start();
        return true;
      } catch {
        return false;
      }
    };

    const coord = new VoiceSessionCoordinator({
      audioContext: audioContext || createUnlockedAudioContext(),
      voiceName: selectedVoice,
      getAuthHeaders: async () => {
        if (!user) return {};
        const token = await user.getIdToken();
        return { Authorization: `Bearer ${token}` };
      },
      onAudioLevel: (lvl: number) => {
        if (!cancelled) setAudioLevel(lvl);
      },
      onTranscript: ({ role, text, isFinal }: { role: "user" | "assistant"; text: string; isFinal: boolean }) => {
        if (cancelled) return;
        if (role === "user") {
          if (isFinal) {
            const finalUser = text.trim();
            userBufRef.current = "";
            setLiveCaption("");
            if (finalUser) {
              setTurns((prev) => [...prev, { id: `lu_${Date.now()}`, role: "user", text: finalUser }]);
            }
          } else {
            userBufRef.current = text;
            setLiveCaption(text);
          }
        } else {
          assistantBufRef.current += text;
          setLiveCaption(assistantBufRef.current.trim());
          if (isFinal) {
            const finalAi = assistantBufRef.current.trim();
            assistantBufRef.current = "";
            setLiveCaption("");
            if (finalAi) {
              setTurns((prev) => [...prev, { id: `la_${Date.now()}`, role: "assistant", text: finalAi }]);
            }
          }
        }
      },
      onStateChange: (state: VoiceState, details: { message?: string }) => {
        if (cancelled || fallbackActiveRef.current) return;
        if (state === "error") {
          const startedFallback = startSpeechFallback();
          if (startedFallback) return;
        }
        setVoiceState(state);
        setStatusMessage(
          state === "error"
            ? details?.message || "Voice unavailable — you can still type below"
            : STATE_TEXT[state]
        );
      },
    });

    coordRef.current = coord;
    void coord.start();

    return () => {
      cancelled = true;
      fallbackActiveRef.current = false;
      stopSpeaking();
      if (speechRecRef.current) {
        try {
          speechRecRef.current.onend = null;
          speechRecRef.current.stop();
        } catch {}
        speechRecRef.current = null;
      }
      coordRef.current = null;
      void coord.stop().catch(() => {});
    };
  }, [open, pickerOpen, sessionSeed, selectedVoice, user, audioContext, onFallbackPrompt, soundEnabled]);

  if (!open) return null;

  const currentVoiceMeta = VOICE_CATALOG.find((v) => v.id === selectedVoice) || VOICE_CATALOG[0];

  const handleToggleMute = () => {
    const coord = coordRef.current;
    if (coord && typeof coord.toggleMute === "function") {
      coord.toggleMute();
    }
    setMuted((prev) => !prev);
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draftText.trim();
    if (!text || sendingText) return;
    setDraftText("");
    stopSpeaking();
    coordRef.current?.interrupt?.();

    setTurns((prev) => [...prev, { id: `tu_${Date.now()}`, role: "user", text }]);

    // If Gemini Live socket is connected, inject text directly into live session
    if (coordRef.current && coordRef.current.sendText(text)) {
      return;
    }

    if (onFallbackPrompt) {
      setSendingText(true);
      setVoiceState("connecting");
      setStatusMessage("Thinking...");
      try {
        const reply = await onFallbackPrompt(text);
        if (reply) {
          setTurns((prev) => [...prev, { id: `ta_${Date.now()}`, role: "assistant", text: reply }]);
          if (soundEnabled) {
            speakText(reply, {
              onStart: () => {
                setVoiceState("speaking");
                setStatusMessage("Speaking");
              },
              onEnd: () => {
                setVoiceState(muted ? "muted" : "listening");
                setStatusMessage(muted ? "Muted" : "Listening");
              },
            });
          } else {
            setVoiceState(muted ? "muted" : "idle");
            setStatusMessage(muted ? "Muted" : "Ready");
          }
        }
      } finally {
        setSendingText(false);
      }
    }
  };

  const handleEnd = () => {
    stopSpeaking();
    void coordRef.current?.stop();
    onClose();
  };

  return (
    <div className="la-vs-overlay" role="dialog" aria-modal="true" aria-label="Voice chat">
      {/* Subtle Top Bar */}
      <header className="la-vs-topbar">
        <div className="la-vs-topbar-left">
          <span className="la-vs-topbar-title">Voice chat</span>
          {chatTitle && <span className="la-vs-topbar-context">· {chatTitle}</span>}
        </div>
        <div className="la-vs-topbar-actions">
          {turns.length > 0 && (
            <button
              type="button"
              className={`la-vs-icon-btn la-vs-mobile-only ${mobileTranscriptOpen ? "is-active" : ""}`}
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
            className={`la-vs-icon-btn ${pickerOpen ? "is-active" : ""}`}
            onClick={() => setPickerOpen((v) => !v)}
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
            <span className="la-vs-btn-label">{selectedVoice}</span>
          </button>
          <button
            type="button"
            className="la-vs-icon-btn"
            onClick={handleEnd}
            aria-label="Close voice chat"
            title="Close voice chat"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      </header>

      {pickerOpen ? (
        <VoicePickerView
          initialVoice={selectedVoice}
          primaryLabel="Get Started"
          onConfirm={(voice) => {
            setSelectedVoice(voice);
            try {
              localStorage.setItem("la-chat-voice-name", voice);
            } catch {}
            setPickerOpen(false);
            setSessionSeed((s) => s + 1);
          }}
          onCancel={() => setPickerOpen(false)}
        />
      ) : (
        <main className={`la-vs-main ${!mobileTranscriptOpen ? "is-mobile-voice-hero" : ""}`}>
          {/* Upper Scrollable Conversation Feed */}
          <div className="la-vs-feed">
            {turns.length === 0 ? (
              <div className="la-vs-empty-intro">
                <h2 className="la-vs-empty-title">Speak or type naturally</h2>
                <p className="la-vs-empty-sub">
                  Interrupt anytime by speaking or typing below. Voice and text stay in the same session.
                </p>
              </div>
            ) : (
              turns.map((t) =>
                t.role === "user" ? (
                  <div key={t.id} className="la-vs-turn-user">
                    {t.text}
                  </div>
                ) : (
                  <div key={t.id} className="la-vs-turn-ai">
                    <div className="la-vs-turn-ai-text">{t.text}</div>
                  </div>
                )
              )
            )}
            <div ref={feedEndRef} />
          </div>

          {/* Centered Luminous Voice Orb */}
          <div className="la-vs-orb-stage">
            <VoiceSessionOrb
              state={voiceState}
              audioLevel={audioLevel}
              size={140}
              accentHue={currentVoiceMeta.hue}
            />
            <div className="la-vs-state-label">{statusMessage}</div>
            {liveCaption && <div className="la-vs-live-caption">{liveCaption}</div>}
            {turns.length > 0 && !mobileTranscriptOpen && (
              <button
                type="button"
                className="la-vs-chip la-vs-mobile-transcript-pill"
                onClick={() => setMobileTranscriptOpen(true)}
              >
                {turns.length} {turns.length === 1 ? "message" : "messages"} · View transcript
              </button>
            )}
          </div>

          {/* Floating Rounded Composer Dock */}
          <form className="la-vs-dock" onSubmit={handleSendText}>
            <div className="la-vs-dock-row-mobile">
              <button
                type="button"
                className={`la-vs-round-btn la-vs-dock-mic-mobile ${muted ? "is-muted" : voiceState === "listening" ? "is-listening" : ""}`}
                onClick={handleToggleMute}
                aria-label={muted ? "Unmute microphone" : "Mute microphone"}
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

              <div className="la-vs-dock-pill">
                <textarea
                  className="la-vs-dock-input"
                  rows={1}
                  placeholder="Add to the conversation"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendText(e);
                    }
                  }}
                />
                <div className="la-vs-dock-bar">
                  <div className="la-vs-dock-left">
                    <button
                      type="button"
                      className="la-vs-round-btn"
                      title="New voice turn / restart connection"
                      aria-label="Restart voice connection"
                      onClick={() => setSessionSeed((s) => s + 1)}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                    </button>
                  </div>
                  <div className="la-vs-dock-right">
                    {draftText.trim() && (
                      <button
                        type="submit"
                        className="la-vs-round-btn is-primary-pill"
                        disabled={sendingText}
                        aria-label="Send message"
                      >
                        {sendingText ? "..." : (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M12 19V5M5 12l7-7 7 7" />
                          </svg>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      className={`la-vs-round-btn la-vs-dock-mic-desktop ${muted ? "is-muted" : voiceState === "listening" ? "is-listening" : ""}`}
                      onClick={handleToggleMute}
                      aria-label={muted ? "Unmute microphone" : "Mute microphone"}
                      title={muted ? "Unmute microphone" : "Mute microphone"}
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
                        const next = !soundEnabled;
                        if (!next) {
                          stopSpeaking();
                          coordRef.current?.interrupt?.();
                        }
                        setSoundEnabled(next);
                      }}
                      aria-label={soundEnabled ? "Mute AI voice output" : "Unmute AI voice output"}
                      title={soundEnabled ? "Sound on" : "Sound off"}
                    >
                      {soundEnabled ? (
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
                    <button
                      type="button"
                      className="la-vs-round-btn is-close-pill la-vs-dock-end-desktop"
                      onClick={handleEnd}
                      aria-label="End voice chat"
                      title="End voice chat"
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="la-vs-round-btn is-close-pill la-vs-dock-end-mobile"
                onClick={handleEnd}
                aria-label="End voice chat"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          </form>
        </main>
      )}
    </div>
  );
}
