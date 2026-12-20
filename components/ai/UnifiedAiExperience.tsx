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
      <style>{`
        .la-ai-mode-pill {
          position: fixed;
          bottom: 18px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 45;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px;
          border-radius: 999px;
          border: 1px solid var(--border-strong, rgba(255,255,255,0.12));
          background: rgba(18, 18, 22, 0.90);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          box-shadow: 0 8px 28px rgba(0, 0, 0, 0.34);
          max-width: calc(100vw - 24px);
        }
        .la-ai-mode-content {
          flex: 1;
          min-height: 0;
          padding-bottom: 72px;
        }
        @media (max-width: 880px) {
          .la-ai-mode-pill {
            bottom: calc(env(safe-area-inset-bottom, 0px) + 74px);
          }
          .la-ai-mode-content {
            padding-bottom: 132px;
          }
        }
      `}</style>

      {/* Unified AI Experience Content */}
      <div className="la-ai-mode-content">
        {mode === "jarvis" ? <JarvisWorkspaceView /> : <GeneralChatView />}
      </div>

      {/* Floating Pill Switcher: Chat | Jarvis | Tasks & Browse */}
      <nav
        className="la-ai-mode-pill"
        aria-label="Switch between Chat, Jarvis, and Tasks & Browse"
      >
        <div role="tablist" aria-label="AI mode" style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "chat"}
            onClick={() => switchMode("chat")}
            title="Normal AI conversations, research, coding & explanations"
            style={{
              padding: "7px 18px",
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
            onClick={() => switchMode("jarvis")}
            title="Jarvis personal AI assistant for plans, tasks, files & actions"
            style={{
              padding: "7px 18px",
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
        </div>
        <div style={{ width: 1, height: 16, background: "rgba(255,255,255,0.14)", margin: "0 2px" }} aria-hidden="true" />
        <button
          type="button"
          onClick={() => setTasksOpen((v) => !v)}
          aria-expanded={tasksOpen}
          title="Discover available tasks, tools & integrations"
          style={{
            padding: "7px 14px",
            borderRadius: 999,
            border: "none",
            fontSize: 12.5,
            fontWeight: 500,
            cursor: "pointer",
            background: tasksOpen ? "rgba(255,255,255,0.16)" : "transparent",
            color: tasksOpen ? "#ffffff" : "rgba(255,255,255,0.68)",
            transition: "all 0.16s ease",
            whiteSpace: "nowrap",
          }}
        >
          Tasks &amp; Browse
        </button>
      </nav>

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
                  Discover what Learning Allied AI can actually do. Pick a task to open it in Chat or Task (Jarvis).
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
    </div>
  );
}
