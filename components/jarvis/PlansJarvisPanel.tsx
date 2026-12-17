"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  jarvisFetch,
  streamJarvisTurn,
  type JarvisMessage,
  type JarvisPendingCandidate,
  type JarvisVoiceState,
} from "@/lib/jarvis/client";
import { JarvisVoiceEngine } from "@/lib/jarvis/voice-engine";

export function PlansJarvisPanel({
  planId,
  planTitle,
  onPlansMutated,
}: {
  planId?: string;
  planTitle?: string;
  onPlansMutated: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(Boolean(planId));
  const [sessionId, setSessionId] = useState("");
  const [messages, setMessages] = useState<JarvisMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceState, setVoiceState] = useState<JarvisVoiceState>("idle");
  const [error, setError] = useState("");

  const voiceRef = useRef<JarvisVoiceEngine | null>(null);
  const sessionIdRef = useRef("");

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  useEffect(() => {
    return () => {
      voiceRef.current?.destroy();
      voiceRef.current = null;
    };
  }, []);

  const ensureSession = useCallback(async () => {
    if (sessionIdRef.current) return sessionIdRef.current;
    const res = await jarvisFetch<{ session: { id: string } }>("/api/jarvis/session", {
      method: "POST",
      body: {
        action: "create",
        interactionMode: "hybrid",
        title: planTitle ? `Plan: ${planTitle}` : "Plans Assistant",
      },
    });
    setSessionId(res.session.id);
    sessionIdRef.current = res.session.id;
    return res.session.id;
  }, [planTitle]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || sending) return;
      if (voiceState === "speaking") {
        voiceRef.current?.interruptSpeech();
      }
      setError("");
      setSending(true);
      setInput("");

      try {
        const sid = await ensureSession();
        const tmpUser = `pu_${Date.now()}`;
        const tmpAi = `pa_${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          { id: tmpUser, role: "user", text, inputMode: "text", transcriptStatus: "final" },
          { id: tmpAi, role: "assistant", text: "", inputMode: "text", transcriptStatus: "streaming" },
        ]);

        const meta = await streamJarvisTurn(
          {
            sessionId: sid,
            message: text,
            inputMode: "text",
            pageContext: { module: "plans", planId },
          },
          {
            onDelta: (chunk) => {
              setMessages((prev) =>
                prev.map((m) => (m.id === tmpAi ? { ...m, text: m.text + chunk } : m))
              );
            },
            onError: (errMsg) => setError(errMsg),
          }
        );

        if (meta?.userMessage && meta?.assistantMessage) {
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id === tmpUser) return meta.userMessage;
              if (m.id === tmpAi) return meta.assistantMessage;
              return m;
            })
          );
          voiceRef.current?.syncTypedContextToLive(text, meta.assistantMessage.text);
        }

        if (Array.isArray(meta?.refreshModules) && meta.refreshModules.includes("plans")) {
          await onPlansMutated();
        }
      } catch (err: any) {
        setError(err?.message || "JARVIS request failed.");
      } finally {
        setSending(false);
      }
    },
    [sending, voiceState, ensureSession, planId, onPlansMutated]
  );

  const handleToggleVoice = async () => {
    if (voiceActive) {
      await voiceRef.current?.stop();
      setVoiceActive(false);
      setVoiceState("idle");
      return;
    }
    setError("");
    const sid = await ensureSession();
    setVoiceActive(true);
    const engine = new JarvisVoiceEngine({
      sessionId: sid,
      pageContext: { module: "plans", planId },
      onStateChange: (st, details) => {
        setVoiceState(st);
        if (st === "error") {
          setVoiceActive(false);
          if (details?.message) setError(details.message);
        }
      },
      onTurnFinalized: ({ role, text }) => {
        if (voiceRef.current?.getTransport() === "web_speech" && role === "user") {
          void sendMessage(text);
          return;
        }
        setMessages((prev) => [
          ...prev,
          { id: `pv_${Date.now()}_${Math.random()}`, role, text, inputMode: "voice", transcriptStatus: "final" },
        ]);
      },
      onToolExecuted: (execRes) => {
        if (execRes?.module === "plans" && execRes?.status === "completed") {
          void onPlansMutated();
        }
      },
    });
    voiceRef.current = engine;
    await engine.start();
  };

  const handleConfirmCandidate = async (actionId: string, candidate: JarvisPendingCandidate) => {
    if (!sessionId) return;
    try {
      const selectedArgs = candidate.id ? { planId: candidate.id } : {};
      const res = await jarvisFetch<any>("/api/jarvis/action/confirm", {
        method: "POST",
        body: { sessionId, actionId, selectedArgs },
      });
      setMessages((prev) =>
        prev
          .map((m) =>
            m.pendingAction?.id === actionId
              ? { ...m, pendingAction: { ...m.pendingAction, status: "confirmed" as const } }
              : m
          )
          .concat({
            id: `pconf_${Date.now()}`,
            role: "assistant",
            text: res.error || `Updated ${res.result?.plan?.title || "plan"}.`,
            inputMode: "text",
            transcriptStatus: "final",
          })
      );
      if (res.module === "plans" && res.status === "completed") {
        await onPlansMutated();
      }
    } catch (err: any) {
      setError(err?.message || "Confirmation failed.");
    }
  };

  const quickChips = planId
    ? [
        "Add three milestones to this plan",
        "What should I focus on next here?",
        "Summarize my unfinished milestones",
      ]
    : [
        "What are my upcoming plans?",
        "What should I work on today?",
        "Create a plan to learn Python in 4 weeks",
      ];

  return (
    <section className="jarvis-plans-panel" aria-label="JARVIS Plans Assistant">
      <div className="jarvis-plans-head">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: 999,
              background: voiceActive ? "#22d3ee" : "#3b82f6",
              display: "inline-block",
            }}
          />
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>
              JARVIS {planTitle ? `· ${planTitle}` : "Plans Co-Pilot"}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              Unified intelligence · Reads &amp; updates your real plans
            </div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {sessionId && (
            <Link href={`/jarvis?sessionId=${encodeURIComponent(sessionId)}`} className="ws-btn ws-btn-ghost ws-btn-sm">
              Open in JARVIS ↗
            </Link>
          )}
          <button
            type="button"
            className={`ws-btn ws-btn-sm ${voiceActive ? "ws-btn-primary" : ""}`}
            onClick={handleToggleVoice}
          >
            {voiceActive ? `Voice (${voiceState})` : "Voice"}
          </button>
          <button type="button" className="ws-btn ws-btn-sm" onClick={() => setOpen((v) => !v)}>
            {open ? "Hide" : "Ask JARVIS"}
          </button>
        </div>
      </div>

      {open && (
        <>
          <div className="jarvis-plans-body">
            {error && (
              <div style={{ fontSize: 12.5, color: "#f87171" }} role="alert">
                {error}
              </div>
            )}

            {messages.length === 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
                  Ask JARVIS to create plans, add milestones, update deadlines, or recommend your next step.
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {quickChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      className="jarvis-suggestion-chip"
                      onClick={() => void sendMessage(chip)}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`jarvis-msg is-${m.role}`}>
                  <div className="jarvis-msg-head">
                    <span className="jarvis-msg-role">{m.role === "user" ? "You" : "JARVIS"}</span>
                    <span className="jarvis-mode-tag">{m.inputMode}</span>
                  </div>
                  <div className="jarvis-msg-bubble">{m.text || "..."}</div>
                  {m.pendingAction && m.pendingAction.status === "pending" && (
                    <div className="jarvis-pending-options">
                      {(m.pendingAction.candidates || []).map((c, idx) => (
                        <button
                          key={c.id || idx}
                          type="button"
                          className="jarvis-ctrl-btn"
                          onClick={() => void handleConfirmCandidate(m.pendingAction!.id, c)}
                        >
                          {c.title || c.displayName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <form
            className="jarvis-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
          >
            <input
              type="text"
              className="ws-input"
              style={{ flex: 1 }}
              placeholder={planId ? "Ask JARVIS to update this plan or add milestones..." : "Ask JARVIS about your plans..."}
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button type="submit" className="ws-btn ws-btn-primary ws-btn-sm" disabled={!input.trim() || sending}>
              {sending ? "..." : "Send"}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
