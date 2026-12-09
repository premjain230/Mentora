"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { initFirebase } from "@/lib/firebase";
import { buildSandboxedJsSrcdoc, buildSandboxedWebSrcdoc } from "@/lib/skills/web-bundler";
import { loadLocalSkillDraft, saveLocalSkillDraft, clearLocalSkillDraft } from "@/lib/skills/drafts";
import { recordLessonCompletion, saveSkillProject } from "@/lib/skills/client";
import { findSkillCategory } from "@/lib/skills/catalog";
import { recordMomentumWin } from "@/lib/skills/engagement";
import type { SkillFile, SkillLesson, SqlResultTable } from "@/lib/skills/types";
import { CodeEditorField } from "./CodeEditorField";
import { ConceptCheckCard } from "./ConceptCheckCard";
import { LessonInteractiveStudio } from "./LessonInteractiveStudio";
import { SkillsMentorPanel, type MentorExternalTrigger } from "./SkillsMentorPanel";
import { SqlResultView } from "./SqlResultView";
import { pyodideRunner, type CheckResult } from "./runners/PyodideRunner";

function langDotColor(lang: SkillFile["language"]): string {
  if (lang === "python") return "#3b82f6";
  if (lang === "html") return "#f97316";
  if (lang === "css") return "#06b6d4";
  if (lang === "javascript") return "#eab308";
  if (lang === "sql") return "#a855f7";
  return "#94a3b8";
}

function runtimeLabel(rt: SkillLesson["runtimeType"]): string {
  if (rt === "python") return "Python 3";
  if (rt === "sql") return "SQLite SQL";
  if (rt === "javascript") return "JavaScript";
  return "HTML / CSS / JS";
}

type MobileTab = "lesson" | "editor" | "output" | "mentor";
type LeftTab = "guide" | "challenge";
type RightDockTab = "output" | "mentor";

export function LessonWorkspaceEmbed({
  categoryId,
  pathId,
  lesson,
  prevLessonSlug,
  nextLessonSlug,
  lessonNumber,
  totalLessons,
}: {
  categoryId: string;
  pathId: string;
  lesson: SkillLesson;
  prevLessonSlug?: string | null;
  nextLessonSlug?: string | null;
  lessonNumber?: number;
  totalLessons?: number;
}) {
  const isCodingNative =
    categoryId === "programming" ||
    lesson.runtimeType === "sql" ||
    lesson.runtimeType === "javascript";

  const [labMode, setLabMode] = useState<"code" | "visual">(
    isCodingNative ? "code" : "visual"
  );
  const [focusMode, setFocusMode] = useState(false);
  const [leftTab, setLeftTab] = useState<LeftTab>("guide");
  const [dockTab, setDockTab] = useState<RightDockTab>("output");
  const [mobileTab, setMobileTab] = useState<MobileTab>(
    isCodingNative ? "editor" : "lesson"
  );

  const draftKey = `${pathId}:${lesson.id}`;
  const [files, setFiles] = useState<SkillFile[]>(lesson.starterFiles);
  const [activePath, setActivePath] = useState<string>(
    lesson.starterFiles[0]?.path || "main.py"
  );

  // Web / JS iframe runtime state
  const [webSrcdoc, setWebSrcdoc] = useState<string>("");
  const [webRunId, setWebRunId] = useState<string>("init");
  const [autoPreview, setAutoPreview] = useState<boolean>(true);
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [consoleLines, setConsoleLines] = useState<string[]>([]);

  // Python / SQL runtime state
  const [workerRunning, setWorkerRunning] = useState(false);
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [errorLine, setErrorLine] = useState<number | null>(null);
  const [sqlTables, setSqlTables] = useState<SqlResultTable[] | undefined>(undefined);
  const [stdinText, setStdinText] = useState("");
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null);

  // Checks, hints, mentor trigger & persistence
  const [checkResults, setCheckResults] = useState<CheckResult[]>([]);
  const [revealedHints, setRevealedHints] = useState(0);
  const [signedIn, setSignedIn] = useState(false);
  const [lessonPassed, setLessonPassed] = useState(false);
  const [winInfo, setWinInfo] = useState<{
    xpAwarded: number;
    comboNow: number;
    leveledUp: boolean;
    newLevel: number;
  } | null>(null);
  const [savingMsg, setSavingMsg] = useState("");
  const [savedProjectId, setSavedProjectId] = useState<string | undefined>(undefined);
  const [mentorTrigger, setMentorTrigger] = useState<MentorExternalTrigger | null>(null);

  const completedSentRef = useRef(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Reset & hydrate draft when lesson changes
  useEffect(() => {
    const codingDefault =
      categoryId === "programming" ||
      lesson.runtimeType === "sql" ||
      lesson.runtimeType === "javascript";
    setLabMode(codingDefault ? "code" : "visual");

    const draft = loadLocalSkillDraft(draftKey);
    if (draft?.files?.length) {
      setFiles(draft.files);
      setActivePath(draft.files[0].path);
      setSavedProjectId(draft.projectId);
    } else {
      setFiles(lesson.starterFiles);
      setActivePath(lesson.starterFiles[0]?.path || "main.py");
      setSavedProjectId(undefined);
    }
    completedSentRef.current = false;
    setLessonPassed(false);
    setWinInfo(null);
    setCheckResults([]);
    setConsoleLines([]);
    setStdout("");
    setStderr("");
    setErrorLine(null);
    setSqlTables(undefined);
    setLastDurationMs(null);
    setRevealedHints(0);
    setLeftTab("guide");
    setDockTab("output");

    let unsub: (() => void) | undefined;
    initFirebase()
      .then(({ auth }) => {
        if (!auth) return;
        setSignedIn(Boolean(auth.currentUser));
        unsub = auth.onAuthStateChanged((u) => setSignedIn(Boolean(u)));
      })
      .catch(() => {});

    return () => {
      if (unsub) unsub();
      pyodideRunner.stop();
    };
  }, [draftKey, lesson, categoryId]);

  // Debounced local draft auto-save
  useEffect(() => {
    const timer = setTimeout(
      () =>
        saveLocalSkillDraft(draftKey, {
          files,
          projectId: savedProjectId,
        }),
      350
    );
    return () => clearTimeout(timer);
  }, [draftKey, files, savedProjectId]);

  // Sandboxed iframe message listener (web + standalone javascript)
  useEffect(() => {
    if (lesson.runtimeType !== "web" && lesson.runtimeType !== "javascript") return;
    const onMessage = (ev: MessageEvent) => {
      if (iframeRef.current?.contentWindow && ev.source !== iframeRef.current.contentWindow) {
        return;
      }
      if (ev.origin !== "null" && ev.origin !== window.location.origin) {
        return;
      }
      const data = ev.data;
      if (!data || data.source !== "la-web-sandbox" || data.runId !== webRunId) return;
      if (data.type === "console" && data.payload) {
        const prefix = data.payload.level === "error" ? "[error] " : "";
        const msg = String(data.payload.message || "").slice(0, 500);
        setConsoleLines((prev) => [...prev.slice(-99), `${prefix}${msg}`]);
      } else if (data.type === "checks" && Array.isArray(data.payload)) {
        setCheckResults(data.payload);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [lesson.runtimeType, webRunId]);

  const runCode = useCallback(async () => {
    const t0 = performance.now();
    if (lesson.runtimeType === "web") {
      const nextId = `run_${Date.now()}`;
      setConsoleLines([]);
      setCheckResults([]);
      setErrorLine(null);
      setWebRunId(nextId);
      setWebSrcdoc(buildSandboxedWebSrcdoc(files, { runId: nextId, checks: lesson.checks }));
      setLastDurationMs(Math.max(1, Math.round(performance.now() - t0)));
      return;
    }

    if (lesson.runtimeType === "javascript") {
      const nextId = `js_${Date.now()}`;
      setConsoleLines([]);
      setCheckResults([]);
      setErrorLine(null);
      setWebRunId(nextId);
      setWebSrcdoc(
        buildSandboxedJsSrcdoc(files, {
          runId: nextId,
          checks: lesson.checks,
          entryFile: files[0]?.path || "main.js",
        })
      );
      setLastDurationMs(Math.max(1, Math.round(performance.now() - t0)));
      return;
    }

    if (lesson.runtimeType === "sql") {
      setWorkerRunning(true);
      setStdout("Executing SQL query...");
      setStderr("");
      setErrorLine(null);
      setSqlTables(undefined);
      setCheckResults([]);
      try {
        const res = await pyodideRunner.runSql({
          files,
          entryFile: files[0]?.path || "query.sql",
          checks: lesson.checks,
        });
        setStdout(res.stdout || "");
        setStderr(res.stderr || "");
        setSqlTables(res.tables);
        setCheckResults(res.checkResults);
        setLastDurationMs(res.durationMs || Math.round(performance.now() - t0));
      } finally {
        setWorkerRunning(false);
      }
      return;
    }

    // Python 3 execution via isolated Web Worker
    setWorkerRunning(true);
    setStdout("Running Python...");
    setStderr("");
    setErrorLine(null);
    setCheckResults([]);
    try {
      const res = await pyodideRunner.run({
        files,
        entryFile: files[0]?.path || "main.py",
        stdinText,
        checks: lesson.checks,
      });
      setStdout(res.stdout || "(No output printed)");
      setStderr(res.stderr || "");
      setErrorLine(res.errorLine ?? null);
      setCheckResults(res.checkResults);
      setLastDurationMs(res.durationMs || Math.round(performance.now() - t0));
    } finally {
      setWorkerRunning(false);
    }
  }, [files, lesson.checks, lesson.runtimeType, stdinText]);

  // Initial web preview mount & live auto-preview for HTML/CSS/JS
  useEffect(() => {
    if (labMode !== "code" || lesson.runtimeType !== "web") return;
    if (!webSrcdoc) {
      const initId = `init_${lesson.id}`;
      setWebRunId(initId);
      setWebSrcdoc(buildSandboxedWebSrcdoc(files, { runId: initId, checks: lesson.checks }));
      return;
    }
    if (!autoPreview) return;
    const timer = setTimeout(() => {
      const nextId = `live_${Date.now()}`;
      setConsoleLines([]);
      setWebRunId(nextId);
      setWebSrcdoc(buildSandboxedWebSrcdoc(files, { runId: nextId, checks: lesson.checks }));
    }, 550);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, labMode, lesson.id, lesson.runtimeType, autoPreview]);

  // Detect lesson completion when all checks pass
  useEffect(() => {
    if (!checkResults.length) return;
    const allPass = checkResults.every((c) => c.passed);
    if (allPass) {
      setLessonPassed(true);
      if (!completedSentRef.current) {
        completedSentRef.current = true;
        const win = recordMomentumWin({
          id: lesson.id,
          kind: "lesson",
          xpReward: lesson.isProject ? 40 : 25,
        });
        setWinInfo({
          xpAwarded: win.xpAwarded,
          comboNow: win.comboNow,
          leveledUp: win.leveledUp,
          newLevel: win.newLevel,
        });
        if (signedIn) {
          recordLessonCompletion({
            categoryId,
            pathId,
            lessonId: lesson.id,
          }).catch((err) => {
            setSavingMsg(err?.message || "Completed locally; cloud sync will retry later.");
          });
        }
      }
    } else {
      setLessonPassed(false);
    }
  }, [checkResults, signedIn, categoryId, pathId, lesson.id, lesson.isProject]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === activePath) || files[0],
    [files, activePath]
  );

  const handleFileChange = (nextContent: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.path === activeFile?.path ? { ...f, content: nextContent } : f))
    );
  };

  const handleReset = () => {
    clearLocalSkillDraft(draftKey);
    setFiles(lesson.starterFiles);
    setActivePath(lesson.starterFiles[0]?.path || "main.py");
    setCheckResults([]);
    setConsoleLines([]);
    setStdout("");
    setStderr("");
    setErrorLine(null);
    setSqlTables(undefined);
    setLessonPassed(false);
  };

  const handleSaveCloud = useCallback(async () => {
    if (!signedIn) {
      setSavingMsg("Sign in to save this project to your cloud workspace.");
      return;
    }
    setSavingMsg("Saving...");
    try {
      const res = await saveSkillProject({
        projectId: savedProjectId,
        title: `${lesson.title} — Practice`,
        description: lesson.summary,
        categoryId: categoryId as any,
        pathId,
        lessonId: lesson.id,
        runtimeType: lesson.runtimeType,
        entryFile: files[0]?.path || "main.py",
        files,
      });
      setSavedProjectId(res.project.id);
      setSavingMsg("Saved to workspace!");
    } catch (err: any) {
      setSavingMsg(err?.message || "Failed to save project.");
    }
  }, [categoryId, files, lesson.id, lesson.runtimeType, lesson.summary, lesson.title, pathId, savedProjectId, signedIn]);

  const handleDownloadActive = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeFile.path.split("/").pop() || "code.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const webStdoutText = consoleLines.join("\n");
  const webHasError = consoleLines.some((l) => l.startsWith("[error]"));
  const hasAnyError =
    lesson.runtimeType === "web" || lesson.runtimeType === "javascript"
      ? webHasError
      : Boolean(stderr);

  const passedCount = checkResults.filter((c) => c.passed).length;
  const totalCheckCount = lesson.checks.length;

  const triggerExplainError = () => {
    setDockTab("mentor");
    if (typeof window !== "undefined" && window.innerWidth <= 980) {
      setMobileTab("mentor");
    }
    setMentorTrigger({
      id: Date.now(),
      mode: "debug",
      prompt: errorLine
        ? `Help me understand why line ${errorLine} failed in ${activeFile?.path || "my code"}. Explain the root cause first without spoiling the entire answer.`
        : `Diagnose my current error or failing test check and point me to what to fix.`,
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {/* Workspace Focus Strip */}
      <div className="skills-ws-bar">
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", minWidth: 0 }}>
          {lessonNumber && totalLessons ? (
            <span className="ws-pill">
              Step {lessonNumber} / {totalLessons}
            </span>
          ) : null}
          <span className="ws-pill ws-pill-accent">{runtimeLabel(lesson.runtimeType)}</span>
          {lesson.isProject && <span className="ws-pill ws-pill-ok">Capstone Build</span>}
          {lessonPassed && <span className="ws-pill ws-pill-ok">Completed ✓</span>}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {!isCodingNative && (
            <div className="skills-segmented" role="group" aria-label="Lab mode">
              <button
                type="button"
                className={`skills-seg-btn ${labMode === "visual" ? "active" : ""}`}
                onClick={() => setLabMode("visual")}
              >
                Interactive Lab
              </button>
              <button
                type="button"
                className={`skills-seg-btn ${labMode === "code" ? "active" : ""}`}
                onClick={() => setLabMode("code")}
              >
                Code Sandbox
              </button>
            </div>
          )}

          <button
            type="button"
            className="ws-btn ws-btn-sm ws-desktop-only"
            onClick={() => setFocusMode((f) => !f)}
            title="Toggle distraction-free workspace"
          >
            {focusMode ? "Show Guide" : "Focus IDE"}
          </button>
        </div>
      </div>

      {/* Mobile Tab Switcher */}
      <div className="skills-mobile-tabs" role="tablist" aria-label="Workspace views">
        {(labMode === "code"
          ? (["lesson", "editor", "output", "mentor"] as MobileTab[])
          : (["lesson", "editor", "mentor"] as MobileTab[])
        ).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={mobileTab === tab}
            className={`skills-mobile-tab ${mobileTab === tab ? "active" : ""}`}
            onClick={() => setMobileTab(tab)}
          >
            {tab === "lesson"
              ? "Guide"
              : tab === "editor"
              ? labMode === "code"
                ? "Code"
                : "Interactive Lab"
              : tab === "output"
              ? `Output${hasAnyError ? " !" : ""}`
              : "AI Mentor"}
          </button>
        ))}
      </div>

      <div className={`skills-lesson-shell ${focusMode ? "focus-mode" : ""}`}>
        {/* Left Pane: Guide + Intuition Check + Challenge */}
        {!focusMode && (
          <section
            className={`skills-lesson-pane ${mobileTab !== "lesson" ? "skills-mobile-hidden" : ""}`}
            aria-label="Lesson instructions"
          >
            <div className="skills-pane-header">
              <div className="skills-segmented" role="tablist" aria-label="Lesson sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftTab === "guide"}
                  className={`skills-seg-btn ${leftTab === "guide" ? "active" : ""}`}
                  onClick={() => setLeftTab("guide")}
                >
                  Concept &amp; Guide
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftTab === "challenge"}
                  className={`skills-seg-btn ${leftTab === "challenge" ? "active" : ""}`}
                  onClick={() => setLeftTab("challenge")}
                >
                  Challenge ({passedCount}/{totalCheckCount})
                </button>
              </div>
              <span className="ws-pill">{lesson.estimatedMinutes} min</span>
            </div>

            <div style={{ padding: "16px 18px", overflowY: "auto", flex: "1 1 auto" }}>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--accent)", marginBottom: 4 }}>
                {lesson.moduleTitle}
              </div>
              <h1 style={{ fontSize: 19, margin: "0 0 6px", lineHeight: 1.25, color: "var(--text-primary)" }}>
                {lesson.title}
              </h1>
              <p style={{ fontSize: 13, lineHeight: 1.55, color: "var(--text-secondary)", margin: "0 0 14px" }}>
                {lesson.summary}
              </p>

              {leftTab === "guide" ? (
                <>
                  {/* Goal summary banner */}
                  <div className="skills-goal-box">
                    <div className="skills-goal-eyebrow">Your Goal</div>
                    <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: "var(--text-primary)", fontWeight: 500 }}>
                      {lesson.challengePrompt}
                    </p>
                  </div>

                  {/* Brilliant-style Intuition Check */}
                  {lesson.conceptCheck && <ConceptCheckCard check={lesson.conceptCheck} />}

                  {lesson.explanationBlocks.map((block) => (
                    <div key={block.heading} style={{ marginBottom: 16 }}>
                      <h2 style={{ fontSize: 14.5, margin: "0 0 6px", color: "var(--text-primary)" }}>
                        {block.heading}
                      </h2>
                      {block.paragraphs.map((p, idx) => (
                        <p key={idx} style={{ fontSize: 13, lineHeight: 1.6, color: "var(--text-secondary)", margin: "0 0 8px" }}>
                          {p}
                        </p>
                      ))}
                      {block.codeExample && (
                        <div className="skills-code-example">
                          <div className="skills-code-example-head">
                            <span>{block.codeExample.title}</span>
                            <span>{block.codeExample.language}</span>
                          </div>
                          <pre><code>{block.codeExample.code}</code></pre>
                        </div>
                      )}
                      {block.tip && (
                        <div className="skills-tip-box">
                          <strong>Tip:</strong> {block.tip}
                        </div>
                      )}
                    </div>
                  ))}
                </>
              ) : (
                <>
                  <div className="skills-goal-box">
                    <div className="skills-goal-eyebrow">Implementation Brief</div>
                    <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: "var(--text-primary)", fontWeight: 500 }}>
                      {lesson.challengePrompt}
                    </p>
                  </div>

                  {lesson.hints.length > 0 && (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", marginBottom: 6 }}>
                        Progressive Hints
                      </div>
                      {lesson.hints.slice(0, revealedHints).map((hint, idx) => (
                        <div key={idx} className="skills-hint-card">
                          <strong>Hint {idx + 1}:</strong> {hint}
                        </div>
                      ))}
                      {revealedHints < lesson.hints.length && (
                        <button
                          type="button"
                          className="ws-btn ws-btn-sm"
                          onClick={() => setRevealedHints((n) => n + 1)}
                        >
                          Reveal Hint ({revealedHints}/{lesson.hints.length})
                        </button>
                      )}
                    </div>
                  )}

                  {lesson.objectives.length > 0 && (
                    <div style={{ marginBottom: 14 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>
                        Skills Practiced
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18, color: "var(--text-secondary)", fontSize: 12.5, lineHeight: 1.6 }}>
                        {lesson.objectives.map((obj) => (
                          <li key={obj}>{obj}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {lesson.commonMistakes.length > 0 && (
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>
                        Watch Out For
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18, color: "var(--text-secondary)", fontSize: 12.5, lineHeight: 1.6 }}>
                        {lesson.commonMistakes.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", paddingTop: 14, marginTop: 14, borderTop: "1px solid var(--border)" }}>
                {prevLessonSlug ? (
                  <Link href={`/skills/${categoryId}/${pathId}/${prevLessonSlug}`} className="ws-btn ws-btn-sm">
                    ← Previous
                  </Link>
                ) : (
                  <Link href={`/skills/${categoryId}/${pathId}`} className="ws-btn ws-btn-sm">
                    ← Syllabus
                  </Link>
                )}
                {nextLessonSlug ? (
                  <Link href={`/skills/${categoryId}/${pathId}/${nextLessonSlug}`} className="ws-btn ws-btn-primary ws-btn-sm">
                    Next Step →
                  </Link>
                ) : isCodingNative ? (
                  <Link href="/skills/studio" className="ws-btn ws-btn-primary ws-btn-sm">
                    Open Code Studio →
                  </Link>
                ) : (
                  <Link href={`/skills/${categoryId}`} className="ws-btn ws-btn-primary ws-btn-sm">
                    Back to {findSkillCategory(categoryId)?.name || categoryId} →
                  </Link>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Right Pane: IDE / Visual Lab + Output + Docked AI Mentor */}
        <section
          className={`skills-lesson-pane ${mobileTab === "lesson" ? "skills-mobile-hidden" : ""}`}
          aria-label={labMode === "code" ? "Interactive coding workspace" : "Interactive learning lab"}
        >
          {labMode === "code" ? (
            <>
              <div className="skills-pane-header">
                <div className="skills-file-tabs" role="tablist" aria-label="Project files">
                  {files.map((f) => (
                    <button
                      key={f.path}
                      type="button"
                      role="tab"
                      aria-selected={f.path === activeFile?.path}
                      className={`skills-file-tab ${f.path === activeFile?.path ? "active" : ""}`}
                      onClick={() => setActivePath(f.path)}
                    >
                      <span
                        className="skills-lang-dot"
                        style={{ background: langDotColor(f.language) }}
                        aria-hidden="true"
                      />
                      {f.path}
                    </button>
                  ))}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  {lesson.runtimeType === "web" && (
                    <button
                      type="button"
                      className={`ws-btn ws-btn-sm ${autoPreview ? "ws-btn-accent" : ""}`}
                      onClick={() => setAutoPreview((v) => !v)}
                      title="Automatically refresh HTML/CSS/JS preview while typing"
                    >
                      Live {autoPreview ? "On" : "Off"}
                    </button>
                  )}

                  {workerRunning ? (
                    <button
                      type="button"
                      className="ws-btn ws-btn-sm"
                      onClick={() => pyodideRunner.stop()}
                    >
                      Stop
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ws-btn ws-btn-primary ws-btn-sm"
                      onClick={() => {
                        runCode();
                        setDockTab("output");
                        if (typeof window !== "undefined" && window.innerWidth <= 980) {
                          setMobileTab("output");
                        }
                      }}
                      title="Run and check code (Ctrl+Enter)"
                    >
                      Run &amp; Check ▶
                    </button>
                  )}
                  <button type="button" className="ws-btn ws-btn-sm" onClick={handleSaveCloud}>
                    Save
                  </button>
                  <button type="button" className="ws-btn ws-btn-sm" onClick={handleDownloadActive}>
                    Export
                  </button>
                  <button type="button" className="ws-btn ws-btn-sm" onClick={handleReset}>
                    Reset
                  </button>
                </div>
              </div>

              {savingMsg && (
                <div style={{ padding: "6px 14px", fontSize: 12.5, background: "var(--accent-soft)", color: "var(--text-primary)" }}>
                  {savingMsg}{" "}
                  {!signedIn && (
                    <Link href="/login" style={{ color: "var(--accent)", fontWeight: 600 }}>
                      Log in →
                    </Link>
                  )}
                </div>
              )}

              {/* Editor */}
              <div className={mobileTab !== "editor" ? "skills-mobile-hidden" : ""}>
                {activeFile && (
                  <CodeEditorField
                    file={activeFile}
                    onChange={handleFileChange}
                    onRun={() => {
                      runCode();
                      setDockTab("output");
                    }}
                    onSave={handleSaveCloud}
                    errorLine={errorLine}
                    height="clamp(230px, 38dvh, 340px)"
                  />
                )}
              </div>

              {/* Error Diagnostic Bar */}
              {hasAnyError && (
                <div className="skills-error-bar" role="alert">
                  <span style={{ fontSize: 12.5 }}>
                    {errorLine
                      ? `Error on line ${errorLine} in ${activeFile?.path || "code"}`
                      : "Runtime error detected"}
                  </span>
                  <button
                    type="button"
                    className="ws-btn ws-btn-sm"
                    onClick={triggerExplainError}
                  >
                    Explain Error with AI Mentor →
                  </button>
                </div>
              )}

              {/* Dock Header: Output & Checks vs AI Mentor */}
              <div className="skills-pane-header skills-desktop-only-flex" style={{ borderTop: "1px solid var(--border)" }}>
                <div className="skills-segmented" role="tablist" aria-label="Workspace output dock">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={dockTab === "output"}
                    className={`skills-seg-btn ${dockTab === "output" ? "active" : ""}`}
                    onClick={() => setDockTab("output")}
                  >
                    Output &amp; Checks{totalCheckCount > 0 ? ` (${passedCount}/${totalCheckCount})` : ""}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={dockTab === "mentor"}
                    className={`skills-seg-btn ${dockTab === "mentor" ? "active" : ""}`}
                    onClick={() => setDockTab("mentor")}
                  >
                    AI Mentor
                  </button>
                </div>
                {lastDurationMs !== null && (
                  <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                    Ran in {lastDurationMs}ms
                  </span>
                )}
              </div>

              {/* Output / Live Preview + Automated Checks */}
              <div
                className={`skills-output-grid ${
                  mobileTab !== "output" ? "skills-mobile-hidden" : ""
                } ${dockTab !== "output" ? "skills-desktop-hidden" : ""}`}
              >
                {lesson.runtimeType === "web" ? (
                  <div>
                    <div className="skills-output-subbar">
                      <span>Live Isolated Preview</span>
                      <div className="skills-segmented" role="group" aria-label="Preview viewport">
                        <button
                          type="button"
                          className={`skills-seg-btn ${previewViewport === "desktop" ? "active" : ""}`}
                          onClick={() => setPreviewViewport("desktop")}
                        >
                          Desktop
                        </button>
                        <button
                          type="button"
                          className={`skills-seg-btn ${previewViewport === "mobile" ? "active" : ""}`}
                          onClick={() => setPreviewViewport("mobile")}
                        >
                          Mobile 375px
                        </button>
                      </div>
                    </div>
                    <div className={`skills-preview-stage ${previewViewport === "mobile" ? "is-mobile" : ""}`}>
                      <iframe
                        ref={iframeRef}
                        title="Live HTML/CSS/JS Preview"
                        className="skills-preview-iframe"
                        sandbox="allow-scripts"
                        srcDoc={webSrcdoc}
                      />
                    </div>
                    {consoleLines.length > 0 && (
                      <div className="skills-console-box" aria-label="Browser console output">
                        {consoleLines.join("\n")}
                      </div>
                    )}
                  </div>
                ) : lesson.runtimeType === "javascript" ? (
                  <div>
                    <div className="skills-output-subbar">
                      <span>JavaScript Console Output</span>
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Isolated Sandbox</span>
                    </div>
                    <iframe
                      ref={iframeRef}
                      title="JavaScript Execution Sandbox"
                      sandbox="allow-scripts"
                      srcDoc={webSrcdoc}
                      style={{ display: "none" }}
                    />
                    <div className="skills-console-box" aria-label="JavaScript execution output">
                      {consoleLines.length > 0
                        ? consoleLines.join("\n")
                        : "Click 'Run & Check ▶' (or Ctrl+Enter) to execute JavaScript."}
                    </div>
                  </div>
                ) : lesson.runtimeType === "sql" ? (
                  <div>
                    <div className="skills-output-subbar">
                      <span>SQLite Query Result</span>
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>In-Memory Relational DB</span>
                    </div>
                    <SqlResultView tables={sqlTables} stdout={stdout} stderr={stderr} />
                  </div>
                ) : (
                  <div>
                    <div className="skills-output-subbar">
                      <span>Python 3 Console</span>
                      <input
                        type="text"
                        className="ws-input"
                        value={stdinText}
                        onChange={(e) => setStdinText(e.target.value)}
                        placeholder="Optional stdin..."
                        aria-label="Optional Python standard input"
                        style={{
                          fontSize: 12,
                          padding: "3px 8px",
                          width: "min(160px, 100%)",
                          flex: "0 1 160px",
                        }}
                      />
                    </div>
                    <div className="skills-console-box" aria-label="Python execution output">
                      {stdout || "Click 'Run & Check ▶' (or Ctrl+Enter) to execute Python in your browser."}
                      {stderr ? `\n\n--- Error ---\n${stderr}` : ""}
                    </div>
                  </div>
                )}

                {/* Checks + Victory Banner */}
                <div className="skills-checks-list">
                  {lessonPassed && winInfo && (
                    <div className="skills-victory-banner" role="status">
                      <div>
                        <strong style={{ fontSize: 13.5, color: "var(--text-primary)" }}>
                          Step Verified ·{" "}
                          {winInfo.xpAwarded > 0 ? `+${winInfo.xpAwarded} XP` : "All Checks Passed"}
                        </strong>
                        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                          {winInfo.leveledUp
                            ? `Level ${winInfo.newLevel} reached.`
                            : winInfo.comboNow > 1
                            ? `${winInfo.comboNow}x streak active.`
                            : "Ready for the next step."}
                        </div>
                      </div>
                      {nextLessonSlug ? (
                        <Link
                          href={`/skills/${categoryId}/${pathId}/${nextLessonSlug}`}
                          className="ws-btn ws-btn-primary ws-btn-sm"
                        >
                          Next Lesson →
                        </Link>
                      ) : (
                        <Link href="/skills/studio" className="ws-btn ws-btn-primary ws-btn-sm">
                          Open Code Studio →
                        </Link>
                      )}
                    </div>
                  )}

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ fontSize: 12.5, color: "var(--text-primary)" }}>Automated Checks</strong>
                    {lessonPassed && (
                      <span className="ws-pill ws-pill-ok">All Passed ✓</span>
                    )}
                  </div>
                  {lesson.checks.map((chk) => {
                    const res = checkResults.find((r) => r.id === chk.id);
                    const stateClass = res ? (res.passed ? "pass" : "fail") : "";
                    return (
                      <div key={chk.id} className={`skills-check-item ${stateClass}`}>
                        <span aria-hidden="true">{res ? (res.passed ? "✓" : "✕") : "○"}</span>
                        <span>
                          {chk.label}
                          {res && !res.passed && res.detail ? ` — ${res.detail}` : ""}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className={mobileTab !== "editor" ? "skills-mobile-hidden" : ""}>
              <LessonInteractiveStudio
                lessonId={lesson.id}
                categoryId={categoryId}
                onChecksEvaluated={(results) => setCheckResults(results)}
              />
              <div className="skills-checks-list">
                {lessonPassed && winInfo && (
                  <div className="skills-victory-banner" role="status">
                    <div>
                      <strong style={{ fontSize: 13.5, color: "var(--text-primary)" }}>
                        Step Verified ·{" "}
                        {winInfo.xpAwarded > 0 ? `+${winInfo.xpAwarded} XP` : "All Checks Passed"}
                      </strong>
                      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                        {winInfo.leveledUp
                          ? `Level ${winInfo.newLevel} reached.`
                          : "Ready for the next step."}
                      </div>
                    </div>
                    {nextLessonSlug ? (
                      <Link
                        href={`/skills/${categoryId}/${pathId}/${nextLessonSlug}`}
                        className="ws-btn ws-btn-primary ws-btn-sm"
                      >
                        Continue Next Step →
                      </Link>
                    ) : (
                      <Link href={`/skills/${categoryId}`} className="ws-btn ws-btn-primary ws-btn-sm">
                        Explore Category Lab →
                      </Link>
                    )}
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: 12.5, color: "var(--text-primary)" }}>Step Checks</strong>
                  {lessonPassed && (
                    <span className="ws-pill ws-pill-ok">All Passed ✓</span>
                  )}
                </div>
                {checkResults.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                    Adjust the interactive controls above and click <strong>Check Step ▶</strong>.
                  </div>
                ) : (
                  checkResults.map((res) => (
                    <div key={res.id} className={`skills-check-item ${res.passed ? "pass" : "fail"}`}>
                      <span aria-hidden="true">{res.passed ? "✓" : "✕"}</span>
                      <span>{res.label}</span>
                    </div>
                  ))
                )}
              </div>

              <div className="skills-pane-header skills-desktop-only-flex" style={{ borderTop: "1px solid var(--border)" }}>
                <strong style={{ fontSize: 12.5, color: "var(--text-primary)" }}>
                  Need guidance on this exercise?
                </strong>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => setDockTab((d) => (d === "mentor" ? "output" : "mentor"))}
                >
                  {dockTab === "mentor" ? "Hide AI Mentor" : "Open AI Mentor"}
                </button>
              </div>
            </div>
          )}

          {/* Contextual AI Mentor Dock */}
          <div
            className={`${mobileTab !== "mentor" ? "skills-mobile-hidden" : ""} ${
              labMode === "code"
                ? dockTab !== "mentor"
                  ? "skills-desktop-hidden"
                  : ""
                : dockTab !== "mentor"
                ? "skills-desktop-hidden"
                : ""
            }`}
          >
            <SkillsMentorPanel
              categoryId={categoryId}
              pathId={pathId}
              lessonId={lesson.id}
              lessonTitle={lesson.title}
              learningGoal={lesson.challengePrompt}
              runtimeType={lesson.runtimeType}
              files={files}
              activeFilePath={activeFile?.path || "main.py"}
              stdout={
                lesson.runtimeType === "web" || lesson.runtimeType === "javascript"
                  ? webStdoutText
                  : stdout
              }
              stderr={
                lesson.runtimeType === "web" || lesson.runtimeType === "javascript"
                  ? webHasError
                    ? webStdoutText
                    : ""
                  : stderr
              }
              errorLine={errorLine}
              hasError={hasAnyError}
              checkResults={checkResults.map((c) => ({
                label: c.label,
                passed: c.passed,
                detail: c.detail,
              }))}
              staticHints={lesson.hints}
              signedIn={signedIn}
              externalTrigger={mentorTrigger}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
