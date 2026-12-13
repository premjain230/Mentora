"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import type { CrucibleCategory, CrucibleDifficulty, CrucibleSession } from "@/lib/workspace/types";
import {
  ConfirmDialog,
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";

const CATEGORIES: { id: CrucibleCategory; label: string; hint: string }[] = [
  { id: "investor_pitch", label: "Investor Pitch", hint: "Market, moat & unit economics" },
  { id: "job_interview", label: "Job Interview", hint: "Behavioral & ownership depth" },
  { id: "technical_interview", label: "Technical Interview", hint: "Architecture, tradeoffs & edge cases" },
  { id: "negotiation", label: "Negotiation", hint: "Salary, terms & pushback handling" },
  { id: "sales", label: "Sales Conversation", hint: "Discovery & buyer objections" },
  { id: "academic_viva", label: "Academic Viva", hint: "Thesis defense & methodology rigor" },
  { id: "business_pitch", label: "Business Pitch", hint: "Value proposition & ROI" },
  { id: "public_speaking", label: "Public Speaking", hint: "Talk delivery & tough audience Q&A" },
  { id: "client_meeting", label: "Client Meeting", hint: "Scope creep, timelines & trust" },
  { id: "communication", label: "Communication Practice", hint: "Executive clarity under pressure" },
];

const DIFFICULTIES: { id: CrucibleDifficulty; label: string; desc: string }[] = [
  { id: "supportive", label: "Supportive", desc: "Constructive pushback with room to recover" },
  { id: "realistic", label: "Realistic", desc: "Candid, busy stakeholder unimpressed by fluff" },
  { id: "adversarial", label: "Adversarial", desc: "Skeptical, demanding, presses hard on gaps" },
];

const WAVE_HEIGHTS = [10, 18, 12, 26, 16, 30, 14, 24, 28, 15, 22, 32, 18, 26, 14, 22, 29, 16, 20, 12, 25, 17, 13, 21];

export function CrucibleView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [sessions, setSessions] = useState<CrucibleSession[]>([]);
  const [active, setActive] = useState<CrucibleSession | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState("");
  const [scenarioQuery, setScenarioQuery] = useState("");
  const [showFullTranscript, setShowFullTranscript] = useState(false);

  // Setup / Calibration state
  const [showSetup, setShowSetup] = useState(true);
  const [category, setCategory] = useState<CrucibleCategory>("investor_pitch");
  const [difficulty, setDifficulty] = useState<CrucibleDifficulty>("realistic");
  const [objective, setObjective] = useState("");
  const [contextText, setContextText] = useState("");
  const [mentalModelId, setMentalModelId] = useState<string | null>(null);
  const [actionDigestId, setActionDigestId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // Conversation state
  const [replyInput, setReplyInput] = useState("");
  const [sendingTurn, setSendingTurn] = useState(false);
  const [completing, setCompleting] = useState(false);

  // Voice mode state (Web Speech API, graceful fallback to text)
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(false);
  const [voiceInputSupported, setVoiceInputSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const lastSpokenTurnIdRef = useRef<string | null>(null);

  // Delete confirm & Human mentor modal
  const [deleteTarget, setDeleteTarget] = useState<CrucibleSession | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [humanModalOpen, setHumanModalOpen] = useState(false);

  useEffect(() => {
    const SpeechRec =
      typeof window !== "undefined"
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    setVoiceInputSupported(Boolean(SpeechRec));
    return () => {
      try {
        recognitionRef.current?.stop?.();
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // ignore cleanup errors
      }
    };
  }, []);

  useEffect(() => {
    if (!voiceOutputEnabled || !active || active.status !== "active") return;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const lastTurn = active.turns[active.turns.length - 1];
    if (!lastTurn || lastTurn.role !== "ai" || lastSpokenTurnIdRef.current === lastTurn.id) return;
    lastSpokenTurnIdRef.current = lastTurn.id;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(lastTurn.content);
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore TTS errors
    }
  }, [active, voiceOutputEnabled]);

  const toggleListening = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop?.();
      } catch {}
      setIsListening(false);
      return;
    }
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.lang = "en-US";
      rec.interimResults = true;
      rec.continuous = true;
      const baseText = replyInput ? `${replyInput.trim()} ` : "";
      rec.onresult = (event: any) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setReplyInput(`${baseText}${transcript}`.trim());
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await workspaceRequest<{ sessions: CrucibleSession[] }>("crucible");
      setSessions(res.sessions || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load Live Practice sessions.");
    } finally {
      setLoadingList(false);
    }
  }, []);

  const openSession = useCallback(async (id: string) => {
    setError("");
    try {
      const res = await workspaceRequest<{ session: CrucibleSession }>("crucible", {
        query: { id },
      });
      setActive(res.session);
      setShowSetup(false);
    } catch (err: any) {
      setError(err?.message || "Could not load simulation.");
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    const id = searchParams?.get("id");
    const catParam = searchParams?.get("category");
    const humanParam = searchParams?.get("human");
    const fromMentalModel = searchParams?.get("fromMentalModel");
    const fromDigest = searchParams?.get("fromDigest");

    if (humanParam === "1") {
      setHumanModalOpen(true);
    }

    if (id) {
      void openSession(id);
      return;
    }

    if (catParam && CATEGORIES.some((c) => c.id === catParam)) {
      setCategory(catParam as CrucibleCategory);
      setShowSetup(true);
      setActive(null);
    }

    if (fromMentalModel) {
      setMentalModelId(fromMentalModel);
      setActionDigestId(null);
      setShowSetup(true);
      setActive(null);
      setObjective("Defend my mental model, core tradeoffs, and edge cases under questioning");
    } else if (fromDigest) {
      setActionDigestId(fromDigest);
      setMentalModelId(null);
      setShowSetup(true);
      setActive(null);
      setCategory("business_pitch");
      setObjective("Pitch and defend the strategy and actions from my Action Digest");
    }
  }, [searchParams, openSession]);

  const filteredCategories = useMemo(() => {
    const q = scenarioQuery.trim().toLowerCase();
    if (!q) return CATEGORIES;
    return CATEGORIES.filter(
      (c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q)
    );
  }, [scenarioQuery]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (starting || objective.trim().length < 5) return;
    setStarting(true);
    setError("");
    try {
      const res = await workspaceRequest<{ session: CrucibleSession }>("crucible", {
        method: "POST",
        body: {
          action: "start",
          category,
          difficulty,
          objective: objective.trim(),
          contextText: contextText.trim() || undefined,
          mentalModelId: mentalModelId || undefined,
          actionDigestId: actionDigestId || undefined,
        },
      });
      setActive(res.session);
      setShowSetup(false);
      setSessions((prev) => [res.session, ...prev.filter((s) => s.id !== res.session.id)]);
      router.replace(`/crucible?id=${res.session.id}`);
    } catch (err: any) {
      setError(err?.message || "Failed to start simulation.");
    } finally {
      setStarting(false);
    }
  };

  const handleSendTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || sendingTurn || !replyInput.trim()) return;
    setSendingTurn(true);
    setError("");
    try {
      const res = await workspaceRequest<{ session: CrucibleSession }>("crucible", {
        method: "POST",
        body: {
          action: "turn",
          sessionId: active.id,
          message: replyInput.trim(),
        },
      });
      setActive(res.session);
      setReplyInput("");
    } catch (err: any) {
      setError(err?.message || "Failed to send response.");
    } finally {
      setSendingTurn(false);
    }
  };

  const handleComplete = async () => {
    if (!active || completing) return;
    setCompleting(true);
    setError("");
    try {
      const res = await workspaceRequest<{ session: CrucibleSession }>("crucible", {
        method: "POST",
        body: { action: "complete", sessionId: active.id },
      });
      setActive(res.session);
      setSessions((prev) => prev.map((s) => (s.id === res.session.id ? res.session : s)));
    } catch (err: any) {
      setError(err?.message || "Failed to complete simulation.");
    } finally {
      setCompleting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await workspaceRequest("crucible", {
        method: "POST",
        body: { action: "delete", sessionId: deleteTarget.id },
      });
      setSessions((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      if (active?.id === deleteTarget.id) {
        setActive(null);
        setShowSetup(true);
      }
      setDeleteTarget(null);
    } catch (err: any) {
      setError(err?.message || "Failed to delete simulation.");
    } finally {
      setDeleting(false);
    }
  };

  const userTurnCount = active ? active.turns.filter((t) => t.role === "user").length : 0;
  const latestAiTurn = active
    ? [...active.turns].reverse().find((t) => t.role === "ai") || null
    : null;
  const telemetry = active?.liveTelemetry || null;

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Workspace", href: "/home" },
          { label: "Live Practice" },
        ]}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className={`ws-btn ws-btn-sm ${voiceOutputEnabled ? "ws-btn-primary" : ""}`}
              onClick={() => {
                const next = !voiceOutputEnabled;
                setVoiceOutputEnabled(next);
                if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                  window.speechSynthesis.cancel();
                }
              }}
            >
              {voiceOutputEnabled ? "Voice Audio: On" : "Text / Voice Session"}
            </button>
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              style={{
                borderColor: "rgba(6, 182, 212, 0.55)",
                background: "rgba(6, 182, 212, 0.1)",
                color: "var(--text-primary)",
                fontWeight: 600,
              }}
              onClick={() => setHumanModalOpen(true)}
            >
              Talk to a Human
            </button>
            <button
              type="button"
              className="ws-btn ws-btn-sm ws-btn-primary"
              onClick={() => {
                setShowSetup(true);
                setActive(null);
                setMentalModelId(null);
                setActionDigestId(null);
                router.replace("/crucible");
              }}
            >
              + New Session
            </button>
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container" style={{ maxWidth: 1280 }}>
          <div className="ws-page-head" style={{ marginBottom: 16 }}>
            <div>
              <h1 className="ws-page-title">
                Live Practice <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>· Practice before it matters.</span>
              </h1>
              <p className="ws-page-subtitle">
                Train communication, reasoning, and decision-making in realistic high-stakes scenarios.
              </p>
            </div>
          </div>

          {error ? <ErrorBanner message={error} /> : null}

          <div className="la-lp-grid">
            {/* LEFT COLUMN: Scenario Lobby & Calibration */}
            <aside className="la-lp-col">
              <div className="ws-panel" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
                <span className="la-lp-label">Scenario Lobby &amp; Calibration</span>
                <input
                  className="ws-input"
                  placeholder="Search scenarios..."
                  value={scenarioQuery}
                  onChange={(e) => setScenarioQuery(e.target.value)}
                  aria-label="Search scenarios"
                />

                <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 330, overflowY: "auto" }}>
                  {filteredCategories.map((c) => {
                    const isSelected = active ? active.category === c.id : category === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`la-node-card ${isSelected ? "is-selected" : ""}`}
                        onClick={() => {
                          setCategory(c.id);
                          if (active) {
                            setActive(null);
                            setShowSetup(true);
                            router.replace(`/crucible?category=${c.id}`);
                          }
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                          <strong style={{ fontSize: 12.5 }}>{c.label}</strong>
                          {isSelected ? (
                            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#06b6d4" }} />
                          ) : null}
                        </div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>
                          {c.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="ws-panel" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                <span className="la-lp-label">Calibration Summary</span>
                <div style={{ fontSize: 12, color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: 4 }}>
                  <div>
                    <strong>Intensity:</strong>{" "}
                    <span style={{ textTransform: "capitalize", color: "#06b6d4" }}>
                      {active ? active.difficulty : difficulty}
                    </span>
                  </div>
                  <div>
                    <strong>Objective:</strong>{" "}
                    {(active ? active.objective : objective) || "Define objective in center panel"}
                  </div>
                  <div>
                    <strong>Modality:</strong>{" "}
                    {voiceOutputEnabled || isListening ? "Voice + Text Enabled" : "Text + Optional Voice"}
                  </div>
                </div>
              </div>

              <div className="ws-panel" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="la-lp-label">Past Sessions</span>
                  <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{sessions.length}</span>
                </div>
                {loadingList ? (
                  <LoadingBlock rows={2} />
                ) : sessions.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)" }}>
                    No past sessions yet.
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 220, overflowY: "auto" }}>
                    {sessions.map((s) => (
                      <div
                        key={s.id}
                        className={`la-node-card ${active?.id === s.id ? "is-selected" : ""}`}
                        onClick={() => {
                          void openSession(s.id);
                          router.replace(`/crucible?id=${s.id}`);
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                          <strong style={{ fontSize: 12.5 }}>{s.categoryLabel}</strong>
                          <button
                            type="button"
                            aria-label={`Delete ${s.categoryLabel}`}
                            className="ws-btn ws-btn-sm"
                            style={{ padding: "1px 6px", fontSize: 11 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(s);
                            }}
                          >
                            ×
                          </button>
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                          {s.feedback ? `Score ${s.feedback.overallScore}/100` : "Active"} • {formatRelativeDate(s.updatedAt)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>

            {/* CENTER COLUMN: Active Simulation Stage */}
            <main className="la-lp-col la-lp-main-col">
              {showSetup || !active ? (
                <form onSubmit={handleStart} className="ws-panel" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
                  <span className="la-lp-label">
                    Configure Session · {CATEGORIES.find((c) => c.id === category)?.label}
                  </span>

                  {(mentalModelId || actionDigestId) ? (
                    <div
                      style={{
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: "1px solid rgba(6, 182, 212, 0.4)",
                        background: "rgba(6, 182, 212, 0.08)",
                        fontSize: 13,
                      }}
                    >
                      Connected context loaded from{" "}
                      <strong>{mentalModelId ? "Mental Model Builder" : "Action Digest"}</strong>.
                    </div>
                  ) : null}

                  <div>
                    <label className="ws-label" htmlFor="cru-obj">Your Objective</label>
                    <input
                      id="cru-obj"
                      className="ws-input"
                      placeholder="e.g. Defend unit economics and LTV/CAC to a skeptical Seed VC"
                      value={objective}
                      onChange={(e) => setObjective(e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <span className="ws-label">Counterparty Intensity</span>
                    <div className="la-split-3">
                      {DIFFICULTIES.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          className={`la-node-card ${difficulty === d.id ? "is-selected" : ""}`}
                          onClick={() => setDifficulty(d.id)}
                        >
                          <strong style={{ fontSize: 13 }}>{d.label}</strong>
                          <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>
                            {d.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="ws-label" htmlFor="cru-ctx">
                      Reference Material (Optional: Resume, Pitch Notes, Code, Thesis Abstract)
                    </label>
                    <textarea
                      id="cru-ctx"
                      className="ws-textarea"
                      rows={4}
                      placeholder="Paste context you want the counterparty to challenge you on..."
                      value={contextText}
                      onChange={(e) => setContextText(e.target.value)}
                    />
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <button type="button" className="ws-btn ws-btn-sm" onClick={() => setHumanModalOpen(true)}>
                      Prefer a Human Mentor?
                    </button>
                    <button
                      type="submit"
                      className="ws-btn ws-btn-primary"
                      disabled={starting || objective.trim().length < 5}
                    >
                      {starting ? "Starting Live Practice..." : "Start Live Practice"}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="ws-panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <span className="la-lp-label">
                        Active Simulation · {active.categoryLabel}
                      </span>
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm"
                        onClick={() => setShowFullTranscript((v) => !v)}
                      >
                        {showFullTranscript ? "Focus Latest Turn" : `Full Transcript (${active.turns.length})`}
                      </button>
                    </div>

                    <div>
                      <h2 style={{ margin: 0, fontSize: 17.5 }}>
                        {active.personaName}{" "}
                        <span style={{ fontWeight: 400, color: "var(--text-secondary)", fontSize: 14.5 }}>
                          · {active.personaRole}
                        </span>
                      </h2>
                    </div>

                    <div className="la-lp-phase-bar">
                      <span>
                        <strong>Phase:</strong> {latestAiTurn?.challengeTag || "Opening"}
                      </span>
                      <span style={{ textTransform: "capitalize" }}>
                        Pressure: {active.difficulty} · Turn {Math.max(1, userTurnCount + 1)}
                      </span>
                    </div>

                    {/* Counterparty Message / Transcript */}
                    {showFullTranscript ? (
                      <div className="la-chat-stream">
                        {active.turns.map((t) => (
                          <div key={t.id} className={`la-turn ${t.role}`}>
                            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 4, fontSize: 11, color: "var(--text-muted)" }}>
                              <strong>{t.role === "ai" ? active.personaName : "You"}</strong>
                              {t.challengeTag ? <span style={{ color: "#06b6d4" }}>{t.challengeTag}</span> : null}
                            </div>
                            <div style={{ whiteSpace: "pre-wrap" }}>{t.content}</div>
                          </div>
                        ))}
                      </div>
                    ) : latestAiTurn ? (
                      <div className="ws-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: "50%",
                              display: "grid",
                              placeItems: "center",
                              background: "rgba(6, 182, 212, 0.14)",
                              border: "1px solid rgba(6, 182, 212, 0.45)",
                              color: "#06b6d4",
                              fontWeight: 700,
                              fontSize: 14,
                              flexShrink: 0,
                            }}
                          >
                            {active.personaName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div style={{ fontSize: 13.5, fontWeight: 600 }}>{active.personaName}</div>
                            <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{active.personaRole}</div>
                          </div>
                        </div>
                        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: "var(--text-primary)", whiteSpace: "pre-wrap" }}>
                          {latestAiTurn.content}
                        </p>
                      </div>
                    ) : null}

                    {/* Voice / Audio Waveform Focus + Response Composer */}
                    {active.status === "active" ? (
                      <form onSubmit={handleSendTurn} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span className="la-lp-label">Voice / Response Focus</span>
                          <span style={{ fontSize: 11.5, color: isListening ? "#06b6d4" : "var(--text-muted)" }}>
                            {isListening ? "Listening live..." : sendingTurn ? "Counterparty responding..." : "Ready"}
                          </span>
                        </div>

                        <div className={`la-waveform ${isListening || sendingTurn ? "is-active" : ""}`} aria-hidden="true">
                          {WAVE_HEIGHTS.map((h, i) => (
                            <span
                              key={i}
                              className="la-wave-bar"
                              style={{
                                height: `${h}px`,
                                animationDelay: `${(i % 6) * 110}ms`,
                              }}
                            />
                          ))}
                        </div>

                        <textarea
                          className="ws-textarea"
                          rows={3}
                          placeholder="Speak or type your response in character..."
                          value={replyInput}
                          onChange={(e) => setReplyInput(e.target.value)}
                          required
                        />

                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm"
                              onClick={() => {
                                const next = !voiceOutputEnabled;
                                setVoiceOutputEnabled(next);
                                if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                                  window.speechSynthesis.cancel();
                                }
                              }}
                            >
                              {voiceOutputEnabled ? "Mute Audio" : "Unmute Audio"}
                            </button>
                            {voiceInputSupported ? (
                              <button
                                type="button"
                                className={`ws-btn ws-btn-sm ${isListening ? "ws-btn-primary" : ""}`}
                                onClick={toggleListening}
                              >
                                {isListening ? "Stop Mic" : "Speak (Mic)"}
                              </button>
                            ) : null}
                          </div>

                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <button
                              type="submit"
                              className="ws-btn ws-btn-sm"
                              disabled={sendingTurn || !replyInput.trim()}
                            >
                              {sendingTurn ? "Sending..." : "Finish Turn →"}
                            </button>
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm ws-btn-primary"
                              disabled={completing || userTurnCount === 0}
                              onClick={handleComplete}
                            >
                              {completing ? "Evaluating..." : "Complete & Evaluate"}
                            </button>
                          </div>
                        </div>
                      </form>
                    ) : null}
                  </div>

                  {/* Full Post-Simulation Debrief */}
                  {active.feedback ? (
                    <div className="ws-panel" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
                        <div className="la-score-ring">{active.feedback.overallScore}</div>
                        <div style={{ flex: 1, minWidth: 220 }}>
                          <h3 style={{ margin: "0 0 4px", fontSize: 16 }}>Post-Simulation Debrief</h3>
                          <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                            {active.feedback.overallAssessment}
                          </p>
                        </div>
                      </div>

                      <div className="la-split-2">
                        {[
                          ["Communication Clarity", active.feedback.communicationClarity],
                          ["Reasoning Quality", active.feedback.reasoningQuality],
                          ["Subject Knowledge", active.feedback.subjectKnowledge],
                        ].map(([label, metric]: any) => (
                          <div key={label} className="ws-panel" style={{ padding: 12 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 600 }}>
                              <span>{label}</span>
                              <span style={{ color: "#06b6d4" }}>{metric.score}/100</span>
                            </div>
                            <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                              {metric.notes}
                            </p>
                          </div>
                        ))}
                        <div className="ws-panel" style={{ padding: 12 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 600 }}>
                            <span>Confidence Indicators</span>
                            <span style={{ color: "#06b6d4", textTransform: "uppercase" }}>
                              {active.feedback.confidenceIndicators.level}
                            </span>
                          </div>
                          <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                            {active.feedback.confidenceIndicators.notes}
                          </p>
                        </div>
                      </div>

                      {active.feedback.strongResponses.length ? (
                        <div>
                          <strong style={{ fontSize: 13.5 }}>Strong Responses</strong>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
                            {active.feedback.strongResponses.map((r, i) => (
                              <div key={i} className="ws-panel" style={{ padding: "10px 12px", borderColor: "rgba(16, 185, 129, 0.35)" }}>
                                <div style={{ fontSize: 12.5, fontStyle: "italic" }}>&ldquo;{r.quote}&rdquo;</div>
                                <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 4 }}>{r.whyItWorked}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {active.feedback.areasForImprovement.length ? (
                        <div>
                          <strong style={{ fontSize: 13.5 }}>Areas for Improvement</strong>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
                            {active.feedback.areasForImprovement.map((a, i) => (
                              <div key={i} className="ws-panel" style={{ padding: "10px 12px", borderColor: "rgba(245, 158, 11, 0.35)" }}>
                                <strong style={{ fontSize: 13 }}>{a.issue}</strong>
                                <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 4 }}>{a.howToFix}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      <div className="la-split-2">
                        <div className="ws-panel" style={{ padding: 12 }}>
                          <strong style={{ fontSize: 13 }}>Suggested Exercises</strong>
                          <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12.5, color: "var(--text-secondary)" }}>
                            {active.feedback.suggestedExercises.map((ex, i) => <li key={i}>{ex}</li>)}
                          </ul>
                        </div>
                        <div className="ws-panel" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                          <strong style={{ fontSize: 13 }}>Recommended Next Practice</strong>
                          <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
                            {active.feedback.recommendedNextSimulation.objective} — {active.feedback.recommendedNextSimulation.reason}
                          </p>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm ws-btn-primary"
                              onClick={() => {
                                setCategory(active.feedback!.recommendedNextSimulation.category);
                                setObjective(active.feedback!.recommendedNextSimulation.objective);
                                setDifficulty("adversarial");
                                setShowSetup(true);
                                setActive(null);
                              }}
                            >
                              Launch Next Practice
                            </button>
                            <Link href={`/mental-model?fromCrucible=${active.id}`} className="ws-btn ws-btn-sm">
                              Study Weak Concepts
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </main>

            {/* RIGHT COLUMN: Live Simulation Telemetry */}
            <aside className="la-lp-col la-lp-telemetry-col">
              <div className="ws-panel" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
                <span className="la-lp-label">Live Simulation Telemetry</span>
                <strong style={{ fontSize: 13 }}>Real-Time Assessment</strong>

                {telemetry ? (
                  <>
                    {[
                      ["Reasoning Quality", telemetry.reasoningQuality],
                      ["Communication Clarity", telemetry.communicationClarity],
                      ["Composure Under Pushback", telemetry.composureUnderPushback],
                      ["Objective Completion", telemetry.objectiveCompletion],
                    ].map(([label, val]: any) => (
                      <div key={label} className="la-telemetry-row">
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                          <span style={{ color: "var(--text-secondary)" }}>{label}</span>
                          <strong style={{ color: "#06b6d4" }}>{val}%</strong>
                        </div>
                        <div className="la-telemetry-track">
                          <div className="la-telemetry-fill" style={{ width: `${val}%` }} />
                        </div>
                      </div>
                    ))}
                  </>
                ) : (
                  <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.5 }}>
                    {active
                      ? "Submit your first response to see real-time reasoning, clarity, and composure telemetry."
                      : "Start a Live Practice session to track live reasoning and clarity metrics."}
                  </p>
                )}
              </div>

              <div className="ws-panel" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                <span className="la-lp-label">Interactive Diagnostics</span>
                <div style={{ fontSize: 12.5 }}>
                  <strong>Active Focus:</strong>{" "}
                  <span style={{ color: "var(--text-secondary)" }}>
                    {telemetry?.activeFocus || latestAiTurn?.challengeTag || "Awaiting session start"}
                  </span>
                </div>
                <div style={{ fontSize: 12.5 }}>
                  <strong>Simulation Guidance:</strong>{" "}
                  <span style={{ color: "var(--text-secondary)" }}>
                    {telemetry?.guidance ||
                      (active
                        ? "Respond directly with concrete numbers, examples, or reasoning."
                        : "Pick a scenario and difficulty on the left.")}
                  </span>
                </div>
              </div>

              <div className="ws-panel" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
                <span className="la-lp-label">Post-Simulation Debrief</span>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                  Communication, reasoning, confidence indicators, and recommended next practice generate upon completion.
                </p>
                {active && active.status === "active" ? (
                  <button
                    type="button"
                    className="ws-btn ws-btn-sm ws-btn-primary"
                    disabled={completing || userTurnCount === 0}
                    onClick={handleComplete}
                  >
                    {completing ? "Generating Report..." : "End Session & Generate Report →"}
                  </button>
                ) : null}
              </div>

              <div
                className="ws-panel"
                style={{
                  padding: 14,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  borderColor: "rgba(6, 182, 212, 0.45)",
                  background: "rgba(6, 182, 212, 0.06)",
                }}
              >
                <span className="la-lp-label" style={{ color: "#06b6d4" }}>Talk to a Human Instead</span>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.45 }}>
                  Prefer real human feedback on your pitch, interview, or strategy? Connect directly:
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5 }}>
                  <a
                    href="https://www.instagram.com/learningallied/"
                    target="_blank"
                    rel="noreferrer"
                    className="ws-btn ws-btn-sm"
                    style={{ justifyContent: "space-between" }}
                  >
                    <span>Instagram</span>
                    <span style={{ color: "#06b6d4" }}>@learningallied ↗</span>
                  </a>
                  <a
                    href="https://www.linkedin.com/in/prem-jain-603173426"
                    target="_blank"
                    rel="noreferrer"
                    className="ws-btn ws-btn-sm"
                    style={{ justifyContent: "space-between" }}
                  >
                    <span>LinkedIn</span>
                    <span style={{ color: "#06b6d4" }}>Prem Jain ↗</span>
                  </a>
                  <a
                    href="mailto:founder@learningallied.world"
                    className="ws-btn ws-btn-sm"
                    style={{ justifyContent: "space-between" }}
                  >
                    <span>Email</span>
                    <span style={{ color: "#06b6d4" }}>founder@learningallied.world</span>
                  </a>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Session?"
        description={`Delete this ${deleteTarget?.categoryLabel || ""} session? This cannot be undone.`}
        confirmLabel={deleting ? "Deleting..." : "Delete"}
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {humanModalOpen ? (
        <div
          className="ws-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="human-modal-title"
          onClick={() => setHumanModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.65)",
            display: "grid",
            placeItems: "center",
            padding: 16,
            zIndex: 60,
          }}
        >
          <div
            className="ws-panel"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 440, padding: 22, display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <h3 id="human-modal-title" style={{ margin: 0, fontSize: 16.5 }}>
                Talk to a Human Instead
              </h3>
              <button
                type="button"
                className="ws-btn ws-btn-sm"
                aria-label="Close"
                onClick={() => setHumanModalOpen(false)}
              >
                ×
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>
              Want real human feedback on your pitch, interview, or strategy? Reach out directly to the Learning Allied team:
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <a
                href="https://www.instagram.com/learningallied/"
                target="_blank"
                rel="noreferrer"
                className="la-node-card"
                style={{ textDecoration: "none", color: "inherit" }}
              >
                <strong style={{ fontSize: 13.5, display: "block" }}>Instagram</strong>
                <span style={{ fontSize: 12.5, color: "#06b6d4" }}>
                  https://www.instagram.com/learningallied/
                </span>
              </a>
              <a
                href="https://www.linkedin.com/in/prem-jain-603173426"
                target="_blank"
                rel="noreferrer"
                className="la-node-card"
                style={{ textDecoration: "none", color: "inherit" }}
              >
                <strong style={{ fontSize: 13.5, display: "block" }}>LinkedIn (Prem Jain)</strong>
                <span style={{ fontSize: 12.5, color: "#06b6d4" }}>
                  https://www.linkedin.com/in/prem-jain-603173426
                </span>
              </a>
              <a
                href="mailto:founder@learningallied.world"
                className="la-node-card"
                style={{ textDecoration: "none", color: "inherit" }}
              >
                <strong style={{ fontSize: 13.5, display: "block" }}>Email</strong>
                <span style={{ fontSize: 12.5, color: "#06b6d4" }}>
                  founder@learningallied.world
                </span>
              </a>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="button" className="ws-btn ws-btn-sm" onClick={() => setHumanModalOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
