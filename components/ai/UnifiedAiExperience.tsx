"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { GeneralChatView } from "@/components/workspace/GeneralChatView";
import { JarvisWorkspaceView } from "@/components/jarvis/JarvisWorkspaceView";

export type AiExperienceMode = "chat" | "jarvis";

interface TaskTemplate {
  id: string;
  title: string;
  description: string;
  prompt: string;
  recommendedMode: AiExperienceMode;
  category: "Personal Assistant" | "Research & Web" | "Coding & Skills" | "Integrations";
  requiresConnection?: "google";
}

const TASK_TEMPLATES: TaskTemplate[] = [
  {
    id: "next-step",
    title: "What should I work on next?",
    description: "Check your real plans, unfinished tasks, and recent progress to pick the highest-impact next step.",
    prompt: "What should I work on next based on my current plans and tasks?",
    recommendedMode: "jarvis",
    category: "Personal Assistant",
  },
  {
    id: "project-summary",
    title: "Summarize my active plans",
    description: "Get a grounded summary of your active plans, upcoming milestones, and completion progress.",
    prompt: "Summarize my upcoming plans and show the progress of my current projects.",
    recommendedMode: "jarvis",
    category: "Personal Assistant",
  },
  {
    id: "seven-day-plan",
    title: "Create a 7-day action plan",
    description: "Organize unfinished work into a realistic seven-day schedule.",
    prompt: "Help me organize my unfinished tasks into a realistic plan for the next seven days.",
    recommendedMode: "jarvis",
    category: "Personal Assistant",
  },
  {
    id: "competitor-research",
    title: "Research & compare options",
    description: "Use web research to gather sources, compare approaches, and separate verified facts from assumptions.",
    prompt: "Help me research competitors and compare their strengths, pricing, and positioning with verified sources.",
    recommendedMode: "chat",
    category: "Research & Web",
  },
  {
    id: "explain-concept",
    title: "Deep explanation or coding help",
    description: "Ask questions, debug code, brainstorm ideas, or explore complex topics step by step.",
    prompt: "Explain how authentication, sessions, and server-authoritative permissions work together with clear examples.",
    recommendedMode: "chat",
    category: "Coding & Skills",
  },
  {
    id: "google-workspace",
    title: "Check Google Workspace integration",
    description: "Connect Google Calendar/Drive/Gmail to allow authorized actions through Jarvis.",
    prompt: "What Google Workspace actions are currently available for my account?",
    recommendedMode: "jarvis",
    category: "Integrations",
    requiresConnection: "google",
  },
];

export function UnifiedAiExperience({
  initialMode = "chat",
}: {
  initialMode?: AiExperienceMode;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlMode = searchParams?.get("mode");
  const resolvedInitial: AiExperienceMode =
    urlMode === "jarvis" ? "jarvis" : urlMode === "chat" ? "chat" : initialMode;

  const [mode, setMode] = useState<AiExperienceMode>(resolvedInitial);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [googleConnected, setGoogleConnected] = useState<boolean | null>(null);

  useEffect(() => {
    if (urlMode === "jarvis" || urlMode === "chat") {
      setMode(urlMode);
    }
  }, [urlMode]);

  useEffect(() => {
    if (!tasksOpen || googleConnected !== null) return;
    fetch("/api/integrations/google/status", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setGoogleConnected(Boolean(d?.connected)))
      .catch(() => setGoogleConnected(false));
  }, [tasksOpen, googleConnected]);

  const switchMode = (next: AiExperienceMode) => {
    setMode(next);
    const params = new URLSearchParams(searchParams?.toString() || "");
    params.set("mode", next);
    const targetPath = next === "jarvis" ? "/chat?mode=jarvis" : "/chat?mode=chat";
    router.replace(targetPath, { scroll: false });
  };

  const launchTask = (tpl: TaskTemplate) => {
    setTasksOpen(false);
    setMode(tpl.recommendedMode);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem("la_prefill_prompt", tpl.prompt);
      } catch {}
    }
    const targetPath =
      tpl.recommendedMode === "jarvis" ? "/chat?mode=jarvis" : "/chat?mode=chat";
    router.replace(targetPath, { scroll: false });
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(tpl.prompt).catch(() => {});
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: "100vh", position: "relative" }}>
      {/* Unified AI Mode Header */}
      <header
        aria-label="AI Experience Mode"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 30,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "10px 18px",
          borderBottom: "1px solid var(--border, rgba(127,127,127,0.18))",
          background: "var(--bg-primary, var(--bg))",
          backdropFilter: "blur(12px)",
          flexWrap: "wrap",
        }}
      >
        <div
          role="tablist"
          aria-label="Switch AI mode"
          style={{
            display: "inline-flex",
            alignItems: "center",
            padding: 3,
            borderRadius: 12,
            border: "1px solid var(--border, rgba(127,127,127,0.2))",
            background: "var(--bg-subtle, rgba(127,127,127,0.08))",
            gap: 2,
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "chat"}
            onClick={() => switchMode("chat")}
            style={{
              padding: "6px 14px",
              borderRadius: 9,
              border: "none",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              background: mode === "chat" ? "var(--bg-elevated, #ffffff)" : "transparent",
              color: mode === "chat" ? "var(--text-primary)" : "var(--text-secondary, #71717a)",
              boxShadow: mode === "chat" ? "0 1px 4px rgba(0,0,0,0.12)" : "none",
              transition: "all 0.15s ease",
            }}
          >
            Chat
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "jarvis"}
            onClick={() => switchMode("jarvis")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 14px",
              borderRadius: 9,
              border: "none",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              background: mode === "jarvis" ? "var(--bg-elevated, #ffffff)" : "transparent",
              color: mode === "jarvis" ? "var(--text-primary)" : "var(--text-secondary, #71717a)",
              boxShadow: mode === "jarvis" ? "0 1px 4px rgba(0,0,0,0.12)" : "none",
              transition: "all 0.15s ease",
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: mode === "jarvis" ? "#10b981" : "currentColor",
                opacity: mode === "jarvis" ? 1 : 0.45,
              }}
            />
            Jarvis
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 12, color: "var(--text-secondary, #71717a)" }}>
            {mode === "chat"
              ? "Conversations, research, coding & explanations"
              : "Personal assistant with your real plans, tasks & tools"}
          </span>
          <button
            type="button"
            onClick={() => setTasksOpen((v) => !v)}
            aria-expanded={tasksOpen}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 12px",
              borderRadius: 10,
              border: "1px solid var(--border-strong, var(--border))",
              background: tasksOpen ? "var(--accent, #18181b)" : "transparent",
              color: tasksOpen ? "#ffffff" : "var(--text-primary)",
              fontSize: 12.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <span>Tasks &amp; Browse</span>
          </button>
        </div>
      </header>

      {/* Tasks / Browse & Ask Drawer */}
      {tasksOpen && (
        <div
          role="dialog"
          aria-label="Tasks and Browse & Ask"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 60,
            display: "flex",
            justifyContent: "flex-end",
            background: "rgba(0,0,0,0.42)",
          }}
          onClick={() => setTasksOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(440px, 100vw)",
              height: "100%",
              background: "var(--bg-elevated, #18181b)",
              color: "var(--text-primary)",
              borderLeft: "1px solid var(--border)",
              padding: 20,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Tasks / Browse &amp; Ask</h2>
                <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary, #71717a)", lineHeight: 1.5 }}>
                  Discover what Learning Allied AI can actually do. Pick a task to open it in Chat or Jarvis.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTasksOpen(false)}
                aria-label="Close Tasks & Browse"
                style={{ background: "none", border: "none", color: "inherit", fontSize: 20, cursor: "pointer", padding: "0 4px" }}
              >
                ×
              </button>
            </div>

            <div
              style={{
                padding: "10px 12px",
                borderRadius: 12,
                border: "1px solid var(--border)",
                background: "var(--bg-subtle, rgba(127,127,127,0.08))",
                fontSize: 12,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span>Google Workspace Integration</span>
              <span style={{ fontWeight: 600, color: googleConnected ? "#10b981" : "var(--text-secondary, #71717a)" }}>
                {googleConnected === true ? "Connected" : googleConnected === false ? "Not connected" : "Checking..."}
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {TASK_TEMPLATES.map((tpl) => {
                const blocked = tpl.requiresConnection === "google" && googleConnected === false;
                return (
                  <div
                    key={tpl.id}
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: "1px solid var(--border)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", opacity: 0.6 }}>
                        {tpl.category}
                      </span>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 600,
                          padding: "2px 7px",
                          borderRadius: 999,
                          background: "var(--bg-subtle, rgba(127,127,127,0.12))",
                        }}
                      >
                        {tpl.recommendedMode === "jarvis" ? "Jarvis" : "Chat"}
                      </span>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{tpl.title}</div>
                    <div style={{ fontSize: 12.5, color: "var(--text-secondary, #71717a)", lineHeight: 1.45 }}>
                      {tpl.description}
                    </div>
                    <div style={{ marginTop: 4, display: "flex", gap: 8, alignItems: "center" }}>
                      {blocked ? (
                        <Link
                          href="/settings"
                          style={{ fontSize: 12.5, fontWeight: 600, color: "var(--accent, #6366f1)", textDecoration: "none" }}
                        >
                          Connect in Settings →
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => launchTask(tpl)}
                          style={{
                            padding: "6px 12px",
                            borderRadius: 8,
                            border: "1px solid var(--border-strong, var(--border))",
                            background: "var(--text-primary)",
                            color: "var(--bg-primary, #000)",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Use in {tpl.recommendedMode === "jarvis" ? "Jarvis" : "Chat"} (copies prompt)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      {/* Active Unified View */}
      <div style={{ flex: 1, minHeight: 0 }}>
        {mode === "jarvis" ? <JarvisWorkspaceView /> : <GeneralChatView />}
      </div>
    </div>
  );
}
