"use client";

import React, { useCallback, useEffect, useState } from "react";

interface AiIntelligencePanelProps {
  getAuthToken: () => Promise<string>;
  onNotice: (notice: { type: "ok" | "err"; text: string }) => void;
}

export function AiIntelligencePanel({ getAuthToken, onNotice }: AiIntelligencePanelProps) {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [exportedJsonl, setExportedJsonl] = useState<{ trainJsonl: string; valJsonl: string } | null>(null);

  const fetchIntelligence = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      const res = await fetch("/api/admin/ai-intelligence", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.data) {
        setData(json.data);
      } else {
        onNotice({ type: "err", text: json?.error || "Failed to load AI Intelligence telemetry." });
      }
    } catch (err: any) {
      onNotice({ type: "err", text: err?.message || "Network error loading AI Intelligence." });
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, onNotice]);

  useEffect(() => {
    fetchIntelligence();
  }, [fetchIntelligence]);

  const runAction = async (action: string, payload: Record<string, any> = {}, successMsg?: string) => {
    setBusyAction(action);
    try {
      const token = await getAuthToken();
      const res = await fetch("/api/admin/ai-intelligence", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action, ...payload }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        onNotice({ type: "err", text: json?.error || `Action ${action} failed.` });
        return null;
      }
      if (successMsg) onNotice({ type: "ok", text: successMsg });
      await fetchIntelligence();
      return json;
    } catch (err: any) {
      onNotice({ type: "err", text: err?.message || `Action ${action} failed.` });
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="tab-pane">
        <p style={{ color: "#94a3b8", padding: "32px 0" }}>Loading live AI Intelligence metrics...</p>
      </div>
    );
  }

  const ov = data?.overview || {};
  const mem = data?.memoryStats || {};
  const fb = data?.feedbackStats || {};
  const train = data?.training || {};
  const dsStats = train.datasetStats || {};
  const pipe = data?.pipelineStatus || {};
  const cfg = data?.runtimeConfig || {};

  return (
    <div className="tab-pane" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="pane-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h2 style={{ margin: 0 }}>AI Intelligence &amp; Continuous Learning</h2>
          <p style={{ margin: "4px 0 0", color: "#94a3b8", fontSize: "13px" }}>
            Pipeline Status: <strong>{pipe.status || "idle"}</strong>
            {pipe.completedAt ? ` · Last run: ${new Date(pipe.completedAt).toLocaleString()}` : ""}
            {` · Active Runtime Config: v${cfg.version || 1}`}
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button type="button" className="btn-primary" disabled={busyAction !== null} onClick={() => runAction("run_learning_cycle", { maxBatch: 25 }, "Learning cycle completed.")}>
            {busyAction === "run_learning_cycle" ? "Running Cycle..." : "Run Learning Cycle"}
          </button>
          <button type="button" className="btn-secondary" disabled={busyAction !== null} onClick={() => runAction("run_eval_benchmark", { liveAi: false }, "Evaluation benchmark recorded.")}>
            {busyAction === "run_eval_benchmark" ? "Evaluating..." : "Run Eval Benchmark"}
          </button>
          <button type="button" className="btn-secondary" disabled={busyAction !== null} onClick={() => runAction("run_benchmark_300", { liveAi: false }, "312-case holdout benchmark completed.")}>
            {busyAction === "run_benchmark_300" ? "Running 312 Cases..." : `Run ${data?.benchmark300Size ?? 312}-Case Benchmark`}
          </button>
          <button type="button" className="btn-secondary" disabled={busyAction !== null} onClick={() => runAction("curate_training", { minEvalScore: 0.85 }, "Training examples curated.")}>
            {busyAction === "curate_training" ? "Curating..." : "Curate Training Data"}
          </button>
          <button type="button" className="btn-secondary" disabled={busyAction !== null} onClick={() => runAction("run_retention_cleanup", { maxDeletes: 100 }, "Expired retention records cleaned up.")}>
            {busyAction === "run_retention_cleanup" ? "Cleaning..." : "Retention Cleanup"}
          </button>
          <button type="button" className="btn-secondary" onClick={fetchIntelligence} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "12px" }}>
        <div className="stat-card">
          <div className="stat-label">Eligible Interactions</div>
          <div className="stat-val">{ov.totalInteractions ?? 0}</div>
          <div className="stat-sub">Evaluated: {ov.evaluatedInteractions ?? 0} · Fallbacks: {ov.fallbackCount ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Avg Evaluation Score</div>
          <div className="stat-val">{ov.avgEvalScore !== null && ov.avgEvalScore !== undefined ? `${(ov.avgEvalScore * 100).toFixed(1)}%` : "—"}</div>
          <div className="stat-sub">Holdout Benchmark: {data?.benchmark300Size ?? 312} cases</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Memory System</div>
          <div className="stat-val">{mem.totalCreated ?? 0}</div>
          <div className="stat-sub">
            Retrievals: {mem.totalRetrievals ?? 0} · LT:{mem.byLayer?.long_term ?? 0} K:{mem.byLayer?.knowledge ?? 0} P:{mem.byLayer?.procedural ?? 0}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">AI Feedback</div>
          <div className="stat-val">{fb.avgRating !== null && fb.avgRating !== undefined ? `${fb.avgRating}/5` : "—"}</div>
          <div className="stat-sub">Total: {fb.totalAiFeedback ?? 0} · Negative (≤2): {fb.negativeCount ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Estimated AI Cost</div>
          <div className="stat-val">${Number(ov.estimatedAiCostUsd || 0).toFixed(4)}</div>
          <div className="stat-sub">
            Tokens: {(ov.totalTokens ?? 0).toLocaleString()} · Daily Budget: ${ov.learningBudget?.remainingUsd ?? 2}/${ov.learningBudget?.budgetUsd ?? 2}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Training Dataset</div>
          <div className="stat-val">{dsStats.approved ?? 0} approved</div>
          <div className="stat-sub">Pending: {dsStats.pendingReview ?? 0} · Rejected: {dsStats.rejected ?? 0}</div>
        </div>
      </div>

      {/* Failure Categories & Eval Trends */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "16px" }}>
        <section className="panel-card" style={{ padding: "16px", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "10px" }}>
          <h3 style={{ marginTop: 0 }}>Common Failure Categories</h3>
          {!(data?.failureCategories || []).length ? (
            <p style={{ color: "#94a3b8", fontSize: "13px" }}>No failure clusters recorded yet.</p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "8px" }}>
              {data.failureCategories.map((fc: any) => (
                <li key={fc.category} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                  <code>{fc.category}</code>
                  <strong>{fc.count}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel-card" style={{ padding: "16px", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "10px" }}>
          <h3 style={{ marginTop: 0 }}>Evaluation Accuracy Trends</h3>
          {!(data?.evalTrends || []).length ? (
            <p style={{ color: "#94a3b8", fontSize: "13px" }}>No evaluation runs recorded yet.</p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "8px" }}>
              {data.evalTrends.slice(0, 6).map((run: any) => (
                <li key={run.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                  <span>{run.label} <span style={{ color: "#64748b", fontSize: "11px" }}>[{run.mode === "live_ai" ? "live" : "fixture"}]</span></span>
                  <span>
                    <strong>{(Number(run.avgScore || 0) * 100).toFixed(1)}%</strong> ({run.passedItems}/{run.totalItems} passed)
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Improvement Proposals & Runtime Config Rollback */}
      <section className="panel-card" style={{ padding: "16px", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "10px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <h3 style={{ margin: 0 }}>Improvement Proposals &amp; Runtime Config (v{cfg.version || 1})</h3>
          {(cfg.historyVersions || []).length > 0 && (
            <div style={{ display: "flex", gap: "6px", alignItems: "center", fontSize: "12px" }}>
              <span>Rollback to:</span>
              {cfg.historyVersions.slice(0, 4).map((hv: any) => (
                <button key={hv.id} type="button" className="btn-secondary" style={{ padding: "4px 8px", fontSize: "12px" }} disabled={busyAction !== null} onClick={() => runAction("rollback_config", { version: hv.version }, `Rolled back to config v${hv.version}.`)}>
                  v{hv.version}
                </button>
              ))}
            </div>
          )}
        </div>

        {!(data?.proposals || []).length ? (
          <p style={{ color: "#94a3b8", fontSize: "13px", marginTop: "10px" }}>No improvement proposals yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
            {data.proposals.map((p: any) => (
              <div key={p.id} style={{ padding: "12px", borderRadius: "8px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
                  <div>
                    <strong>{p.title}</strong>{" "}
                    <span style={{ fontSize: "12px", color: "#94a3b8" }}>({p.failureCategory} · {p.occurrences}x · status: {p.status})</span>
                    <div style={{ fontSize: "12px", color: "#cbd5e1", marginTop: "4px" }}>Root cause: {p.rootCause}</div>
                    {p.deltaScore !== null && p.deltaScore !== undefined && (
                      <div style={{ fontSize: "12px", color: p.deltaScore > 0 ? "#86efac" : "#fca5a5", marginTop: "4px" }}>
                        Eval: baseline {(p.baselineScore * 100).toFixed(1)}% → candidate {(p.candidateScore * 100).toFixed(1)}% (Δ {p.deltaScore >= 0 ? "+" : ""}{(p.deltaScore * 100).toFixed(1)}%)
                      </div>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                    {p.status === "pending_test" && (
                      <button type="button" className="btn-secondary" disabled={busyAction !== null} onClick={() => runAction("test_proposal", { proposalId: p.id, liveAi: false }, "Proposal evaluated.")}>
                        Test Proposal
                      </button>
                    )}
                    {(p.status === "tested_passed" || p.status === "approved") && (
                      <button type="button" className="btn-primary" disabled={busyAction !== null} onClick={() => runAction("deploy_proposal", { proposalId: p.id }, "Proposal deployed.")}>
                        Deploy
                      </button>
                    )}
                    {p.status !== "deployed" && p.status !== "rejected" && (
                      <button type="button" className="btn-secondary" disabled={busyAction !== null} onClick={() => runAction("reject_proposal", { proposalId: p.id, reason: "Admin rejected" }, "Proposal rejected.")}>
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Model Training & Versions */}
      <section className="panel-card" style={{ padding: "16px", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "10px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <h3 style={{ margin: 0 }}>Model Fine-Tuning &amp; Version Registry</h3>
          <div style={{ display: "flex", gap: "8px" }}>
            <button type="button" className="btn-secondary" disabled={busyAction !== null} onClick={async () => { const res = await runAction("export_dataset", {}); if (res) setExportedJsonl({ trainJsonl: res.trainJsonl || "", valJsonl: res.valJsonl || "" }); }}>
              Export Train/Val JSONL
            </button>
            <button type="button" className="btn-primary" disabled={busyAction !== null} onClick={() => runAction("start_training_job", { provider: "export_jsonl_peft", baseModel: "llama-3.3-70b-versatile", minExamples: 1 }, "PEFT training export created.")}>
              Start PEFT Training Job
            </button>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px", marginTop: "12px" }}>
          {(train.capabilities?.providers || []).map((prov: any) => (
            <div key={prov.id} style={{ padding: "10px", borderRadius: "8px", background: "rgba(255,255,255,0.03)", fontSize: "12px" }}>
              <strong>{prov.name}</strong>
              <div style={{ color: prov.fineTuningSupported ? "#86efac" : "#fbbf24", marginTop: "2px" }}>
                Fine-tuning: {prov.fineTuningSupported ? "Supported" : "Inference-only"}
              </div>
              <div style={{ color: "#94a3b8", marginTop: "4px" }}>{prov.reason}</div>
            </div>
          ))}
        </div>

        {exportedJsonl && (
          <div style={{ marginTop: "12px", padding: "10px", borderRadius: "8px", background: "rgba(0,0,0,0.3)", fontSize: "12px" }}>
            <strong>Exported ChatML JSONL Preview</strong>
            <pre style={{ maxHeight: "140px", overflow: "auto", margin: "6px 0 0" }}>{exportedJsonl.trainJsonl || "(No approved training examples yet)"}</pre>
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px", marginTop: "14px" }}>
          <div>
            <h4 style={{ margin: "0 0 6px" }}>Training Jobs ({(train.jobs || []).length})</h4>
            {(train.jobs || []).slice(0, 5).map((j: any) => (
              <div key={j.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", padding: "6px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                <span><strong>{j.id}</strong> · {j.provider} · <em>{j.status}</em></span>
                {j.externalJobId && j.status !== "succeeded" && (
                  <button type="button" className="btn-secondary" onClick={() => runAction("sync_training_job", { jobId: j.id }, "Training job synced.")}>Sync</button>
                )}
              </div>
            ))}
          </div>
          <div>
            <h4 style={{ margin: "0 0 6px" }}>Model Versions ({(train.modelVersions || []).length})</h4>
            {(train.modelVersions || []).slice(0, 5).map((mv: any) => (
              <div key={mv.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", padding: "6px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                <span><strong>{mv.modelId}</strong> ({mv.status})</span>
                <div style={{ display: "flex", gap: "4px" }}>
                  {mv.status !== "active" && <button type="button" className="btn-secondary" onClick={() => runAction("promote_model_version", { versionId: mv.id }, "Model promoted.")}>Promote</button>}
                  {mv.status === "active" && <button type="button" className="btn-secondary" onClick={() => runAction("rollback_model_version", { versionId: mv.id }, "Model rolled back.")}>Rollback</button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Learning History Timeline */}
      <section className="panel-card" style={{ padding: "16px", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "10px" }}>
        <h3 style={{ marginTop: 0 }}>Learning History Timeline ({(data?.learningHistory || []).length})</h3>
        {!(data?.learningHistory || []).length ? (
          <p style={{ color: "#94a3b8", fontSize: "13px" }}>No learning history events recorded yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "240px", overflowY: "auto" }}>
            {data.learningHistory.slice(0, 20).map((ev: any) => (
              <div key={ev.id} style={{ display: "flex", justifyContent: "space-between", gap: "12px", fontSize: "12px", padding: "6px 0", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                <div><code>{ev.type}</code> {ev.category ? <span style={{ color: "#94a3b8" }}>({ev.category})</span> : null} — {ev.summary}</div>
                <span style={{ color: "#64748b", whiteSpace: "nowrap" }}>{ev.createdAt ? new Date(ev.createdAt).toLocaleString() : ""}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
