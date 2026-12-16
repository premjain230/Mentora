"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthContext";
import VoiceSessionCoordinator from "@/vanilla/voice/voice-session";

type VoiceState = "idle" | "connecting" | "listening" | "speaking" | "muted" | "error";

export function AiVoiceOverlay({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [voiceState, setVoiceState] = useState<VoiceState>("connecting");
  const [statusMessage, setStatusMessage] = useState("Connecting to AI voice...");
  const [muted, setMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const coordRef = useRef<VoiceSessionCoordinator | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setVoiceState("connecting");
    setStatusMessage("Connecting to Learning Allied AI Voice...");
    setMuted(false);
    setElapsedSec(0);

    const coord = new VoiceSessionCoordinator({
      getAuthHeaders: async () => {
        if (!user) return {};
        const token = await user.getIdToken();
        return { Authorization: `Bearer ${token}` };
      },
      onStateChange: (state: VoiceState, details: { message?: string }) => {
        if (cancelled) return;
        setVoiceState(state);
        if (state === "listening") {
          setStatusMessage("Listening... Speak naturally");
        } else if (state === "speaking") {
          setStatusMessage("AI is speaking...");
        } else if (state === "muted") {
          setStatusMessage("Microphone muted");
        } else if (state === "connecting") {
          setStatusMessage(details?.message || "Connecting...");
        } else if (state === "error") {
          setStatusMessage(details?.message || "Voice connection failed.");
        } else if (state === "idle") {
          setStatusMessage("Voice session ended");
        }
      },
    });

    coordRef.current = coord;
    void coord.start();

    return () => {
      cancelled = true;
      coordRef.current = null;
      void coord.stop().catch(() => {});
    };
  }, [open, user]);

  useEffect(() => {
    if (!open || (voiceState !== "listening" && voiceState !== "speaking" && voiceState !== "muted")) {
      return;
    }
    const timer = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [open, voiceState]);

  if (!open) return null;

  const handleToggleMute = () => {
    const coord = coordRef.current;
    if (!coord) return;
    if (typeof coord.toggleMute === "function") {
      coord.toggleMute();
    }
    setMuted((prev) => !prev);
  };

  const handleRetry = () => {
    const coord = coordRef.current;
    if (!coord) return;
    setVoiceState("connecting");
    setStatusMessage("Reconnecting...");
    void coord.stop().then(() => coord.start());
  };

  const handleEnd = () => {
    void coordRef.current?.stop();
    onClose();
  };

  const mins = Math.floor(elapsedSec / 60);
  const secs = String(elapsedSec % 60).padStart(2, "0");

  return (
    <div className="la-voice-overlay" role="dialog" aria-modal="true" aria-label="AI Voice Chat">
      <div className="la-voice-card">
        <div className="la-voice-head">
          <span className="la-voice-pill">Live AI Voice</span>
          {(voiceState === "listening" || voiceState === "speaking" || voiceState === "muted") ? (
            <span className="la-voice-timer">{mins}:{secs}</span>
          ) : null}
        </div>

        <div className={`la-voice-orb is-${voiceState}`}>
          <div className="la-voice-orb-core">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
          </div>
        </div>

        <div className="la-voice-status">{statusMessage}</div>
        <p className="la-voice-hint">
          Talk naturally with Learning Allied AI. Interrupt anytime just by speaking.
        </p>

        <div className="la-voice-controls">
          {voiceState === "error" ? (
            <button type="button" className="ig-btn-primary" onClick={handleRetry}>
              Retry Connection
            </button>
          ) : (
            <button
              type="button"
              className={`la-voice-ctrl-btn ${muted ? "is-muted" : ""}`}
              onClick={handleToggleMute}
              aria-label={muted ? "Unmute microphone" : "Mute microphone"}
              title={muted ? "Unmute" : "Mute"}
            >
              {muted ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="2" y1="2" x2="22" y2="22" />
                  <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />
                  <path d="M5 10v2a7 7 0 0 0 12 5" />
                  <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />
                  <path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
                  <line x1="12" y1="19" x2="12" y2="22" />
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="22" />
                </svg>
              )}
              <span>{muted ? "Unmute" : "Mute"}</span>
            </button>
          )}

          <button
            type="button"
            className="la-voice-end-btn"
            onClick={handleEnd}
            aria-label="End voice chat"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91" />
              <line x1="22" y1="2" x2="2" y2="22" />
            </svg>
            <span>End</span>
          </button>
        </div>
      </div>
    </div>
  );
}
