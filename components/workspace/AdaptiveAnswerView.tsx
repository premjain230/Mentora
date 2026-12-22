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
    entityMatch?: string;
    image?: string | null;
    favicon?: string | null;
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
  const [noiseFilterOn, setNoiseFilterOn] = useState(false);

  const takeaways = React.useMemo(() => {
    if (!content || content.length < 400) return [];
    return content
      .split(/\n+/)
      .map((line) => line.replace(/^[-*#\d.)\s]+/, "").trim())
      .filter((line) => line.length >= 28 && line.length <= 220)
      .slice(0, 3);
  }, [content]);

  const showApproach =
    Boolean(optimizedApproach) &&
    optimizedApproach?.answerFormat !== "conversational" &&
    Boolean(optimizedApproach?.understoodGoal);

  const formatLabel =
    (optimizedApproach?.answerFormat && FORMAT_LABELS[optimizedApproach.answerFormat]) ||
    "Structured Answer";

  const sources = Array.isArray(webSources) ? webSources : [];
  const leadSource =
    sources.find(
      (s) =>
        s.entityMatch === "exact_domain" ||
        s.entityMatch === "exact_entity"
    ) ||
    (optimizedApproach?.answerFormat === "research" || optimizedApproach?.answerFormat === "business"
      ? sources.find((s) => s.fetched && s.image) || sources[0]
      : null);
  const leadDomain = (() => {
    if (!leadSource?.url) return "";
    try {
      return new URL(leadSource.url).hostname.replace(/^www\./i, "");
    } catch {
      return leadSource.source || "";
    }
  })();
  const extraVisuals = sources
    .filter((s) => s.image && /^https?:\/\//i.test(s.image) && !content.includes(s.image))
    .slice(0, 3);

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

      {leadSource && leadSource.url && !isStreaming ? (
        <a
          href={leadSource.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            margin: "6px 0 16px",
            padding: "12px 14px",
            borderRadius: 14,
            border: "1px solid rgba(255,255,255,0.1)",
            background: "rgba(255,255,255,0.03)",
            textDecoration: "none",
            color: "inherit",
          }}
        >
          {leadSource.image || leadSource.favicon ? (
            <img
              src={leadSource.image || leadSource.favicon || ""}
              alt={leadSource.title}
              width={56}
              height={56}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
              style={{
                width: 56,
                height: 56,
                borderRadius: 12,
                objectFit: "cover",
                flexShrink: 0,
                background: "rgba(255,255,255,0.06)",
              }}
            />
          ) : null}
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: 15,
                fontWeight: 600,
                lineHeight: 1.3,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {leadSource.title}
            </div>
            {leadSource.snippet ? (
              <div
                style={{
                  fontSize: 12.5,
                  opacity: 0.72,
                  marginTop: 2,
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                  lineHeight: 1.4,
                }}
              >
                {leadSource.snippet}
              </div>
            ) : null}
            <div style={{ fontSize: 11.5, opacity: 0.6, marginTop: 4 }}>
              Official source · <span style={{ textDecoration: "underline" }}>{leadDomain}</span>
            </div>
          </div>
        </a>
      ) : null}

      {noiseFilterOn && takeaways.length > 0 ? (
        <div
          className="ws-panel"
          style={{
            padding: "12px 14px",
            marginBottom: 10,
            borderColor: "rgba(59,130,246,0.35)",
            background: "rgba(59,130,246,0.08)",
          }}
        >
          <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6, color: "#93c5fd" }}>
            3-Takeaway Noise Filter
          </div>
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6 }}>
            {takeaways.map((t, idx) => (
              <li key={idx}>{t}</li>
            ))}
          </ol>
        </div>
      ) : (
        <MarkdownView content={content} webSources={webSources} onOpenInStudio={onOpenInStudio} />
      )}

      {!isStreaming && extraVisuals.length > 0 ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              extraVisuals.length === 1
                ? "minmax(0, 1fr)"
                : `repeat(${Math.min(extraVisuals.length, 3)}, minmax(0, 1fr))`,
            gap: 10,
            margin: "14px 0 8px",
          }}
        >
          {extraVisuals.map((v, idx) => (
            <a
              key={`${v.url}-img-${idx}`}
              href={v.url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "block",
                borderRadius: 12,
                overflow: "hidden",
                border: "1px solid rgba(255,255,255,0.1)",
                background: "rgba(255,255,255,0.03)",
                textDecoration: "none",
                color: "inherit",
              }}
            >
              <img
                src={v.image || ""}
                alt={v.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const parent = e.currentTarget.closest("a");
                  if (parent) parent.style.display = "none";
                }}
                style={{
                  display: "block",
                  width: "100%",
                  height: extraVisuals.length === 1 ? 240 : 128,
                  objectFit: "cover",
                }}
              />
              <div
                style={{
                  padding: "6px 10px",
                  fontSize: 11.5,
                  opacity: 0.72,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {v.source || v.title}
              </div>
            </a>
          ))}
        </div>
      ) : null}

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
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className="ws-chat-model-tag">
              Learning Allied AI
            </span>
            {webSources.length > 0 ? (
              <span
                className="ws-pill"
                title="Click source links above to verify exact quotes"
                style={{
                  fontSize: 10.5,
                  padding: "1px 7px",
                  color: "#34d399",
                  borderColor: "rgba(16,185,129,0.35)",
                  background: "rgba(16,185,129,0.1)",
                }}
              >
                ✓ Receipt: {webSources.length} source{webSources.length === 1 ? "" : "s"}
              </span>
            ) : (
              <span
                className="ws-pill"
                title="Generated from model reasoning without live web citations — verify critical facts"
                style={{
                  fontSize: 10.5,
                  padding: "1px 7px",
                  color: "#fbbf24",
                  borderColor: "rgba(245,158,11,0.35)",
                  background: "rgba(245,158,11,0.1)",
                }}
              >
                No Web Receipt
              </span>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {takeaways.length > 0 ? (
              <button
                type="button"
                className="ws-chat-action-mini"
                onClick={() => setNoiseFilterOn((v) => !v)}
              >
                {noiseFilterOn ? "Show Full Answer" : "3-Takeaway Filter"}
              </button>
            ) : null}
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
