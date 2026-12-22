"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { workspaceRequest } from "@/lib/workspace/client";
import type { MentalModelSession } from "@/lib/workspace/types";
import { MentalModelDiagram } from "./MentalModelDiagram";
import { MarkdownView } from "./MarkdownView";
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";
import { IconLivePractice, IconPlus, IconUpload } from "./WorkspaceSvgs";

type ActiveTab = "overview" | "concepts" | "socratic" | "whatif" | "followup";

const SOURCE_KINDS: { id: string; label: string }[] = [
  { id: "text", label: "Text / Notes" },
  { id: "code", label: "Code" },
  { id: "research", label: "Research Paper / Article" },
  { id: "business_plan", label: "Business Plan" },
  { id: "document", label: "Document" },
];

export function MentalModelView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [sessions, setSessions] = useState<MentalModelSession[]>([]);
  const [active, setActive] = useState<MentalModelSession | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Create form
  const [showBuilder, setShowBuilder] = useState(true);
  const [titleInput, setTitleInput] = useState("");
  const [sourceKind, setSourceKind] = useState("text");
  const [focusHint, setFocusHint] = useState("");
  const [materialInput, setMaterialInput] = useState("");

  // Workspace tabs
  const [tab, setTab] = useState<ActiveTab>("overview");
  const [socraticDrafts, setSocraticDrafts] = useState<Record<string, string>>({});
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [submittingQ, setSubmittingQ] = useState<string | null>(null);

  // What-If
  const [whatIfInput, setWhatIfInput] = useState("");
  const [runningWhatIf, setRunningWhatIf] = useState(false);
  const [highlightedNodes, setHighlightedNodes] = useState<string[]>([]);

  // Followup
  const [followupInput, setFollowupInput] = useState("");
  const [askingFollowup, setAskingFollowup] = useState(false);

  // Library save & Delete
  const [savingLibrary, setSavingLibrary] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MentalModelSession | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await workspaceRequest<{ sessions: MentalModelSession[] }>("mental-model");
      setSessions(res.sessions || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load mental models.");
    } finally {
      setLoadingList(false);
    }
  }, []);

  const openSession = useCallback(async (id: string) => {
    setError("");
    try {
      const res = await workspaceRequest<{ session: MentalModelSession }>("mental-model", {
        query: { id },
      });
      setActive(res.session);
      setShowBuilder(false);
      setHighlightedNodes(res.session.whatIfExplorations?.[0]?.affectedNodeIds || []);
    } catch (err: any) {
      setError(err?.message || "Could not load mental model.");
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  // Handle deep-links: ?id=, ?fromDigest=, ?fromLibrary=, ?fromCrucible=
  useEffect(() => {
    const id = searchParams?.get("id");
    const fromDigest = searchParams?.get("fromDigest");
    const fromLibrary = searchParams?.get("fromLibrary");
    const fromCrucible = searchParams?.get("fromCrucible");

    if (id) {
      void openSession(id);
      return;
    }

    if (fromDigest || fromLibrary || fromCrucible) {
      let cancelled = false;
      (async () => {
        setAnalyzing(true);
        setError("");
        try {
          const res = await workspaceRequest<{ session: MentalModelSession }>("mental-model", {
            method: "POST",
            body: {
              action: "analyze",
              actionDigestId: fromDigest || undefined,
              libraryResourceId: fromLibrary || undefined,
              crucibleSessionId: fromCrucible || undefined,
            },
          });
          if (!cancelled) {
            setActive(res.session);
            setShowBuilder(false);
            setSessions((prev) => [res.session, ...prev.filter((s) => s.id !== res.session.id)]);
            router.replace(`/mental-model?id=${res.session.id}`);
          }
        } catch (err: any) {
          if (!cancelled) setError(err?.message || "Failed to import material into Mental Model Builder.");
        } finally {
          if (!cancelled) setAnalyzing(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }
  }, [searchParams, openSession, router]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const isBinaryDoc = /\.(pdf|docx)$/i.test(file.name);
      let text = "";
      if (isBinaryDoc) {
        if (file.size > 5 * 1024 * 1024) {
          setError("PDF/DOCX upload limit is 5 MB.");
          return;
        }
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = "";
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const base64 = btoa(bin);
        const res = await workspaceRequest<{ text: string }>("mental-model", {
          method: "POST",
          body: { action: "extract_document", fileName: file.name, base64 },
        });
        text = res.text || "";
      } else {
        text = await file.text();
      }
      if (!text || text.trim().length < 20) {
        setError("Could not read sufficient text from this file. For scanned PDFs, paste the text directly.");
        return;
      }
      setMaterialInput(text.slice(0, 35000));
      if (!titleInput) setTitleInput(file.name.replace(/\.[^.]+$/, ""));
      if (/\.(js|ts|tsx|py|sql|html|css|json)$/i.test(file.name)) {
        setSourceKind("code");
      } else {
        setSourceKind("document");
      }
    } catch (err: any) {
      setError(err?.message || "Failed to read file. Please upload a supported document or paste content directly.");
    } finally {
      e.target.value = "";
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (analyzing) return;
    setError("");
    setAnalyzing(true);
    try {
      const res = await workspaceRequest<{ session: MentalModelSession }>("mental-model", {
        method: "POST",
        body: {
          action: "analyze",
          title: titleInput.trim() || undefined,
          sourceKind,
          focus: focusHint.trim() || undefined,
          material: materialInput.trim(),
        },
      });
      setActive(res.session);
      setShowBuilder(false);
      setTab("overview");
      setSessions((prev) => [res.session, ...prev.filter((s) => s.id !== res.session.id)]);
      router.replace(`/mental-model?id=${res.session.id}`);
    } catch (err: any) {
      setError(err?.message || "Analysis failed. Please try again.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSocraticSubmit = async (questionId: string) => {
    if (!active || submittingQ) return;
    const answer = (socraticDrafts[questionId] || "").trim();
    if (!answer) return;
    setSubmittingQ(questionId);
    setError("");
    try {
      const res = await workspaceRequest<{ session: MentalModelSession }>("mental-model", {
        method: "POST",
        body: {
          action: "answer_socratic",
          sessionId: active.id,
          questionId,
          answer,
        },
      });
      setActive(res.session);
    } catch (err: any) {
      setError(err?.message || "Failed to evaluate answer.");
    } finally {
      setSubmittingQ(null);
    }
  };

  const handleRunWhatIf = async (scenarioText: string) => {
    if (!active || runningWhatIf || !scenarioText.trim()) return;
    setRunningWhatIf(true);
    setError("");
    try {
      const res = await workspaceRequest<{
        session: MentalModelSession;
        exploration: { affectedNodeIds: string[] };
      }>("mental-model", {
        method: "POST",
        body: {
          action: "what_if",
          sessionId: active.id,
          scenario: scenarioText.trim(),
        },
      });
      setActive(res.session);
      setHighlightedNodes(res.exploration?.affectedNodeIds || []);
      setWhatIfInput("");
    } catch (err: any) {
      setError(err?.message || "Failed to run What-If exploration.");
    } finally {
      setRunningWhatIf(false);
    }
  };

  const handleFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || askingFollowup || !followupInput.trim()) return;
    setAskingFollowup(true);
    setError("");
    try {
      const res = await workspaceRequest<{ session: MentalModelSession }>("mental-model", {
        method: "POST",
        body: {
          action: "ask_followup",
          sessionId: active.id,
          question: followupInput.trim(),
        },
      });
      setActive(res.session);
      setFollowupInput("");
    } catch (err: any) {
      setError(err?.message || "Follow-up request failed.");
    } finally {
      setAskingFollowup(false);
    }
  };

  const handleSaveToLibrary = async () => {
    if (!active || savingLibrary) return;
    setSavingLibrary(true);
    setError("");
    try {
      const res = await workspaceRequest<{ session: MentalModelSession }>("mental-model", {
        method: "POST",
        body: { action: "save_to_library", sessionId: active.id },
      });
      setActive(res.session);
      setNotice("Saved mental model to your Knowledge Library.");
      setTimeout(() => setNotice(""), 3500);
    } catch (err: any) {
      setError(err?.message || "Could not save to Knowledge Library.");
    } finally {
      setSavingLibrary(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await workspaceRequest("mental-model", {
        method: "POST",
        body: { action: "delete", sessionId: deleteTarget.id },
      });
      setSessions((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      if (active?.id === deleteTarget.id) {
        setActive(null);
        setShowBuilder(true);
      }
      setDeleteTarget(null);
    } catch (err: any) {
      setError(err?.message || "Failed to delete mental model.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Workspace", href: "/home" },
          { label: "Mental Model Builder" },
        ]}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "nowrap", alignItems: "center" }}>
            {active ? (
              <>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  aria-label={active.savedLibraryId ? "Sync to Library" : "Save to Library"}
                  title={active.savedLibraryId ? "Sync to Library" : "Save to Library"}
                  onClick={handleSaveToLibrary}
                  disabled={savingLibrary}
                >
                  <IconUpload size={14} />
                  <span className="ws-btn-label">
                    {savingLibrary
                      ? "Saving..."
                      : active.savedLibraryId
                      ? "Sync to Library"
                      : "Save to Library"}
                  </span>
                </button>
                <Link
                  href={`/crucible?fromMentalModel=${active.id}`}
                  className="ws-btn ws-btn-sm ws-btn-primary"
                  aria-label="Practice in Live Practice"
                  title="Practice in Live Practice"
                >
                  <IconLivePractice size={14} />
                  <span className="ws-btn-label">Live Practice</span>
                </Link>
              </>
            ) : null}
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              aria-label="New Analysis"
              title="New Analysis"
              onClick={() => {
                setShowBuilder(true);
                setActive(null);
                router.replace("/mental-model");
              }}
            >
              <IconPlus size={14} />
              <span className="ws-btn-label">New Analysis</span>
            </button>
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container">
          <div className="ws-page-head">
            <div>
              <h1 className="ws-page-title">Mental Model Builder</h1>
              <p className="ws-page-subtitle">
                Turn code, research, business plans, or AI outputs into structured diagrams, Socratic checks, and What-If explorations.
              </p>
            </div>
          </div>

          {error ? <ErrorBanner message={error} /> : null}
          {notice ? (
            <div
              className="ws-panel"
              style={{
                padding: "10px 14px",
                marginBottom: 14,
                borderColor: "rgba(6, 182, 212, 0.45)",
                color: "var(--text-primary)",
                fontSize: 13,
              }}
            >
              {notice}
            </div>
          ) : null}

          <div className="la-suite-grid">
            {/* Main Column */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {analyzing ? (
                <div className="ws-panel" style={{ padding: 24 }}>
                  <p style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 600 }}>
                    Deconstructing material into concepts, dependencies, and interactive diagram...
                  </p>
                  <LoadingBlock rows={4} />
                </div>
              ) : showBuilder || !active ? (
                <form onSubmit={handleAnalyze} className="ws-panel" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
                  <div className="la-split-2">
                    <div>
                      <label className="ws-label" htmlFor="mm-title">Title (optional)</label>
                      <input
                        id="mm-title"
                        className="ws-input"
                        placeholder="e.g. Stripe Webhook Architecture or Seed Pitch Plan"
                        value={titleInput}
                        onChange={(e) => setTitleInput(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="ws-label" htmlFor="mm-kind">Material Type</label>
                      <select
                        id="mm-kind"
                        className="ws-input"
                        value={sourceKind}
                        onChange={(e) => setSourceKind(e.target.value)}
                      >
                        {SOURCE_KINDS.map((k) => (
                          <option key={k.id} value={k.id}>{k.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="ws-label" htmlFor="mm-focus">What do you want to understand deeply? (optional)</label>
                    <input
                      id="mm-focus"
                      className="ws-input"
                      placeholder="e.g. Where could race conditions happen? or Are my unit economics fragile?"
                      value={focusHint}
                      onChange={(e) => setFocusHint(e.target.value)}
                    />
                  </div>

                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, flexWrap: "wrap", gap: 8 }}>
                      <label className="ws-label" htmlFor="mm-material" style={{ margin: 0 }}>
                        Paste Code, Research, Business Plan, or Notes
                      </label>
                      <label className="ws-btn ws-btn-sm" style={{ cursor: "pointer" }}>
                        Upload PDF / DOCX / Code
                        <input
                          type="file"
                          accept=".pdf,.docx,.txt,.md,.markdown,.csv,.json,.js,.ts,.tsx,.py,.html,.css,.sql"
                          onChange={handleFileUpload}
                          style={{ display: "none" }}
                        />
                      </label>
                    </div>
                    <textarea
                      id="mm-material"
                      className="ws-textarea"
                      rows={10}
                      placeholder="Paste any complex material here..."
                      value={materialInput}
                      onChange={(e) => setMaterialInput(e.target.value)}
                      required
                    />
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                    <button
                      type="submit"
                      className="ws-btn ws-btn-primary"
                      disabled={analyzing || materialInput.trim().length < 20}
                    >
                      Build Interactive Mental Model
                    </button>
                  </div>
                </form>
              ) : (
                <div className="ws-panel" style={{ padding: 20 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
                    <div>
                      <span style={{ fontSize: 11, textTransform: "uppercase", color: "#06b6d4", fontWeight: 600 }}>
                        {active.domain} • {active.sourceKind.replace("_", " ")}
                      </span>
                      <h2 style={{ margin: "4px 0 0", fontSize: 19, fontWeight: 650 }}>{active.title}</h2>
                    </div>
                  </div>

                  <div className="la-tab-row" role="tablist">
                    {(
                      [
                        ["overview", "Overview & Diagram"],
                        ["concepts", `Core Concepts (${active.coreConcepts.length})`],
                        ["socratic", `Socratic Check (${active.socraticQuestions.filter((q) => q.solved).length}/${active.socraticQuestions.length})`],
                        ["whatif", `What-If Lab (${active.whatIfExplorations.length})`],
                        ["followup", "Improve Understanding"],
                      ] as [ActiveTab, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={tab === id}
                        className={`la-tab-btn ${tab === id ? "active" : ""}`}
                        onClick={() => setTab(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {tab === "overview" ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                      <div>
                        <h3 style={{ margin: "0 0 6px", fontSize: 14, fontWeight: 600 }}>Summary</h3>
                        <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                          {active.summary}
                        </p>
                      </div>

                      <div>
                        <h3 style={{ margin: "0 0 6px", fontSize: 14, fontWeight: 600 }}>Underlying Logic</h3>
                        <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                          {active.underlyingLogic}
                        </p>
                      </div>

                      <MentalModelDiagram
                        title={active.diagram.title}
                        type={active.diagram.type}
                        nodes={active.diagram.nodes}
                        edges={active.diagram.edges}
                        affectedNodeIds={highlightedNodes}
                      />

                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "10px 14px", borderRadius: 12, background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.28)" }}>
                        <div style={{ fontSize: 12.5 }}>
                          <strong>Break the Diagram:</strong> Pick a core node to fail and predict what cascades first.
                        </div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="ws-btn ws-btn-sm"
                            onClick={() => {
                              const nodes = active.diagram.nodes || [];
                              if (!nodes.length) return;
                              const picked = nodes[Math.floor(Math.random() * nodes.length)];
                              setHighlightedNodes([picked.id]);
                              setNotice(`Failure simulated: "${picked.label}" went down — predict the cascade effect!`);
                            }}
                          >
                            ⚡ Simulate Node Failure
                          </button>
                          <Link
                            href={`/chat?prompt=${encodeURIComponent(
                              `Break my mental model "${active.diagram.title}". Pick 1 critical node (${active.diagram.nodes.map((n) => n.label).slice(0, 6).join(", ")}), break it, and ask me to predict what fails or cascades first. Don't give the answer until I reply.`
                            )}`}
                            className="ws-btn ws-btn-sm ws-btn-primary"
                          >
                            Test Cascade in Chat →
                          </Link>
                        </div>
                      </div>

                      <div className="la-split-2">
                        <div className="ws-panel" style={{ padding: 14 }}>
                          <h4 style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 600 }}>Dependencies &amp; Prerequisites</h4>
                          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                            {active.dependencies.map((d, i) => (
                              <li key={i}>{d}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="ws-panel" style={{ padding: 14 }}>
                          <h4 style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 600 }}>Potential Misunderstandings</h4>
                          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                            {active.misconceptions.map((m, i) => (
                              <li key={i}>{m}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {tab === "concepts" ? (
                    <div className="la-split-2">
                      {active.coreConcepts.map((c) => (
                        <div key={c.id} className="ws-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                            <strong style={{ fontSize: 14 }}>{c.name}</strong>
                            <span style={{ fontSize: 11, color: "#06b6d4", fontWeight: 600 }}>{c.role}</span>
                          </div>
                          <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                            {c.explanation}
                          </p>
                          {c.potentialMisunderstanding ? (
                            <div style={{ fontSize: 12.5, padding: "8px 10px", borderRadius: 8, background: "rgba(245, 158, 11, 0.08)", border: "1px solid rgba(245, 158, 11, 0.25)", color: "var(--text-secondary)" }}>
                              <strong>Watch out:</strong> {c.potentialMisunderstanding}
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {tab === "socratic" ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                      {active.socraticQuestions.map((q, idx) => (
                        <div key={q.id} className="ws-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <span style={{ fontSize: 12, fontWeight: 600, color: "#06b6d4" }}>
                              Question {idx + 1} • {q.targetConcept}
                            </span>
                            <span style={{ fontSize: 11.5, color: q.solved ? "#10b981" : "var(--text-muted)" }}>
                              {q.solved ? "Understood ✓" : `${q.attempts} attempt${q.attempts === 1 ? "" : "s"}`}
                            </span>
                          </div>

                          <p style={{ margin: 0, fontSize: 14, fontWeight: 550 }}>{q.question}</p>

                          <div>
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm"
                              onClick={() => setRevealedHints((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                            >
                              {revealedHints[q.id] ? "Hide Hint" : "Show Hint"}
                            </button>
                            {revealedHints[q.id] ? (
                              <p style={{ margin: "8px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                                Hint: {q.hint}
                              </p>
                            ) : null}
                          </div>

                          <textarea
                            className="ws-textarea"
                            rows={3}
                            placeholder="Explain your reasoning in your own words..."
                            value={socraticDrafts[q.id] ?? q.lastUserAnswer ?? ""}
                            onChange={(e) => setSocraticDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          />

                          <div style={{ display: "flex", justifyContent: "flex-end" }}>
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm ws-btn-primary"
                              disabled={submittingQ === q.id}
                              onClick={() => handleSocraticSubmit(q.id)}
                            >
                              {submittingQ === q.id ? "Checking..." : "Check Understanding"}
                            </button>
                          </div>

                          {q.lastFeedback ? (
                            <div
                              style={{
                                padding: 12,
                                borderRadius: 10,
                                border: `1px solid ${q.lastFeedback.understood ? "rgba(16,185,129,0.4)" : "rgba(245,158,11,0.4)"}`,
                                background: q.lastFeedback.understood ? "rgba(16,185,129,0.06)" : "rgba(245,158,11,0.06)",
                                fontSize: 13,
                                display: "flex",
                                flexDirection: "column",
                                gap: 6,
                              }}
                            >
                              <strong>{q.lastFeedback.understood ? "Strong grasp!" : "Let's refine this:"}</strong>
                              {q.lastFeedback.misunderstanding ? (
                                <span><strong>Gap spotted:</strong> {q.lastFeedback.misunderstanding}</span>
                              ) : null}
                              <span>{q.lastFeedback.explanation}</span>
                              {q.lastFeedback.example ? (
                                <span><strong>Example:</strong> {q.lastFeedback.example}</span>
                              ) : null}
                              {!q.lastFeedback.understood && q.lastFeedback.nextPrompt ? (
                                <span style={{ color: "#06b6d4" }}>{q.lastFeedback.nextPrompt}</span>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {tab === "whatif" ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {active.whatIfPrompts.map((p, i) => (
                          <button
                            key={i}
                            type="button"
                            className="ws-btn ws-btn-sm"
                            disabled={runningWhatIf}
                            onClick={() => handleRunWhatIf(p)}
                          >
                            {p}
                          </button>
                        ))}
                      </div>

                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <input
                          className="ws-input"
                          style={{ flex: "1 1 280px" }}
                          placeholder="Ask a custom What-If (e.g. What if our primary assumption fails?)"
                          value={whatIfInput}
                          onChange={(e) => setWhatIfInput(e.target.value)}
                        />
                        <button
                          type="button"
                          className="ws-btn ws-btn-primary"
                          disabled={runningWhatIf || whatIfInput.trim().length < 5}
                          onClick={() => handleRunWhatIf(whatIfInput)}
                        >
                          {runningWhatIf ? "Simulating..." : "Explore What-If"}
                        </button>
                      </div>

                      {active.whatIfExplorations.map((exp) => (
                        <div
                          key={exp.id}
                          className="ws-panel"
                          style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}
                          onClick={() => setHighlightedNodes(exp.affectedNodeIds || [])}
                        >
                          <strong style={{ fontSize: 14, color: "#f59e0b" }}>{exp.scenario}</strong>
                          <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>
                            {exp.directImpact}
                          </p>
                          {exp.rippleEffects.length ? (
                            <div>
                              <strong style={{ fontSize: 12.5 }}>Ripple Effects:</strong>
                              <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)" }}>
                                {exp.rippleEffects.map((r, i) => <li key={i}>{r}</li>)}
                              </ul>
                            </div>
                          ) : null}
                          {exp.mitigations.length ? (
                            <div>
                              <strong style={{ fontSize: 12.5 }}>How to Adapt / Mitigate:</strong>
                              <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)" }}>
                                {exp.mitigations.map((m, i) => <li key={i}>{m}</li>)}
                              </ul>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {tab === "followup" ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                      <div className="la-chat-stream">
                        {active.followups.length === 0 ? (
                          <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted)" }}>
                            Ask any follow-up question about a concept, component, or edge case in this material.
                          </p>
                        ) : (
                          active.followups.map((m) => (
                            <div key={m.id} className={`la-turn ${m.role === "user" ? "user" : "ai"}`}>
                              {m.role === "assistant" ? <MarkdownView content={m.content} /> : m.content}
                            </div>
                          ))
                        )}
                      </div>
                      <form onSubmit={handleFollowup} style={{ display: "flex", gap: 8 }}>
                        <input
                          className="ws-input"
                          style={{ flex: 1 }}
                          placeholder="Ask a follow-up question..."
                          value={followupInput}
                          onChange={(e) => setFollowupInput(e.target.value)}
                        />
                        <button
                          type="submit"
                          className="ws-btn ws-btn-primary"
                          disabled={askingFollowup || !followupInput.trim()}
                        >
                          {askingFollowup ? "Thinking..." : "Ask"}
                        </button>
                      </form>
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            {/* Right Sidebar: Saved Mental Models */}
            <aside className="ws-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Your Mental Models</h3>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{sessions.length}</span>
              </div>

              {loadingList ? (
                <LoadingBlock rows={3} />
              ) : sessions.length === 0 ? (
                <EmptyState
                  title="No models yet"
                  description="Paste code, research, or a plan to build your first interactive mental model."
                />
              ) : (
                sessions.map((s) => (
                  <div
                    key={s.id}
                    className={`la-node-card ${active?.id === s.id ? "is-selected" : ""}`}
                    onClick={() => {
                      void openSession(s.id);
                      router.replace(`/mental-model?id=${s.id}`);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        void openSession(s.id);
                        router.replace(`/mental-model?id=${s.id}`);
                      }
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                      <strong style={{ fontSize: 13 }}>{s.title}</strong>
                      <button
                        type="button"
                        aria-label={`Delete ${s.title}`}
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
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 4 }}>
                      {s.domain} • {formatRelativeDate(s.updatedAt)}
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
        title="Delete Mental Model?"
        description={`Delete "${deleteTarget?.title || ""}"? This cannot be undone.`}
        confirmLabel={deleting ? "Deleting..." : "Delete"}
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
