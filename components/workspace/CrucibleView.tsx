"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import type { CrucibleCategory, CrucibleDifficulty, CrucibleSession } from "@/lib/workspace/types";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";

const CATEGORIES: { id: CrucibleCategory; label: string; hint: string }[] = [
  { id: "job_interview", label: "Job Interview", hint: "Behavioral & ownership depth" },
  { id: "technical_interview", label: "Technical Interview", hint: "Architecture, tradeoffs & edge cases" },
  { id: "business_pitch", label: "Business Pitch", hint: "Value proposition & ROI" },
  { id: "investor_pitch", label: "Investor Presentation", hint: "Market, moat & unit economics" },
  { id: "public_speaking", label: "Public Speaking", hint: "Talk delivery & tough audience Q&A" },
  { id: "negotiation", label: "Negotiation", hint: "Salary, terms & pushback handling" },
  { id: "sales", label: "Sales Conversation", hint: "Discovery & buyer objections" },
  { id: "academic_viva", label: "Academic Viva Examination", hint: "Thesis defense & methodology rigor" },
  { id: "client_meeting", label: "Client Meeting", hint: "Scope creep, timelines & trust" },
  { id: "communication", label: "Communication Practice", hint: "Executive clarity under pressure" },
];

const DIFFICULTIES: { id: CrucibleDifficulty; label: string; desc: string }[] = [
  { id: "supportive", label: "Supportive", desc: "Constructive pushback with room to recover" },
  { id: "realistic", label: "Realistic", desc: "Candid, busy stakeholder unimpressed by fluff" },
  { id: "adversarial", label: "Adversarial", desc: "Skeptical, demanding, presses hard on gaps" },
];

export function CrucibleView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [sessions, setSessions] = useState<CrucibleSession[]>([]);
  const [active, setActive] = useState<CrucibleSession | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState("");

  // Setup state
  const [showSetup, setShowSetup] = useState(true);
  const [category, setCategory] = useState<CrucibleCategory>("job_interview");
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

  // Delete confirm & Human mentor modal
  const [deleteTarget, setDeleteTarget] = useState<CrucibleSession | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [humanModalOpen, setHumanModalOpen] = useState(false);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await workspaceRequest<{ sessions: CrucibleSession[] }>("crucible");
      setSessions(res.sessions || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load Crucible sessions.");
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
    const fromMentalModel = searchParams?.get("fromMentalModel");
    const fromDigest = searchParams?.get("fromDigest");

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
              className="ws-btn ws-btn-sm"
              onClick={() => setHumanModalOpen(true)}
            >
              Talk to a Human
            </button>
            {active && active.status === "completed" ? (
              <Link
                href={`/mental-model?fromCrucible=${active.id}`}
                className="ws-btn ws-btn-sm ws-btn-primary"
              >
                Strengthen Weak Concepts in Mental Model Builder
              </Link>
            ) : null}
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              onClick={() => {
                setShowSetup(true);
                setActive(null);
                setMentalModelId(null);
                setActionDigestId(null);
                router.replace("/crucible");
              }}
            >
              + New Simulation
            </button>
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container">
          <div className="ws-page-head">
            <div>
              <h1 className="ws-page-title">Live Practice</h1>
              <p className="ws-page-subtitle">
                Practise realistic interviews, investor pitches, negotiations, viva exams, and client calls against adaptive, in-character AI counterparties.
              </p>
            </div>
          </div>

          {error ? <ErrorBanner message={error} /> : null}

          <div className="la-suite-grid">
            {/* Main Column */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {showSetup || !active ? (
                <form onSubmit={handleStart} className="ws-panel" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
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
                      <strong>{mentalModelId ? "Mental Model Builder" : "Action Digest"}</strong>. The counterparty will challenge you directly on it.
                    </div>
                  ) : null}

                  <div>
                    <label className="ws-label" htmlFor="cru-cat">1. Select Simulation Category</label>
                    <select
                      id="cru-cat"
                      className="ws-input"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as CrucibleCategory)}
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label} — {c.hint}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="ws-label" htmlFor="cru-obj">2. Define Your Objective</label>
                    <input
                      id="cru-obj"
                      className="ws-input"
                      placeholder="e.g. Defend my SaaS pricing model to a skeptical Seed VC"
                      value={objective}
                      onChange={(e) => setObjective(e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <span className="ws-label">3. Choose Difficulty</span>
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
                      4. Optional Reference Material (Resume, Pitch Deck Notes, Code, Thesis Abstract)
                    </label>
                    <textarea
                      id="cru-ctx"
                      className="ws-textarea"
                      rows={4}
                      placeholder="Paste context you want the counterparty to grill you on..."
                      value={contextText}
                      onChange={(e) => setContextText(e.target.value)}
                    />
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button
                      type="submit"
                      className="ws-btn ws-btn-primary"
                      disabled={starting || objective.trim().length < 5}
                    >
                      {starting ? "Starting Live Practice..." : "Start Practice"}
                    </button>
                  </div>
                </form>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  {/* Persona Header */}
                  <div className="ws-panel" style={{ padding: 16, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
                    <div>
                      <span style={{ fontSize: 11, textTransform: "uppercase", color: "#06b6d4", fontWeight: 600 }}>
                        {active.categoryLabel} • {active.difficulty}
                      </span>
                      <h2 style={{ margin: "4px 0 2px", fontSize: 17 }}>
                        {active.personaName} — {active.personaRole}
                      </h2>
                      <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
                        {active.personaBrief}
                      </p>
                    </div>
                    {active.status === "active" ? (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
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
                          {voiceOutputEnabled ? "Voice Output: On" : "Voice Output: Off"}
                        </button>
                        <button
                          type="button"
                          className="ws-btn ws-btn-primary"
                          disabled={completing || userTurnCount === 0}
                          onClick={handleComplete}
                        >
                          {completing ? "Evaluating..." : "End & Get Feedback"}
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {/* Conversation Stream */}
                  <div className="ws-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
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

                    {active.status === "active" ? (
                      <form onSubmit={handleSendTurn} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <textarea
                          className="ws-textarea"
                          style={{ flex: "1 1 300px" }}
                          rows={3}
                          placeholder="Respond in character..."
                          value={replyInput}
                          onChange={(e) => setReplyInput(e.target.value)}
                          required
                        />
                        <div style={{ display: "flex", gap: 8, alignSelf: "flex-end" }}>
                          {voiceInputSupported ? (
                            <button
                              type="button"
                              className={`ws-btn ${isListening ? "ws-btn-primary" : ""}`}
                              onClick={toggleListening}
                              aria-pressed={isListening}
                            >
                              {isListening ? "Stop Mic" : "Speak"}
                            </button>
                          ) : null}
                          <button
                            type="submit"
                            className="ws-btn ws-btn-primary"
                            disabled={sendingTurn || !replyInput.trim()}
                          >
                            {sendingTurn ? "Responding..." : "Send Response"}
                          </button>
                        </div>
                      </form>
                    ) : null}
                  </div>

                  {/* Post-Session Feedback */}
                  {active.feedback ? (
                    <div className="ws-panel" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
                        <div className="la-score-ring">{active.feedback.overallScore}</div>
                        <div style={{ flex: 1, minWidth: 220 }}>
                          <h3 style={{ margin: "0 0 4px", fontSize: 16 }}>Performance Evaluation</h3>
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
                          <strong style={{ fontSize: 13 }}>Recommended Next Simulation</strong>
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
                              Launch Next Simulation
                            </button>
                            <Link href={`/mental-model?fromCrucible=${active.id}`} className="ws-btn ws-btn-sm">
                              Study Weak Concepts
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            {/* Right Sidebar: Simulation History */}
            <aside className="ws-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Past Simulations</h3>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{sessions.length}</span>
              </div>

              {loadingList ? (
                <LoadingBlock rows={3} />
              ) : sessions.length === 0 ? (
                <EmptyState
                  title="No simulations yet"
                  description="Pick a scenario and test your clarity under realistic pressure."
                />
              ) : (
                sessions.map((s) => (
                  <div
                    key={s.id}
                    className={`la-node-card ${active?.id === s.id ? "is-selected" : ""}`}
                    onClick={() => {
                      void openSession(s.id);
                      router.replace(`/crucible?id=${s.id}`);
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: 13 }}>{s.categoryLabel}</strong>
                      <button
                        type="button"
                        aria-label={`Delete ${s.categoryLabel}`}
                        className="ws-btn ws-btn-sm"
                        style={{ padding: "2px 6px", fontSize: 11 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(s);
                        }}
                      >
                        ×
                      </button>
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                      {s.objective.length > 64 ? `${s.objective.slice(0, 62)}…` : s.objective}
                    </div>
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 4 }}>
                      {s.feedback ? `Score ${s.feedback.overallScore}/100` : "In Progress"} •{" "}
                      {formatRelativeDate(s.updatedAt)}
                    </div>
                  </div>
                ))
              )}
            </aside>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Simulation?"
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
