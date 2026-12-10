"use client";

import React, { useState } from "react";
import type { OptimizedApproach } from "@/lib/workspace/types";
import { MarkdownView } from "./MarkdownView";

const FORMAT_LABELS: Record<string, string> = {
  explanation: "Structured Explanation",
  comparison: "Comparison Matrix",
  research: "Research Synthesis",
  business: "Business Breakdown",
  roadmap: "Visual Roadmap",
  tutorial: "Step-by-Step Tutorial",
  coding: "Code & Architecture",
  diagram: "Visual Diagram",
  calculation: "Step-by-Step Calculation",
  recommendation: "Recommendations & Trade-offs",
  summary: "Executive Summary",
  conversational: "Direct Reply",
};

export function AdaptiveAnswerView({
  content,
  optimizedApproach,
  webSources,
  provider,
  model,
  isStreaming = false,
  copied = false,
  saved = false,
  onCopy,
  onSaveToLibrary,
  onOpenInStudio,
  onLaunchSuggestedAction,
}: {
  content: string;
  optimizedApproach?: OptimizedApproach | null;
  webSources?: {
    title: string;
    url: string;
    source?: string;
    snippet?: string;
    credibility?: string;
    fetched?: boolean;
  }[];
  provider?: string | null;
  model?: string | null;
  isStreaming?: boolean;
  copied?: boolean;
  saved?: boolean;
  onCopy?: () => void;
  onSaveToLibrary?: () => void;
  onOpenInStudio?: (lang: string, code: string) => void;
  onLaunchSuggestedAction?: (action: NonNullable<OptimizedApproach["suggestedAction"]>) => void;
}) {
  const [approachOpen, setApproachOpen] = useState(false);

  const showApproach =
    Boolean(optimizedApproach) &&
    optimizedApproach?.answerFormat !== "conversational" &&
    Boolean(optimizedApproach?.understoodGoal);

  const formatLabel =
    (optimizedApproach?.answerFormat && FORMAT_LABELS[optimizedApproach.answerFormat]) ||
    "Structured Answer";

  return (
    <div className="ws-adaptive-answer">
      {showApproach && optimizedApproach ? (
        <div className="ws-approach-wrap">
          <button
            type="button"
            className="ws-approach-toggle"
            aria-expanded={approachOpen}
            onClick={() => setApproachOpen((v) => !v)}
          >
            <span className="ws-approach-left">
              <span className="ws-approach-dot" aria-hidden="true" />
              <span>Optimized approach</span>
              <span className="ws-approach-format">{formatLabel}</span>
            </span>
            <span className="ws-approach-chevron" aria-hidden="true">
              {approachOpen ? "Hide" : "Show"}
            </span>
          </button>

          {approachOpen ? (
            <div className="ws-approach-body">
              <div className="ws-approach-goal">
                <strong>Understood goal:</strong> {optimizedApproach.understoodGoal}
              </div>
              {Array.isArray(optimizedApproach.strategySummary) && optimizedApproach.strategySummary.length > 0 ? (
                <ul className="ws-approach-list">
                  {optimizedApproach.strategySummary.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              ) : null}
              {Array.isArray(optimizedApproach.contextUsed) && optimizedApproach.contextUsed.length > 0 ? (
                <div className="ws-approach-context">
                  Context used: {optimizedApproach.contextUsed.join(" · ")}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <MarkdownView content={content} onOpenInStudio={onOpenInStudio} />

      {!isStreaming && optimizedApproach?.suggestedAction && onLaunchSuggestedAction ? (
        <div className="ws-suggested-action-bar">
          <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
            Want an interactive workspace for this?
          </span>
          <button
            type="button"
            className="ws-btn ws-btn-sm ws-btn-primary"
            onClick={() => onLaunchSuggestedAction(optimizedApproach.suggestedAction!)}
          >
            {optimizedApproach.suggestedAction.label}
          </button>
        </div>
      ) : null}

      {Array.isArray(webSources) && webSources.length > 0 ? (
        <div className="ws-answer-sources">
          <div className="ws-answer-sources-title">Verified Web Sources ({webSources.length})</div>
          <div className="ws-answer-sources-list">
            {webSources.map((w, i) => (
              <a
                key={`${w.url}-${i}`}
                href={w.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ws-answer-source-link"
              >
                <span className="ws-pill ws-pill-accent" style={{ fontSize: 10, padding: "0 5px" }}>
                  W{i + 1}
                </span>
                <span>{w.title}</span>
                {w.source ? (
                  <span style={{ fontSize: 11, color: "var(--text-muted)", marginLeft: 4 }}>
                    ({w.source})
                  </span>
                ) : null}
                {w.credibility === "peer_reviewed" ? (
                  <span className="ws-pill" style={{ fontSize: 10, padding: "0 5px" }}>
                    Peer-reviewed
                  </span>
                ) : w.credibility === "authoritative" ? (
                  <span className="ws-pill" style={{ fontSize: 10, padding: "0 5px" }}>
                    Authoritative
                  </span>
                ) : null}
              </a>
            ))}
          </div>
        </div>
      ) : null}

      {!isStreaming && content ? (
        <div className="ws-chat-msg-foot">
          <span className="ws-chat-model-tag">
            {provider ? `${provider}${model ? ` · ${model}` : ""}` : "Learning Allied AI"}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {onSaveToLibrary ? (
              <button type="button" className="ws-chat-action-mini" onClick={onSaveToLibrary}>
                {saved ? "Saved to Library" : "Save to Library"}
              </button>
            ) : null}
            {onCopy ? (
              <button type="button" className="ws-chat-action-mini" onClick={onCopy}>
                {copied ? "Copied" : "Copy"}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
