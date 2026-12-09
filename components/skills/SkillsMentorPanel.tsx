"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  fetchMentorQuota,
  streamSkillMentor,
  type MentorQuotaInfo,
} from "@/lib/skills/client";
import {
  buildWorkspaceContextPayload,
  runQuickClientDiagnostics,
  type MentorMode,
} from "@/lib/skills/mentor-context";
import type { SkillFile, SkillRuntimeType } from "@/lib/skills/types";
import { MarkdownView } from "@/components/workspace/MarkdownView";

interface MentorMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

export interface MentorExternalTrigger {
  id: number;
  prompt: string;
  mode: MentorMode;
}

export function SkillsMentorPanel({
  categoryId,
  pathId,
  lessonId,
  lessonTitle,
  learningGoal,
  runtimeType,
  files,
  activeFilePath,
  stdout,
  stderr,
  errorLine,
  hasError,
  checkResults,
  staticHints = [],
  signedIn,
  externalTrigger,
}: {
  categoryId: string;
  pathId?: string;
  lessonId?: string;
  lessonTitle?: string;
  learningGoal?: string;
  runtimeType: SkillRuntimeType;
  files: SkillFile[];
  activeFilePath: string;
  stdout: string;
  stderr: string;
  errorLine?: number | null;
  hasError: boolean;
  checkResults?: Array<{ label: string; passed: boolean; detail?: string }>;
  staticHints?: string[];
  signedIn: boolean;
  externalTrigger?: MentorExternalTrigger | null;
}) {
  const [messages, setMessages] = useState<MentorMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "I am your Socratic AI Mentor. I read your active file, console output, and checks—ask for a hint, error diagnosis, or code review without spoilers.",
    },
  ]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [quota, setQuota] = useState<MentorQuotaInfo | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const lastTriggerRef = useRef<number>(0);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages.length, streaming]);

  const activeFile = files.find((f) => f.path === activeFilePath) || files[0];
  const quickTips = runQuickClientDiagnostics(activeFile);

  useEffect(() => {
    if (!signedIn) {
      setQuota(null);
      return;
    }
    fetchMentorQuota()
      .then((q) => {
        if (q) setQuota(q);
      })
      .catch(() => {});
  }, [signedIn]);

  const askMentor = useCallback(
    async (promptText: string, mode: MentorMode) => {
      const cleanPrompt = promptText.trim();
      if (!cleanPrompt || streaming) return;

      setErrorMsg("");
      if (!signedIn) {
        setErrorMsg(
          "Sign in to chat with the AI Mentor (20 free mentor turns/day included). Built-in hints & syntax diagnostics remain unlocked."
        );
        return;
      }

      const userMsg: MentorMessage = {
        id: `u_${Date.now()}`,
        role: "user",
        content: cleanPrompt,
      };
      const assistantId = `a_${Date.now()}`;
      const historySnapshot = messages
        .filter((m) => m.id !== "welcome")
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [
        ...prev,
        userMsg,
        { id: assistantId, role: "assistant", content: "" },
      ]);
      setInput("");
      setStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const ctx = buildWorkspaceContextPayload({
          categoryId,
          pathId,
          lessonId,
          lessonTitle,
          learningGoal,
          runtimeType,
          mentorMode: mode,
          files,
          activeFilePath,
          stdout,
          stderr,
          errorLine,
          hasError,
          checkResults,
        });

        await streamSkillMentor({
          message: cleanPrompt,
          history: historySnapshot,
          context: ctx,
          signal: controller.signal,
          onQuota: (q) => setQuota(q),
          onReset: () => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: "" } : m
              )
            );
          },
          onToken: (delta) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + delta } : m
              )
            );
          },
        });
      } catch (err: any) {
        if (err?.quota) setQuota(err.quota);
        const errText =
          err?.name === "AbortError"
            ? "Response stopped."
            : err?.message || "Could not reach AI Mentor right now.";
        setErrorMsg(errText);
        setMessages((prev) =>
          prev.filter((m) => m.id !== assistantId || m.content.trim().length > 0)
        );
      } finally {
        setStreaming(false);
        abortRef.current = null;
      }
    },
    [
      activeFilePath,
      categoryId,
      checkResults,
      errorLine,
      files,
      hasError,
      learningGoal,
      lessonId,
      lessonTitle,
      messages,
      pathId,
      runtimeType,
      signedIn,
      stderr,
      stdout,
      streaming,
    ]
  );

  useEffect(() => {
    if (!externalTrigger || externalTrigger.id === lastTriggerRef.current) return;
    lastTriggerRef.current = externalTrigger.id;
    void askMentor(externalTrigger.prompt, externalTrigger.mode);
  }, [externalTrigger, askMentor]);

  return (
    <div className="skills-mentor-panel" aria-label="AI Coding Mentor">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <strong style={{ fontSize: 13, color: "var(--text-primary)" }}>
            AI Mentor
          </strong>
          <span className="ws-pill">
            {activeFile?.path || "Workspace"} · {runtimeType.toUpperCase()}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {quota ? (
            <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              {quota.plan === "pro"
                ? "Pro · Unlimited"
                : `${quota.remainingToday ?? 0}/${quota.limitToday ?? 20} left`}
            </span>
          ) : !signedIn ? (
            <Link href="/login" style={{ fontSize: 11.5, color: "var(--accent)", fontWeight: 500 }}>
              Sign in (20 free/day)
            </Link>
          ) : null}
          {messages.length > 1 && (
            <button
              type="button"
              className="ws-btn ws-btn-ghost ws-btn-sm"
              onClick={() => setMessages((prev) => prev.slice(0, 1))}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {quickTips.length > 0 && (
        <div
          style={{
            padding: "8px 10px",
            borderRadius: 8,
            background: "rgba(245, 158, 11, 0.1)",
            border: "1px solid rgba(245, 158, 11, 0.3)",
            fontSize: 12,
            color: "var(--text-primary)",
          }}
        >
          <strong>Quick Check:</strong> {quickTips[0]}
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <button
          type="button"
          className="ws-btn ws-btn-sm"
          disabled={streaming}
          onClick={() =>
            askMentor(
              "Give me a concise Socratic hint for my next step without giving away the full answer.",
              "hint"
            )
          }
        >
          Nudge / Hint
        </button>
        <button
          type="button"
          className="ws-btn ws-btn-sm"
          disabled={streaming}
          onClick={() =>
            askMentor("Explain what my active file does step by step.", "explain")
          }
        >
          Explain Code
        </button>
        <button
          type="button"
          className={`ws-btn ws-btn-sm ${hasError ? "ws-btn-accent" : ""}`}
          disabled={streaming}
          onClick={() =>
            askMentor(
              stderr || hasError
                ? `Diagnose my error${errorLine ? ` around line ${errorLine}` : ""} and explain the root cause clearly.`
                : "Walk me through my current execution output and check results.",
              "debug"
            )
          }
        >
          {hasError ? "Debug Error" : "Check Output"}
        </button>
        <button
          type="button"
          className="ws-btn ws-btn-sm"
          disabled={streaming}
          onClick={() =>
            askMentor(
              "Review my code for readability, edge cases, and practical improvements.",
              "review"
            )
          }
        >
          Review
        </button>
      </div>

      <div className="skills-mentor-msgs" role="log" aria-live="polite">
        {messages.map((msg) => (
          <div key={msg.id} className={`skills-mentor-bubble ${msg.role}`}>
            {msg.role === "assistant" ? (
              msg.content ? (
                <MarkdownView content={msg.content} />
              ) : streaming ? (
                <span style={{ color: "var(--text-muted)", fontSize: 12.5 }}>Thinking...</span>
              ) : null
            ) : (
              msg.content
            )}
          </div>
        ))}
        <div ref={logEndRef} />
      </div>

      {errorMsg && (
        <div
          style={{
            padding: "8px 10px",
            borderRadius: 8,
            background: "rgba(239, 68, 68, 0.1)",
            border: "1px solid rgba(239, 68, 68, 0.3)",
            fontSize: 12.5,
            color: "var(--text-primary)",
          }}
        >
          {errorMsg}
          {staticHints.length > 0 && (
            <div style={{ marginTop: 6, color: "var(--text-secondary)" }}>
              <strong>Built-in Hint:</strong> {staticHints[0]}
            </div>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          askMentor(input, "hint");
        }}
        style={{ display: "flex", gap: 8 }}
      >
        <input
          type="text"
          className="ws-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your code, error, or concept..."
          aria-label="Ask AI Coding Mentor"
          style={{ flex: 1, padding: "7px 11px" }}
        />
        {streaming ? (
          <button
            type="button"
            className="ws-btn ws-btn-sm"
            onClick={() => abortRef.current?.abort()}
          >
            Stop
          </button>
        ) : (
          <button type="submit" className="ws-btn ws-btn-primary ws-btn-sm" disabled={!input.trim()}>
            Ask
          </button>
        )}
      </form>
    </div>
  );
}
