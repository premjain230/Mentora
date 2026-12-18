"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { jarvisFetch } from "@/lib/jarvis/client";

interface DashboardData {
  generatedAt: string;
  overview: {
    activeGoalsCount: number;
    upcomingDeadlinesCount: number;
    delayedCount: number;
    stalledCount: number;
    pendingFollowUpsCount: number;
    pendingCommitmentsCount?: number;
    memoriesCount: number;
  };
  upcoming: Array<{ planId: string; planTitle: string; milestoneTitle?: string | null; dueDate: string; overdue?: boolean; href: string }>;
  projectProgress: Array<{ id: string; type: string; title: string; status: string; progressPct: number; daysSinceUpdate?: number | null; isOverdue?: boolean; isStalled?: boolean; href: string }>;
  suggestions: Array<{ id: string; type: string; priority: string; title: string; reason: string; suggestedAction: string; href: string }>;
  memories: Array<{ id: string; layer: string; category: string; factType?: string; text: string; rationale?: string | null; verified?: boolean }>;
  recentDecisions: Array<{ id: string; title?: string; selectedOption?: string; text?: string; reasoning?: string; rationale?: string | null; date?: string; alternatives?: string[]; assumptions?: string[]; needsReconsideration?: boolean }>;
  pendingFollowUps: Array<{ id: string; title: string; reason: string; implicit?: boolean }>;
  continuity?: {
    resumableWork: Array<{ entityId: string; entityType: string; title: string; goal: string; progressPct: number; completedCount: number; unfinishedCount: number; nextAction: string; href: string }>;
  };
  briefing?: {
    date: string;
    period: string;
    whatMattersToday: Array<{ title: string; type: string; href: string }>;
    whyItMatters: string[];
    nextActions: Array<{ title: string; href: string; priority: string }>;
  } | null;
  briefingPrefs?: { enabled: boolean; frequency: string } | null;
  captures?: Array<{ id: string; title: string; rawText: string; category: string; relatedProjects?: Array<{ title: string; href: string }> }>;
  commitments?: Array<{ id: string; title: string; status: string; dueAt?: string | null; counterparty?: string | null }>;
  recovery?: { needsRecovery: boolean; proposals: Array<{ planId: string; planTitle: string; summary: string; completedCount: number; unfinishedCount: number; href: string }> } | null;
  watches?: Array<{ id: string; title: string; category: string; lastSummary?: string | null; lastCheckedAt?: string | null; recommendedNextStep?: string | null }>;
  radarTopics?: Array<{ id: string; topic: string; lastRefreshedAt?: string | null; isStale?: boolean; findings?: Array<{ title: string; url: string; publishedAt?: string | null; snippet?: string }> }>;
  proofOfWork?: Array<{ id: string; requestedTask: string; status: string; actionsCompleted?: string[]; actionsFailed?: Array<{ toolName: string; reason: string }>; createdAt?: string | null }>;
}

interface SearchResult {
  id: string;
  module: string;
  type: string;
  title: string;
  snippet: string;
  href: string;
}

interface GraphData {
  matchedNodes: Array<{ id: string; type: string; label: string; href?: string }>;
  edges: Array<{ from: string; to: string; relation: string }>;
}

type PanelTab = "overview" | "capture" | "monitoring" | "memory" | "search" | "proof";

export function JarvisIntelligenceDashboard({
  onAskJarvis,
}: {
  onAskJarvis: (prompt: string) => void;
}) {
  const [tab, setTab] = useState<PanelTab>("overview");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [captureInput, setCaptureInput] = useState("");
  const [capturing, setCapturing] = useState(false);

  const [commitmentInput, setCommitmentInput] = useState("");
  const [watchInput, setWatchInput] = useState("");
  const [radarInput, setRadarInput] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [searchModuleFilter, setSearchModuleFilter] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [graphData, setGraphData] = useState<GraphData | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      const res = await jarvisFetch<DashboardData>(
        `/api/jarvis/dashboard${tz ? `?timeZone=${encodeURIComponent(tz)}` : ""}`
      );
      setData(res);
    } catch (e: any) {
      setError(e?.message || "Could not load intelligence panel.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!captureInput.trim()) return;
    setCapturing(true);
    try {
      await jarvisFetch("/api/jarvis/intelligence", {
        method: "POST",
        body: { action: "capture", text: captureInput.trim() },
      });
      setCaptureInput("");
      await loadDashboard();
    } catch {} finally {
      setCapturing(false);
    }
  };

  const handleCreateCommitment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitmentInput.trim()) return;
    try {
      await jarvisFetch("/api/jarvis/intelligence", {
        method: "POST",
        body: { action: "create_commitment", title: commitmentInput.trim(), status: "promised" },
      });
      setCommitmentInput("");
      await loadDashboard();
    } catch {}
  };

  const handleCreateWatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!watchInput.trim()) return;
    try {
      await jarvisFetch("/api/jarvis/intelligence", {
        method: "POST",
        body: { action: "create_watch", title: watchInput.trim(), category: "technology" },
      });
      setWatchInput("");
      await loadDashboard();
    } catch {}
  };

  const handleFollowRadar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!radarInput.trim()) return;
    try {
      await jarvisFetch("/api/jarvis/intelligence", {
        method: "POST",
        body: { action: "follow_radar", topic: radarInput.trim() },
      });
      setRadarInput("");
      await loadDashboard();
    } catch {}
  };

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const [sRes, gRes] = await Promise.all([
        jarvisFetch<{ results: SearchResult[] }>(
          `/api/jarvis/search?q=${encodeURIComponent(searchQuery.trim())}${searchModuleFilter ? `&module=${encodeURIComponent(searchModuleFilter)}` : ""}`
        ),
        jarvisFetch<GraphData>(`/api/jarvis/knowledge-graph?q=${encodeURIComponent(searchQuery.trim())}`),
      ]);
      setSearchResults(sRes.results || []);
      setGraphData(gRes);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleDeleteMemory = async (memoryId: string) => {
    try {
      const { initFirebase } = await import("@/lib/firebase");
      const { auth } = await initFirebase();
      const token = await auth?.currentUser?.getIdToken();
      if (!token) return;
      await fetch(`/api/memory?id=${encodeURIComponent(memoryId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      setData((prev) => (prev ? { ...prev, memories: prev.memories.filter((m) => m.id !== memoryId) } : prev));
    } catch {}
  };

  const cardStyle: React.CSSProperties = {
    background: "var(--bg-surface, rgba(255,255,255,0.04))",
    border: "1px solid var(--border-subtle, rgba(255,255,255,0.1))",
    borderRadius: 14,
    padding: 16,
  };

  const pillBtnStyle = (active: boolean): React.CSSProperties => ({
    padding: "6px 12px",
    borderRadius: 999,
    fontSize: 13,
    fontWeight: 500,
    border: "1px solid var(--border-subtle, rgba(255,255,255,0.12))",
    background: active ? "var(--accent, #6366f1)" : "transparent",
    color: active ? "#fff" : "var(--text-secondary, inherit)",
    cursor: "pointer",
  });

  if (loading) {
    return <div style={{ padding: 24, fontSize: 14, opacity: 0.75 }}>Loading JARVIS Continuity & Intelligence...</div>;
  }
  if (error || !data) {
    return (
      <div style={{ padding: 24 }}>
        <p style={{ fontSize: 14, color: "#ef4444" }}>{error || "Unable to load intelligence."}</p>
        <button type="button" className="la-vs-chip" onClick={() => void loadDashboard()}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div style={{ padding: "16px 20px 32px", maxWidth: 1080, margin: "0 auto", width: "100%", overflowY: "auto" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <button type="button" style={pillBtnStyle(tab === "overview")} onClick={() => setTab("overview")}>
            Briefing & Resume
          </button>
          <button type="button" style={pillBtnStyle(tab === "capture")} onClick={() => setTab("capture")}>
            Capture & Commitments
          </button>
          <button type="button" style={pillBtnStyle(tab === "monitoring")} onClick={() => setTab("monitoring")}>
            Watchtower & Radar
          </button>
          <button type="button" style={pillBtnStyle(tab === "memory")} onClick={() => setTab("memory")}>
            Memory & Decisions ({data.recentDecisions.length})
          </button>
          <button type="button" style={pillBtnStyle(tab === "search")} onClick={() => setTab("search")}>
            Search & Graph
          </button>
          <button type="button" style={pillBtnStyle(tab === "proof")} onClick={() => setTab("proof")}>
            Proof of Work
          </button>
        </div>
        <button type="button" className="la-vs-chip" onClick={() => void loadDashboard()}>
          Refresh
        </button>
      </div>

      {tab === "overview" && (
        <div style={{ display: "grid", gap: 16 }}>
          {/* Daily Intelligence Briefing */}
          {data.briefing && (
            <div style={cardStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
                <h3 style={{ fontSize: 15, fontWeight: 600 }}>Daily Intelligence Briefing ({data.briefing.date})</h3>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="la-vs-chip"
                    onClick={async () => {
                      await jarvisFetch("/api/jarvis/intelligence", {
                        method: "POST",
                        body: { action: "refresh_briefing", period: "daily" },
                      });
                      await loadDashboard();
                    }}
                  >
                    Refresh Briefing
                  </button>
                  <button
                    type="button"
                    className="la-vs-chip"
                    onClick={async () => {
                      const nextEnabled = !(data.briefingPrefs?.enabled ?? true);
                      await jarvisFetch("/api/jarvis/intelligence", {
                        method: "POST",
                        body: { action: "update_briefing_prefs", enabled: nextEnabled },
                      });
                      await loadDashboard();
                    }}
                  >
                    Schedule: {data.briefingPrefs?.enabled === false ? "Off" : "Daily"}
                  </button>
                </div>
              </div>
              {data.briefing.whatMattersToday.length === 0 ? (
                <p style={{ fontSize: 13, opacity: 0.75 }}>No urgent deadlines or commitments right now.</p>
              ) : (
                <div style={{ display: "grid", gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.75, marginBottom: 4 }}>1. What matters today</div>
                    {data.briefing.whatMattersToday.map((item, i) => (
                      <div key={i} style={{ fontSize: 13 }}>
                        • <Link href={item.href} style={{ color: "inherit" }}>{item.title}</Link>
                      </div>
                    ))}
                  </div>
                  {data.briefing.whyItMatters.length > 0 && (
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.75, marginBottom: 4 }}>2. Why it matters</div>
                      {data.briefing.whyItMatters.map((w, i) => (
                        <div key={i} style={{ fontSize: 13, opacity: 0.85 }}>• {w}</div>
                      ))}
                    </div>
                  )}
                  {data.briefing.nextActions.length > 0 && (
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.75, marginBottom: 4 }}>3. What to do next</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {data.briefing.nextActions.map((a, i) => (
                          <button key={i} type="button" className="la-vs-chip" onClick={() => onAskJarvis(a.title)}>
                            {a.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Resume Work (Continuity Engine) */}
          <div style={cardStyle}>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Resume Work — Continuity Engine</h3>
            {!data.continuity?.resumableWork?.length ? (
              <p style={{ fontSize: 13, opacity: 0.75 }}>No active projects or research threads yet.</p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {data.continuity.resumableWork.slice(0, 5).map((item) => (
                  <div
                    key={`${item.entityType}_${item.entityId}`}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      border: "1px solid var(--border-subtle)",
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 12,
                      flexWrap: "wrap",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <Link href={item.href} style={{ fontSize: 14, fontWeight: 600, color: "inherit" }}>
                        {item.title}
                      </Link>
                      <div style={{ fontSize: 12, opacity: 0.75, marginTop: 2 }}>
                        {item.entityType} · {item.progressPct}% done · Next: {item.nextAction}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="la-vs-chip"
                      onClick={() => onAskJarvis(`Let's continue "${item.title}". Where did I stop and what's next?`)}
                    >
                      Resume
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Adaptive Recovery Engine */}
          {data.recovery?.needsRecovery && data.recovery.proposals.length > 0 && (
            <div style={cardStyle}>
              <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Adaptive Recovery Suggestions</h3>
              <div style={{ display: "grid", gap: 10 }}>
                {data.recovery.proposals.map((p) => (
                  <div key={p.planId} style={{ padding: 10, borderRadius: 10, border: "1px solid var(--border-subtle)" }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{p.planTitle}</div>
                    <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>{p.summary}</div>
                    <button
                      type="button"
                      className="la-vs-chip"
                      style={{ marginTop: 8 }}
                      onClick={() => onAskJarvis(`Help me recover my plan "${p.planTitle}" without losing completed progress.`)}
                    >
                      Review Recovery Plan
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "capture" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={cardStyle}>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Universal Capture</h3>
            <form onSubmit={handleCapture} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input
                type="text"
                value={captureInput}
                onChange={(e) => setCaptureInput(e.target.value)}
                placeholder="Capture an idea, task, reminder, decision, or note..."
                style={{ flex: 1, padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border-subtle)", background: "transparent", color: "inherit", fontSize: 14 }}
              />
              <button type="submit" className="la-vs-chip" disabled={capturing}>
                {capturing ? "Saving..." : "Capture"}
              </button>
            </form>
            {(data.captures || []).length === 0 ? (
              <p style={{ fontSize: 13, opacity: 0.7 }}>No captured items yet.</p>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {(data.captures || []).map((c) => (
                  <div key={c.id} style={{ padding: 10, borderRadius: 10, border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>[{c.category}] {c.title}</div>
                      <div style={{ fontSize: 12, opacity: 0.8 }}>{c.rawText}</div>
                    </div>
                    <button
                      type="button"
                      className="la-vs-chip"
                      onClick={async () => {
                        await jarvisFetch("/api/jarvis/intelligence", {
                          method: "POST",
                          body: { action: "delete_capture", captureId: c.id },
                        });
                        await loadDashboard();
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={cardStyle}>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Commitment Tracker</h3>
            <form onSubmit={handleCreateCommitment} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input
                type="text"
                value={commitmentInput}
                onChange={(e) => setCommitmentInput(e.target.value)}
                placeholder="Add a commitment or promise..."
                style={{ flex: 1, padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border-subtle)", background: "transparent", color: "inherit", fontSize: 14 }}
              />
              <button type="submit" className="la-vs-chip">Add</button>
            </form>
            {(data.commitments || []).length === 0 ? (
              <p style={{ fontSize: 13, opacity: 0.7 }}>No pending commitments.</p>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {(data.commitments || []).map((c) => (
                  <div key={c.id} style={{ padding: 10, borderRadius: 10, border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{c.title}</div>
                      <div style={{ fontSize: 11, opacity: 0.7 }}>{c.status.replace(/_/g, " ")}{c.dueAt ? ` · Due ${c.dueAt}` : ""}</div>
                    </div>
                    <button
                      type="button"
                      className="la-vs-chip"
                      onClick={async () => {
                        await jarvisFetch("/api/jarvis/intelligence", {
                          method: "POST",
                          body: { action: "update_commitment_status", commitmentId: c.id, status: "completed" },
                        });
                        await loadDashboard();
                      }}
                    >
                      Complete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "monitoring" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={cardStyle}>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Proactive Watchtower</h3>
            <form onSubmit={handleCreateWatch} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input
                type="text"
                value={watchInput}
                onChange={(e) => setWatchInput(e.target.value)}
                placeholder="Monitor a topic, company, or technology..."
                style={{ flex: 1, padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border-subtle)", background: "transparent", color: "inherit", fontSize: 14 }}
              />
              <button type="submit" className="la-vs-chip">Watch</button>
            </form>
            {(data.watches || []).length === 0 ? (
              <p style={{ fontSize: 13, opacity: 0.7 }}>No active watches.</p>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {(data.watches || []).map((w) => (
                  <div key={w.id} style={{ padding: 10, borderRadius: 10, border: "1px solid var(--border-subtle)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>[{w.category}] {w.title}</div>
                      <button
                        type="button"
                        className="la-vs-chip"
                        onClick={async () => {
                          await jarvisFetch("/api/jarvis/intelligence", {
                            method: "POST",
                            body: { action: "check_watch", watchId: w.id },
                          });
                          await loadDashboard();
                        }}
                      >
                        Check Now
                      </button>
                    </div>
                    {w.lastSummary && <div style={{ fontSize: 12, opacity: 0.8, marginTop: 4 }}>{w.lastSummary}</div>}
                    {w.lastCheckedAt && <div style={{ fontSize: 11, opacity: 0.6, marginTop: 2 }}>Last checked: {w.lastCheckedAt}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={cardStyle}>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Research Radar</h3>
            <form onSubmit={handleFollowRadar} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input
                type="text"
                value={radarInput}
                onChange={(e) => setRadarInput(e.target.value)}
                placeholder="Follow a research subject..."
                style={{ flex: 1, padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border-subtle)", background: "transparent", color: "inherit", fontSize: 14 }}
              />
              <button type="submit" className="la-vs-chip">Follow</button>
            </form>
            {(data.radarTopics || []).length === 0 ? (
              <p style={{ fontSize: 13, opacity: 0.7 }}>No followed topics yet.</p>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {(data.radarTopics || []).map((t) => (
                  <div key={t.id} style={{ padding: 10, borderRadius: 10, border: "1px solid var(--border-subtle)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>
                        {t.topic} {t.isStale ? "(Needs Refresh)" : ""}
                      </div>
                      <button
                        type="button"
                        className="la-vs-chip"
                        onClick={async () => {
                          await jarvisFetch("/api/jarvis/intelligence", {
                            method: "POST",
                            body: { action: "refresh_radar", topicId: t.id },
                          });
                          await loadDashboard();
                        }}
                      >
                        Refresh
                      </button>
                    </div>
                    {t.lastRefreshedAt && <div style={{ fontSize: 11, opacity: 0.6 }}>Refreshed: {t.lastRefreshedAt}</div>}
                    {(t.findings || []).slice(0, 3).map((f, idx) => (
                      <div key={idx} style={{ fontSize: 12, marginTop: 4 }}>
                        • <a href={f.url} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>{f.title}</a>
                        {f.publishedAt ? ` (${f.publishedAt})` : ""}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "memory" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={cardStyle}>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Decision Memory (With Reasoning)</h3>
            {data.recentDecisions.length === 0 ? (
              <p style={{ fontSize: 13, opacity: 0.7 }}>No recorded decisions yet.</p>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {data.recentDecisions.map((d) => (
                  <div key={d.id} style={{ padding: 10, borderRadius: 10, border: "1px solid var(--border-subtle)" }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{d.title || d.selectedOption || d.text}</div>
                    {(d.reasoning || d.rationale) && (
                      <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>Why: {d.reasoning || d.rationale}</div>
                    )}
                    {d.date && <div style={{ fontSize: 11, opacity: 0.6, marginTop: 2 }}>Date: {d.date}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={cardStyle}>
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Living Memories</h3>
            {data.memories.length === 0 ? (
              <p style={{ fontSize: 13, opacity: 0.7 }}>No stored memories yet.</p>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {data.memories.map((m) => (
                  <div key={m.id} style={{ padding: 10, borderRadius: 10, border: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 13 }}>{m.text}</div>
                      {m.rationale && <div style={{ fontSize: 12, opacity: 0.75, marginTop: 2 }}>Why: {m.rationale}</div>}
                      <div style={{ fontSize: 11, opacity: 0.6, marginTop: 4 }}>{m.factType || m.category} · {m.verified ? "Confirmed" : "Assumption"}</div>
                    </div>
                    <button type="button" className="la-vs-chip" onClick={() => void handleDeleteMemory(m.id)}>
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "search" && (
        <div style={cardStyle}>
          <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Hybrid Search & Personal Context Map</h3>
          <form onSubmit={runSearch} style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search plans, research, library, decisions, captures, Drive..."
              style={{ flex: 1, minWidth: 220, padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border-subtle)", background: "transparent", color: "inherit", fontSize: 14 }}
            />
            <select
              value={searchModuleFilter}
              onChange={(e) => setSearchModuleFilter(e.target.value)}
              style={{ padding: "8px 10px", borderRadius: 10, border: "1px solid var(--border-subtle)", background: "transparent", color: "inherit", fontSize: 13 }}
            >
              <option value="">All Workspaces</option>
              <option value="plans">Plans</option>
              <option value="research">Research</option>
              <option value="library">Library</option>
              <option value="decisions">Decisions</option>
              <option value="captures">Captures</option>
            </select>
            <button type="submit" className="la-vs-chip" disabled={searching}>
              {searching ? "Searching..." : "Search"}
            </button>
          </form>
          <div style={{ display: "grid", gap: 8 }}>
            {searchResults.map((r) => (
              <Link key={`${r.module}_${r.id}`} href={r.href} style={{ padding: 10, borderRadius: 10, border: "1px solid var(--border-subtle)", textDecoration: "none", color: "inherit", display: "block" }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>[{r.module}] {r.title}</div>
                {r.snippet && <div style={{ fontSize: 12, opacity: 0.75, marginTop: 2 }}>{r.snippet}</div>}
              </Link>
            ))}
          </div>
          {graphData && graphData.edges.length > 0 && (
            <div style={{ marginTop: 14, fontSize: 12, opacity: 0.85 }}>
              <strong>Connected Context:</strong>
              {graphData.edges.slice(0, 8).map((e, i) => (
                <div key={i}><code>{e.from}</code> → <em>{e.relation}</em> → <code>{e.to}</code></div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "proof" && (
        <div style={cardStyle}>
          <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Proof of Work — Verified Action Records</h3>
          {(data.proofOfWork || []).length === 0 ? (
            <p style={{ fontSize: 13, opacity: 0.7 }}>No recorded tool executions yet.</p>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {(data.proofOfWork || []).map((p) => (
                <div key={p.id} style={{ padding: 10, borderRadius: 10, border: "1px solid var(--border-subtle)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{p.requestedTask}</div>
                    <span style={{ fontSize: 11, opacity: 0.8 }}>{p.status}</span>
                  </div>
                  {p.actionsCompleted && p.actionsCompleted.length > 0 && (
                    <div style={{ fontSize: 12, opacity: 0.8, marginTop: 2 }}>Completed: {p.actionsCompleted.join(", ")}</div>
                  )}
                  {p.actionsFailed && p.actionsFailed.length > 0 && (
                    <div style={{ fontSize: 12, color: "#ef4444", marginTop: 2 }}>
                      Failed: {p.actionsFailed.map((f) => `${f.toolName} (${f.reason})`).join(", ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
