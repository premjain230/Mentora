"use client";

import React, { useEffect, useState } from "react";
import { workspaceRequest } from "@/lib/workspace/client";

export function FocusModeOverlay({
  open,
  sourceLabel,
  onClose,
  onSendFocusedPrompt,
}: {
  open: boolean;
  sourceLabel: "AI Chat" | "Jarvis";
  onClose: () => void;
  onSendFocusedPrompt: (prompt: string) => void;
}) {
  const [objective, setObjective] = useState("");
  const [taskContext, setTaskContext] = useState("");
  const [durationMin, setDurationMin] = useState<number>(25);
  const [phase, setPhase] = useState<"focus" | "break">("focus");
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [running, setRunning] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setStatusMsg(phase === "focus" ? "Focus block complete! Consider a 5m break." : "Break complete — ready for another focus block.");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, phase]);

  if (!open) return null;

  const startTimer = async () => {
    setStatusMsg("");
    setRunning(true);
    if (!sessionId && phase === "focus") {
      try {
        const res = await workspaceRequest<{ session?: { id: string } }>("study-tracking", {
          method: "POST",
          body: {
            action: "start",
            area: "focus",
            label: objective.trim() || `${sourceLabel} Focus Session`,
          },
        });
        if (res?.session?.id) setSessionId(res.session.id);
      } catch {}
    }
  };

  const stopTimer = async () => {
    setRunning(false);
    if (sessionId) {
      try {
        await workspaceRequest("study-tracking", {
          method: "POST",
          body: { action: "stop", sessionId },
        });
        setStatusMsg("Focus session saved to your study log.");
      } catch {}
      setSessionId(null);
    }
  };

  const switchPhase = (nextPhase: "focus" | "break") => {
    setRunning(false);
    setPhase(nextPhase);
    setSecondsLeft(nextPhase === "break" ? 5 * 60 : durationMin * 60);
    setStatusMsg("");
  };

  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    const framed = [
      `[FOCUS MODE · Single-objective response]`,
      objective.trim() ? `Current objective: ${objective.trim()}` : null,
      taskContext.trim() ? `Relevant plan/task context: ${taskContext.trim()}` : null,
      `Keep your reply concise, actionable, and free of tangents.`,
      ``,
      clean,
    ]
      .filter((line) => line !== null)
      .join("\n");
    onSendFocusedPrompt(framed);
    setDraft("");
    onClose();
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 130,
        background: "var(--bg-base)",
        color: "var(--text-primary)",
        display: "flex",
        flexDirection: "column",
        padding: "20px 18px",
        overflowY: "auto",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Focus Mode"
    >
      <div style={{ maxWidth: 680, width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: 22 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-muted)" }}>
              Focus Mode · {sourceLabel}
            </div>
            <h2 style={{ margin: "4px 0 0", fontSize: "1.35rem" }}>One task. Full clarity.</h2>
          </div>
          <button
            type="button"
            className="ws-btn ws-btn-sm"
            onClick={() => {
              void stopTimer();
              onClose();
            }}
          >
            Return to {sourceLabel}
          </button>
        </div>

        {/* Timer Card */}
        <div
          style={{
            padding: 28,
            borderRadius: 20,
            border: "1px solid var(--border-strong)",
            background: "var(--bg-card)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 16,
          }}
        >
          <div style={{ display: "inline-flex", gap: 6, padding: 3, borderRadius: 999, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
            <button
              type="button"
              onClick={() => switchPhase("focus")}
              style={{
                border: "none",
                borderRadius: 999,
                padding: "5px 14px",
                fontSize: 12,
                cursor: "pointer",
                background: phase === "focus" ? "var(--btn-primary-bg)" : "transparent",
                color: phase === "focus" ? "var(--btn-primary-fg)" : "var(--text-secondary)",
              }}
            >
              Focus
            </button>
            <button
              type="button"
              onClick={() => switchPhase("break")}
              style={{
                border: "none",
                borderRadius: 999,
                padding: "5px 14px",
                fontSize: 12,
                cursor: "pointer",
                background: phase === "break" ? "var(--btn-primary-bg)" : "transparent",
                color: phase === "break" ? "var(--btn-primary-fg)" : "var(--text-secondary)",
              }}
            >
              Short Break (5m)
            </button>
          </div>

          <div style={{ fontSize: "clamp(3rem, 12vw, 4.5rem)", fontWeight: 700, fontFamily: "var(--font-mono)", letterSpacing: "-0.04em" }}>
            {mins}:{secs}
          </div>

          {phase === "focus" && !running ? (
            <div style={{ display: "flex", gap: 6 }}>
              {[15, 25, 45, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`ws-btn ws-btn-sm ${durationMin === m ? "ws-btn-primary" : ""}`}
                  onClick={() => {
                    setDurationMin(m);
                    setSecondsLeft(m * 60);
                  }}
                >
                  {m}m
                </button>
              ))}
            </div>
          ) : null}

          <div style={{ display: "flex", gap: 10 }}>
            {running ? (
              <button type="button" className="ws-btn ws-btn-primary" onClick={() => void stopTimer()}>
                Pause &amp; Save
              </button>
            ) : (
              <button type="button" className="ws-btn ws-btn-primary" onClick={() => void startTimer()}>
                Start {phase === "focus" ? "Focus Block" : "Break"}
              </button>
            )}
            <button
              type="button"
              className="ws-btn"
              onClick={() => {
                void stopTimer();
                setSecondsLeft(phase === "break" ? 5 * 60 : durationMin * 60);
              }}
            >
              Reset
            </button>
          </div>
          {statusMsg ? <div style={{ fontSize: 12.5, color: "var(--green, #10b981)" }}>{statusMsg}</div> : null}
        </div>

        {/* Objective & Focused AI Input */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input
            type="text"
            className="ws-input"
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            placeholder="Current objective (e.g. Finish Python assignment API logic)"
          />
          <input
            type="text"
            className="ws-input"
            value={taskContext}
            onChange={(e) => setTaskContext(e.target.value)}
            placeholder="Optional plan / task context"
          />
          <form onSubmit={handleAsk} style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <input
              type="text"
              className="ws-input"
              style={{ flex: 1 }}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Ask ${sourceLabel} strictly about this objective…`}
            />
            <button type="submit" className="ws-btn ws-btn-primary" disabled={!draft.trim()}>
              Ask
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
