"use client";

import React, { useState } from "react";
import type { JarvisAdaptiveExecution } from "@/lib/jarvis/client";

const MODE_LABELS: Record<string, string> = {
  multi_agent: "Adaptive Team",
  multi_stage: "Multi-Stage Team",
  research: "Research Mode",
  tool_assisted: "Tool-Assisted",
};

const STATUS_DOT: Record<string, string> = {
  COMPLETED: "#10b981",
  RUNNING: "#3b82f6",
  PENDING: "#94a3b8",
  WAITING: "#f59e0b",
  NEEDS_REVIEW: "#f59e0b",
  FAILED: "#ef4444",
  CANCELLED: "#64748b",
};

export function JarvisInlineTeamPanel({ execution }: { execution: JarvisAdaptiveExecution }) {
  const [expanded, setExpanded] = useState(execution.status === "RUNNING");

  const isRunning = execution.status === "RUNNING" || execution.status === "PENDING";
  const label = MODE_LABELS[execution.mode] || "Adaptive Team";
  const pct = Math.max(0, Math.min(100, Number(execution.progressPct) || 0));

  return (
    <div
      style={{
        marginTop: 10,
        borderRadius: 12,
        border: "1px solid rgba(148,163,184,0.22)",
        background: "rgba(15,23,42,0.24)",
        overflow: "hidden",
        fontSize: 12.5,
      }}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          padding: "8px 12px",
          background: "transparent",
          border: "none",
          color: "inherit",
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <span
            aria-hidden="true"
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: STATUS_DOT[execution.status] || "#94a3b8",
              flexShrink: 0,
            }}
          />
          <strong style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{label}</strong>
          <span style={{ opacity: 0.72, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {execution.completedCount}/{execution.agentCount} agent{execution.agentCount === 1 ? "" : "s"}
            {execution.verification
              ? ` · ${execution.verification.approved ? "Verified" : "Needs review"}`
              : isRunning
              ? ` · ${pct}%`
              : ""}
          </span>
        </span>
        <span style={{ opacity: 0.65, fontSize: 11.5, flexShrink: 0 }}>
          {execution.durationMs ? `${(execution.durationMs / 1000).toFixed(1)}s · ` : ""}
          {expanded ? "Hide" : "Details"}
        </span>
      </button>

      {isRunning && (
        <div style={{ height: 2, background: "rgba(148,163,184,0.16)", width: "100%" }}>
          <div
            style={{
              height: "100%",
              width: `${pct}%`,
              background: "#3b82f6",
              transition: "width 240ms ease",
            }}
          />
        </div>
      )}

      {expanded && (
        <div
          style={{
            padding: "8px 12px 10px",
            borderTop: "1px solid rgba(148,163,184,0.14)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {execution.agents.map((agent) => (
            <div
              key={`${agent.id}-${agent.stage}`}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 2,
                paddingBottom: 6,
                borderBottom: "1px solid rgba(148,163,184,0.1)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <span style={{ fontWeight: 500 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      display: "inline-block",
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      background: STATUS_DOT[agent.status] || "#94a3b8",
                      marginRight: 6,
                      verticalAlign: "middle",
                    }}
                  />
                  {agent.name}
                </span>
                <span style={{ fontSize: 11, opacity: 0.7 }}>
                  Stage {agent.stage} · {agent.status}
                </span>
              </div>
              <div style={{ fontSize: 11.5, opacity: 0.72, paddingLeft: 12 }}>{agent.objective}</div>
              {agent.summary && (
                <div style={{ fontSize: 11.5, opacity: 0.88, paddingLeft: 12, marginTop: 2 }}>{agent.summary}</div>
              )}
              {agent.error && (
                <div style={{ fontSize: 11.5, color: "#f87171", paddingLeft: 12, marginTop: 2 }}>{agent.error}</div>
              )}
            </div>
          ))}

          {execution.verification && (
            <div style={{ fontSize: 11.5, opacity: 0.85 }}>
              <strong>Verification:</strong>{" "}
              {execution.verification.approved ? "Approved" : "Needs review"} ({Math.round(execution.verification.score * 100)}%) —{" "}
              {execution.verification.summary}
            </div>
          )}

          {execution.uncertainties && execution.uncertainties.length > 0 && (
            <div style={{ fontSize: 11.5, color: "#fbbf24" }}>
              <strong>Open uncertainty:</strong> {execution.uncertainties[0]}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
