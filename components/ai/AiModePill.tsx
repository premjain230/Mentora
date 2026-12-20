"use client";

import React from "react";

export type AiMode = "chat" | "jarvis";

export function AiModePill({
  mode,
  onSwitch,
  onOpenTasks,
}: {
  mode: AiMode;
  onSwitch: (next: AiMode) => void;
  onOpenTasks?: () => void;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        width: "100%",
        marginTop: 14,
      }}
    >
      <div
        role="tablist"
        aria-label="Switch between Chat and Jarvis"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          padding: 4,
          borderRadius: 999,
          border: "1px solid var(--border-strong, rgba(255,255,255,0.12))",
          background: "rgba(24, 24, 28, 0.72)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "chat"}
          onClick={() => onSwitch("chat")}
          title="Normal AI conversations, research, coding & explanations"
          style={{
            padding: "6px 18px",
            borderRadius: 999,
            border: "none",
            fontSize: 13,
            fontWeight: 500,
            cursor: "pointer",
            background: mode === "chat" ? "rgba(255,255,255,0.16)" : "transparent",
            color: mode === "chat" ? "#ffffff" : "rgba(255,255,255,0.68)",
            transition: "all 0.16s ease",
            letterSpacing: "0.01em",
          }}
        >
          Chat
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "jarvis"}
          onClick={() => onSwitch("jarvis")}
          title="Jarvis personal assistant for plans, tasks, files & tools"
          style={{
            padding: "6px 18px",
            borderRadius: 999,
            border: "none",
            fontSize: 13,
            fontWeight: 500,
            cursor: "pointer",
            background: mode === "jarvis" ? "rgba(255,255,255,0.16)" : "transparent",
            color: mode === "jarvis" ? "#ffffff" : "rgba(255,255,255,0.68)",
            transition: "all 0.16s ease",
            letterSpacing: "0.01em",
          }}
        >
          Jarvis
        </button>
        {onOpenTasks && (
          <>
            <div
              style={{
                width: 1,
                height: 15,
                background: "rgba(255,255,255,0.14)",
                margin: "0 2px",
              }}
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={onOpenTasks}
              title="Discover available tasks, tools & integrations"
              style={{
                padding: "6px 14px",
                borderRadius: 999,
                border: "none",
                fontSize: 12.5,
                fontWeight: 500,
                cursor: "pointer",
                background: "transparent",
                color: "rgba(255,255,255,0.68)",
                transition: "all 0.16s ease",
                whiteSpace: "nowrap",
              }}
            >
              Tasks &amp; Browse
            </button>
          </>
        )}
      </div>
    </div>
  );
}
