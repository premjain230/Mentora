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
import {
  IconHuman,
  IconMic,
  IconPanelLeft,
  IconPlus,
  IconQuestion,
  IconSearch,
  IconSend,
  IconStructure,
  IconVolume,
  LivePracticeOrbSvg,
} from "./WorkspaceSvgs";
import { IconCheck, IconShare, IconX } from "./SocialSvgs";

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

function ratingTone(verdict?: string, score?: number) {
  if (verdict === "strong" || (score !== undefined && score >= 78)) {
    return { label: "Strong", color: "#10b981", bg: "rgba(16, 185, 129, 0.1)", border: "rgba(16, 185, 129, 0.35)" };
  }
  if (verdict === "weak" || (score !== undefined && score < 55)) {
    return { label: "Needs Work", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.1)", border: "rgba(245, 158, 11, 0.35)" };
  }
  return { label: "Solid", color: "#06b6d4", bg: "rgba(6, 182, 212, 0.1)", border: "rgba(6, 182, 212, 0.35)" };
}

export function CrucibleView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [sessions, setSessions] = useState<CrucibleSession[]>([]);
  const [active, setActive] = useState<CrucibleSession | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState("");
  const [scenarioQuery, setScenarioQuery] = useState("");

  // Setup state
  const [showSetup, setShowSetup] = useState(true);
  const [category, setCategory] = useState<CrucibleCategory>("investor_pitch");
  const [difficulty, setDifficulty] = useState<CrucibleDifficulty>("realistic");
  const [objective, setObjective] = useState("");
  const [contextText, setContextText] = useState("");
  const [mentalModelId, setMentalModelId] = useState<string | null>(null);
  const [actionDigestId, setActionDigestId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // Chat-style conversation state
  const [replyInput, setReplyInput] = useState("");
  const [sendingTurn, setSendingTurn] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedResult, setCopiedResult] = useState(false);
  const [friendsList, setFriendsList] = useState<Array<{ uid: string; username: string | null; displayName: string }>>([]);
  const [sharingToUid, setSharingToUid] = useState<string | null>(null);
  const [sharedDone, setSharedDone] = useState<string | null>(null);
  const [railOpen, setRailOpen] = useState(false);
  const [railSearch, setRailSearch] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth > 860) {
      setRailOpen(true);
    }
  }, []);

  // Voice mode state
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
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const naturalVoice =
        voices.find((v) => /natural|neural|google.*english|aria|jenny|sonia|neerja/i.test(v.name) && /^en/i.test(v.lang)) ||
        voices.find((v) => /online/i.test(v.name) && /^en/i.test(v.lang)) ||
        voices.find((v) => /^en-(IN|US|GB)/i.test(v.lang));
      if (naturalVoice) utter.voice = naturalVoice;
      utter.rate = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore TTS errors
    }
  }, [active, voiceOutputEnabled]);

  useEffect(() => {
    if (active && !showSetup) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [active?.turns?.length, active?.feedback, showSetup, active]);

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

  const filteredSessions = useMemo(() => {
    const q = railSearch.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.categoryLabel.toLowerCase().includes(q) ||
        s.objective.toLowerCase().includes(q) ||
        s.personaName.toLowerCase().includes(q)
    );
  }, [sessions, railSearch]);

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
      setError(err?.message || "Failed to start Live Practice.");
    } finally {
      setStarting(false);
    }
  };

  const submitTurn = async () => {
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

  const handleSendTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitTurn();
  };

  const handleComplete = async () => {
    if (!active || completing) return;
    setCompleting(true);
    setError("");
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const res = await workspaceRequest<{ session: CrucibleSession }>("crucible", {
        method: "POST",
        body: { action: "complete", sessionId: active.id, timezone },
      });
      setActive(res.session);
      setSessions((prev) => prev.map((s) => (s.id === res.session.id ? res.session : s)));
    } catch (err: any) {
      setError(err?.message || "Failed to complete session.");
    } finally {
      setCompleting(false);
    }
  };

  const openShareResult = async () => {
    setShareOpen(true);
    setSharedDone(null);
    try {
      const res = await workspaceRequest<{ friends: Array<{ uid: string; username: string | null; displayName: string }> }>(
        "social?action=overview"
      );
      setFriendsList(res.friends || []);
    } catch {
      setFriendsList([]);
    }
  };

  const handleShareToFriend = async (friendUid: string, friendName: string) => {
    if (!active || sharingToUid) return;
    setSharingToUid(friendUid);
    try {
      const convRes = await workspaceRequest<{ conversation: { id: string } }>("messages", {
        method: "POST",
        body: { action: "open_conversation", friendUid },
      });
      await workspaceRequest("messages", {
        method: "POST",
        body: {
          action: "send_message",
          conversationId: convRes.conversation.id,
          type: "live_practice_score",
          sessionId: active.id,
        },
      });
      setSharedDone(`Shared with ${friendName}`);
    } catch (err: any) {
      setError(err?.message || "Could not share result.");
    } finally {
      setSharingToUid(null);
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
      setError(err?.message || "Failed to delete session.");
    } finally {
      setDeleting(false);
    }
  };

  const userTurns = active ? active.turns.filter((t) => t.role === "user") : [];
  const ratedTurns = userTurns.filter((t) => typeof t.turnRating?.score === "number");
  const avgScore = ratedTurns.length
    ? Math.round(ratedTurns.reduce((sum, t) => sum + (t.turnRating?.score || 0), 0) / ratedTurns.length)
    : null;

  const humanModal = humanModalOpen ? (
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
  ) : null;

  /* ── ACTIVE / COMPLETED SESSION: Reference-Inspired Two-Pane Live Practice Workspace ── */
  if (active && !showSetup) {
    const insertStarter = (text: string) => {
      setReplyInput((prev) => (prev.trim() ? `${prev.trim()}\n${text}` : text));
      setTimeout(() => composerRef.current?.focus(), 20);
    };

    return (
      <div className="ws-shell la-lp-shell">
        {railOpen ? (
          <button
            type="button"
            className="la-lp-rail-scrim"
            aria-label="Close sessions sidebar"
            onClick={() => setRailOpen(false)}
          />
        ) : null}

        {/* Left Session Rail */}
        <aside className={`la-lp-rail ${railOpen ? "is-open" : "is-collapsed"}`} aria-label="Practice sessions">
          <div className="la-lp-rail-top">
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <button
                type="button"
                className="ws-btn ws-btn-sm la-lp-new-btn"
                style={{ flex: 1 }}
                onClick={() => {
                  setShowSetup(true);
                  setActive(null);
                  router.replace("/crucible");
                }}
              >
                <IconPlus size={14} />
                <span>New Practice</span>
              </button>
              <button
                type="button"
                className="ws-btn ws-btn-sm la-lp-rail-close"
                aria-label="Close sessions sidebar"
                onClick={() => setRailOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="la-lp-rail-search">
              <IconSearch size={13} />
              <input
                type="text"
                placeholder="Search sessions..."
                value={railSearch}
                onChange={(e) => setRailSearch(e.target.value)}
                aria-label="Search practice sessions"
              />
            </div>
          </div>

          <div className="la-lp-rail-label">All Sessions ({filteredSessions.length})</div>

          <div className="la-lp-rail-list">
            {filteredSessions.map((s) => {
              const isCurrent = s.id === active.id;
              return (
                <div
                  key={s.id}
                  role="button"
                  tabIndex={0}
                  className={`la-lp-rail-item ${isCurrent ? "is-active" : ""}`}
                  onClick={() => {
                    void openSession(s.id);
                    router.replace(`/crucible?id=${s.id}`);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      void openSession(s.id);
                      router.replace(`/crucible?id=${s.id}`);
                    }
                  }}
                >
                  <span className={`la-lp-rail-dot ${isCurrent ? "is-active" : ""}`} aria-hidden="true" />
                  <div className="la-lp-rail-meta">
                    <div className="la-lp-rail-title">{s.categoryLabel}</div>
                    <div className="la-lp-rail-sub">
                      {s.objective.length > 36 ? `${s.objective.slice(0, 34)}…` : s.objective}
                    </div>
                  </div>
                  {s.feedback ? (
                    <span className="la-lp-rail-score">{s.feedback.overallScore}</span>
                  ) : null}
                  <button
                    type="button"
                    aria-label={`Delete ${s.categoryLabel}`}
                    className="la-lp-rail-del"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(s);
                    }}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>

          <div className="la-lp-rail-footer">
            <div className="la-lp-rail-persona">
              <span className="la-lp-persona-badge">{active.personaName.charAt(0).toUpperCase()}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {active.personaName}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "capitalize" }}>
                  {active.difficulty} mode
                </div>
              </div>
            </div>
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              style={{ width: "100%", justifyContent: "center" }}
              onClick={() => setHumanModalOpen(true)}
            >
              <IconHuman size={14} />
              <span>Talk to a Human</span>
            </button>
          </div>
        </aside>

        {/* Main Practice Canvas */}
        <div className="la-lp-canvas">
          <div className="la-lp-ambient" aria-hidden="true" />

          {/* Slim Top Bar */}
          <header className="la-lp-topbar">
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <button
                type="button"
                className="ws-btn ws-btn-sm la-lp-rail-toggle"
                onClick={() => setRailOpen((v) => !v)}
                aria-label={railOpen ? "Hide sessions sidebar" : "Show sessions sidebar"}
                title={railOpen ? "Hide sessions" : "Show sessions"}
              >
                <IconPanelLeft size={14} />
              </button>
              <nav className="ws-breadcrumb" aria-label="Breadcrumb">
                <Link href="/crucible" onClick={(e) => { e.preventDefault(); setShowSetup(true); setActive(null); router.replace("/crucible"); }}>
                  Live Practice
                </Link>
                <span aria-hidden="true">/</span>
                <span className="ws-breadcrumb-current">{active.personaName}</span>
              </nav>
            </div>

            <div className="la-lp-topbar-actions">
              {avgScore !== null ? (
                <span
                  className="ws-pill ws-pill-accent"
                  title="Average AI rating across your responses in this session"
                >
                  {avgScore}/100
                </span>
              ) : null}
              <button
                type="button"
                className={`ws-btn ws-btn-sm la-icon-action-btn ${voiceOutputEnabled ? "ws-btn-primary" : ""}`}
                onClick={() => {
                  const next = !voiceOutputEnabled;
                  setVoiceOutputEnabled(next);
                  if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                    window.speechSynthesis.cancel();
                  }
                }}
                aria-label={voiceOutputEnabled ? "Mute AI voice" : "Read AI responses aloud"}
                title={voiceOutputEnabled ? "Mute AI voice" : "Read AI responses aloud"}
              >
                <IconVolume size={14} muted={!voiceOutputEnabled} />
                <span className="ws-btn-label">{voiceOutputEnabled ? "Audio On" : "Audio"}</span>
              </button>
              {active.status === "active" ? (
                <button
                  type="button"
                  className="ws-btn ws-btn-sm ws-btn-primary la-icon-action-btn"
                  disabled={completing || userTurns.length === 0}
                  aria-label="End & Get Feedback"
                  title="End & Get Feedback"
                  onClick={handleComplete}
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="M3.5 8.5l3 3 6-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="ws-btn-label">{completing ? "Evaluating..." : "End & Get Feedback"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="ws-btn ws-btn-sm ws-btn-primary la-icon-action-btn"
                  aria-label="New Session"
                  title="New Session"
                  onClick={() => {
                    setShowSetup(true);
                    setActive(null);
                    router.replace("/crucible");
                  }}
                >
                  <IconPlus size={14} />
                  <span className="ws-btn-label">New Session</span>
                </button>
              )}
            </div>
          </header>

          {/* Scrollable Stream */}
          <div className="ws-scroll la-lp-stream">
            <div className="ws-container ws-container--narrow la-lp-stream-inner">
              {/* Centered Orb + Session Hero */}
              <div className={`la-lp-hero ${userTurns.length > 0 ? "is-compact" : ""}`}>
                <LivePracticeOrbSvg
                  active={sendingTurn || isListening}
                  size={userTurns.length > 0 ? 40 : 56}
                />
                <div className="la-lp-hero-eyebrow">
                  {active.categoryLabel} · {active.difficulty} · Turn {Math.max(1, userTurns.length + 1)}
                </div>
                <h1 className="la-lp-hero-title">
                  {active.personaName} <span className="la-lp-hero-role">· {active.personaRole}</span>
                </h1>
                <p className="la-lp-hero-obj">{active.objective}</p>
              </div>

              {error ? <ErrorBanner message={error} /> : null}

              {/* Turns */}
              <div className="la-lp-turns">
                {active.turns.map((t) => {
                  if (t.role === "ai") {
                    return (
                      <div key={t.id} className="la-lp-turn-ai">
                        <div className="la-lp-avatar-ai" aria-hidden="true">
                          {active.personaName.charAt(0).toUpperCase()}
                        </div>
                        <div className="ws-panel la-lp-bubble-ai">
                          <div className="la-lp-bubble-meta">
                            <strong>{active.personaName}</strong>
                            {t.challengeTag ? (
                              <span className="ws-pill ws-pill-accent" style={{ fontSize: 10.5, padding: "1px 7px" }}>
                                {t.challengeTag}
                              </span>
                            ) : null}
                          </div>
                          <div className="la-lp-bubble-text">{t.content}</div>
                        </div>
                      </div>
                    );
                  }

                  const tone = t.turnRating ? ratingTone(t.turnRating.verdict, t.turnRating.score) : null;
                  return (
                    <div key={t.id} className="la-lp-turn-user">
                      <div className="la-lp-bubble-user">{t.content}</div>
                      {t.turnRating && tone ? (
                        <div
                          className="la-lp-rating-chip"
                          style={{
                            background: tone.bg,
                            borderColor: tone.border,
                          }}
                        >
                          <strong style={{ color: tone.color }}>
                            {t.turnRating.score}/100 · {tone.label}
                          </strong>
                          <span>{t.turnRating.note}</span>
                        </div>
                      ) : null}
                    </div>
                  );
                })}

                {sendingTurn ? (
                  <div className="la-lp-thinking">
                    <span className="la-lp-thinking-dot" />
                    <span>{active.personaName} is thinking and rating your response...</span>
                  </div>
                ) : null}
              </div>

              {/* Completed Debrief Inline */}
              {active.feedback ? (
                <div className="ws-panel la-lp-debrief">
                  {/* Result Header Bar with top-left Close (X) and Share with Friends */}
                  <div className="la-lp-result-bar">
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm ws-btn-ghost"
                        aria-label="Close result and return to Live Practice"
                        title="Return to Live Practice"
                        onClick={() => {
                          setActive(null);
                          setShowSetup(true);
                        }}
                      >
                        <IconX size={16} />
                      </button>
                      <div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                          {active.categoryLabel} · {active.difficulty} · Completed {formatRelativeDate(active.updatedAt)}
                        </div>
                        <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                          {active.objective}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm ws-btn-primary"
                        onClick={openShareResult}
                      >
                        <IconShare size={14} />
                        <span>Share with Friends</span>
                      </button>
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm"
                        onClick={async () => {
                          if (!active?.feedback) return;
                          const origin =
                            typeof window !== "undefined" ? window.location.origin : "https://www.learningallied.world";
                          const text = `I scored ${active.feedback.overallScore}/100 in ${active.categoryLabel} on Learning Allied! Try Live Practice: ${origin}/crucible`;
                          try {
                            await navigator.clipboard.writeText(text);
                            setCopiedResult(true);
                            setTimeout(() => setCopiedResult(false), 2500);
                          } catch {}
                        }}
                      >
                        <span>{copiedResult ? "Copied!" : "Copy Result"}</span>
                      </button>
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm"
                        onClick={() => {
                          setActive(null);
                          setShowSetup(true);
                        }}
                      >
                        Return to Live Practice
                      </button>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
                    <div className="la-score-ring">{active.feedback.overallScore}</div>
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <h3 style={{ margin: "0 0 4px", fontSize: 16 }}>Final Session Evaluation</h3>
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
                          <span style={{ color: "var(--accent-strong)" }}>{metric.score}/100</span>
                        </div>
                        <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                          {metric.notes}
                        </p>
                      </div>
                    ))}
                    <div className="ws-panel" style={{ padding: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 600 }}>
                        <span>Confidence Indicators</span>
                        <span style={{ color: "var(--accent-strong)", textTransform: "uppercase" }}>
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

              <div ref={bottomRef} />
            </div>
          </div>

          {/* Floating Rounded Composer + 3 Tactical Cards */}
          {active.status === "active" ? (
            <div className="la-lp-composer-dock">
              <form
                onSubmit={handleSendTurn}
                className="ws-container ws-container--narrow la-lp-composer-form"
              >
                <div className="la-lp-composer-card">
                  <textarea
                    ref={composerRef}
                    className="ws-textarea la-lp-textarea"
                    rows={2}
                    placeholder={`Reply to ${active.personaName}... (Enter to send, Shift+Enter for new line)`}
                    value={replyInput}
                    onChange={(e) => setReplyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void submitTurn();
                      }
                    }}
                  />
                  <div className="la-lp-composer-bar">
                    <div className="la-lp-composer-left">
                      <span className="la-lp-mode-pill">
                        {active.difficulty} · Auto-rated
                      </span>
                    </div>
                    <div className="la-lp-composer-right">
                      {voiceInputSupported ? (
                        <button
                          type="button"
                          className={`la-lp-icon-btn ${isListening ? "is-recording" : ""}`}
                          onClick={toggleListening}
                          aria-label={isListening ? "Stop voice input" : "Speak response"}
                          title={isListening ? "Stop Mic" : "Speak (Mic)"}
                        >
                          <IconMic size={15} active={isListening} />
                        </button>
                      ) : null}
                      <button
                        type="submit"
                        className="la-lp-send-btn"
                        disabled={sendingTurn || !replyInput.trim()}
                        aria-label="Send reply"
                        title="Send reply"
                      >
                        <IconSend size={15} />
                      </button>
                    </div>
                  </div>
                </div>

                {userTurns.length < 2 ? (
                  <div className="la-lp-tactical-row">
                    <button
                      type="button"
                      className="la-lp-tactical-card"
                      onClick={() =>
                        insertStarter("Point: \nEvidence / Metric: \nTradeoff & Mitigation: ")
                      }
                    >
                      <IconStructure size={15} />
                      <div>
                        <strong>Structure Response</strong>
                        <span>Insert Point · Evidence · Tradeoff frame</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="la-lp-tactical-card"
                      onClick={() =>
                        insertStarter("Before I answer, which constraint or metric matters most here?")
                      }
                    >
                      <IconQuestion size={15} />
                      <div>
                        <strong>Ask Clarification</strong>
                        <span>Probe the counterparty&apos;s key constraint</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="la-lp-tactical-card"
                      onClick={() => setHumanModalOpen(true)}
                    >
                      <IconHuman size={15} />
                      <div>
                        <strong>Talk to a Human</strong>
                        <span>Switch to direct mentor feedback</span>
                      </div>
                    </button>
                  </div>
                ) : null}
              </form>
            </div>
          ) : null}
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

        {humanModal}
      </div>
    );
  }

  /* ── SETUP / LOBBY VIEW (Before Session Starts) ── */
  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Workspace", href: "/home" },
          { label: "Live Practice" },
        ]}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "nowrap", alignItems: "center" }}>
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              aria-label="Talk to a Human"
              title="Talk to a Human"
              onClick={() => setHumanModalOpen(true)}
            >
              <IconHuman size={14} />
              <span className="ws-btn-label">Talk to a Human</span>
            </button>
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container">
          <div className="ws-page-head" style={{ marginBottom: 16 }}>
            <div>
              <h1 className="ws-page-title">
                Live Practice <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>· Practice before it matters.</span>
              </h1>
              <p className="ws-page-subtitle">
                Start a realistic AI roleplay chat with automatic per-turn ratings, or talk directly with a human mentor.
              </p>
            </div>
          </div>

          {error ? <ErrorBanner message={error} /> : null}

          <div className="la-suite-grid">
            {/* Main Setup Card */}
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
                  <strong>{mentalModelId ? "Mental Model Builder" : "Action Digest"}</strong>.
                </div>
              ) : null}

              <div>
                <span className="ws-label">1. Choose Scenario</span>
                <input
                  className="ws-input"
                  style={{ marginBottom: 10 }}
                  placeholder="Search scenarios..."
                  value={scenarioQuery}
                  onChange={(e) => setScenarioQuery(e.target.value)}
                />
                <div className="la-split-2">
                  {filteredCategories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`la-node-card ${category === c.id ? "is-selected" : ""}`}
                      onClick={() => setCategory(c.id)}
                    >
                      <strong style={{ fontSize: 13 }}>{c.label}</strong>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 2 }}>{c.hint}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => {
                    setCategory("technical_interview");
                    setDifficulty("realistic");
                    setObjective("Live Bug-Hunt: diagnose a production API latency spike & N+1 SQL query bug under a senior engineer's questioning");
                    setContextText("A Node.js endpoint jumped from 120ms to 4.2s p95 after a recent deploy. Walk through your first hypothesis, logs/metrics you'd inspect, root cause isolation, and safe rollback/fix.");
                  }}
                >
                  🐛 Live Bug-Hunt Preset
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => {
                    setCategory("technical_interview");
                    setDifficulty("realistic");
                    setObjective("Defend my Code Studio project architecture, tradeoffs, and edge cases to earn a Defended Live badge");
                    setContextText("Ask me why I chose this stack/data model, what breaks at 10x traffic, how I handled error states, and how I would test it.");
                  }}
                >
                  ✓ Defend My Project Live
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => {
                    setCategory("negotiation");
                    setDifficulty("realistic");
                    setObjective("Ask for a raise or better offer calmly with concrete proof of impact");
                    setContextText("Role-play a budget-conscious manager. Push back gently on timing and budget so I practice defending my value without sounding defensive.");
                  }}
                >
                  💰 Asking for a Raise
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => {
                    setCategory("client_meeting");
                    setDifficulty("realistic");
                    setObjective("Push back on an unrealistic deadline without losing trust");
                    setContextText("Role-play a stressed stakeholder asking for a 2-week feature in 3 days. Help me practice offering scope tradeoffs clearly.");
                  }}
                >
                  ⏳ Push Back on Deadline
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => {
                    setCategory("communication");
                    setDifficulty("realistic");
                    setObjective("Give honest, kind feedback to a teammate who missed expectations");
                    setContextText("Role-play a teammate who feels defensive at first. Test my ability to stay empathetic, specific, and solution-focused.");
                  }}
                >
                  💬 Honest Feedback
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => {
                    setCategory("job_interview");
                    setDifficulty("realistic");
                    setObjective("Say 'I don't know' with confidence and reason through the problem live");
                    setContextText("Ask me an unfamiliar deep question and evaluate how calmly I admit what I don't know, state my assumptions, and think from first principles.");
                  }}
                >
                  🧭 Say &quot;I Don&apos;t Know&quot; Well
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => {
                    setCategory("communication");
                    setDifficulty("supportive");
                    setObjective("Live Post-Mortem: replay a past meeting or interview that went badly and redo the turning point");
                    setContextText("I'll paste what happened and where I lost momentum. Help me replay just that 2-minute turning point with a calmer, sharper response.");
                  }}
                >
                  🔁 Replay a Bad Call
                </button>
              </div>

              <div>
                <label className="ws-label" htmlFor="cru-obj">2. Your Objective</label>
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
                <span className="ws-label">3. Counterparty Intensity</span>
                <div className="la-split-3">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className={`la-node-card ${difficulty === d.id ? "is-selected" : ""}`}
                      onClick={() => setDifficulty(d.id)}
                    >
                      <strong style={{ fontSize: 13 }}>{d.label}</strong>
                      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>{d.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <details style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "10px 12px" }}>
                <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)" }}>
                  Optional: Add Resume, Pitch Notes, Code, or Thesis Abstract
                </summary>
                <div style={{ marginTop: 10 }}>
                  <textarea
                    id="cru-ctx"
                    className="ws-textarea"
                    rows={4}
                    placeholder="Paste context you want the counterparty to challenge you on..."
                    value={contextText}
                    onChange={(e) => setContextText(e.target.value)}
                  />
                </div>
              </details>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <button type="button" className="ws-btn ws-btn-sm" onClick={() => setHumanModalOpen(true)}>
                  Talk to a Human Instead
                </button>
                <button
                  type="submit"
                  className="ws-btn ws-btn-primary"
                  disabled={starting || objective.trim().length < 5}
                >
                  {starting ? "Starting Live Practice..." : "Start Live Practice Chat →"}
                </button>
              </div>
            </form>

            {/* Right Sidebar: Talk to Human + Past Sessions */}
            <aside style={{ display: "flex", flexDirection: "column", gap: 14 }}>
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
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 300, overflowY: "auto" }}>
                    {sessions.map((s) => (
                      <div
                        key={s.id}
                        className="la-node-card"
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
                        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                          {s.objective.length > 60 ? `${s.objective.slice(0, 58)}…` : s.objective}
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

      {humanModal}

      {shareOpen && active?.feedback ? (
        <div className="la-modal-backdrop" onClick={() => setShareOpen(false)}>
          <div className="ws-panel la-modal" onClick={(e) => e.stopPropagation()}>
            <div className="la-modal-head">
              <h3>Share Live Practice Result</h3>
              <button type="button" className="ws-btn ws-btn-sm ws-btn-ghost" onClick={() => setShareOpen(false)}>
                <IconX size={15} />
              </button>
            </div>
            <div className="la-modal-body">
              <div className="ws-panel" style={{ padding: 12, marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong>{active.categoryLabel}</strong>
                  <span className="ws-pill ws-pill-accent">{active.feedback.overallScore}/100</span>
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                  {active.feedback.overallAssessment}
                </p>
              </div>

              {sharedDone ? (
                <div className="la-notice is-ok" style={{ marginBottom: 12 }}>
                  <IconCheck size={14} /> {sharedDone}
                </div>
              ) : null}

              {friendsList.length === 0 ? (
                <p style={{ fontSize: 13, color: "var(--text-muted)", margin: 0 }}>
                  Add friends in the Friends tab to share your Live Practice results.
                </p>
              ) : (
                <div className="la-share-list">
                  {friendsList.map((f) => (
                    <button
                      key={f.uid}
                      type="button"
                      className="ws-panel la-share-option"
                      disabled={sharingToUid === f.uid}
                      onClick={() => handleShareToFriend(f.uid, f.displayName)}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong>{f.displayName}</strong>
                        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                          {sharingToUid === f.uid ? "Sending…" : "Send →"}
                        </span>
                      </div>
                      {f.username ? (
                        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>@{f.username}</span>
                      ) : null}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
