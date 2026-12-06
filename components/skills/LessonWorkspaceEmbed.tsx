"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { initFirebase } from "@/lib/firebase";
import { buildSandboxedWebSrcdoc } from "@/lib/skills/web-bundler";
import { loadLocalSkillDraft, saveLocalSkillDraft, clearLocalSkillDraft } from "@/lib/skills/drafts";
import { recordLessonCompletion, saveSkillProject } from "@/lib/skills/client";
import { recordMomentumWin } from "@/lib/skills/engagement";
import type { SkillFile, SkillLesson } from "@/lib/skills/types";

function langDotColor(lang: SkillFile["language"]): string {
  if (lang === "python") return "#3b82f6";
  if (lang === "html") return "#f97316";
  if (lang === "css") return "#06b6d4";
  if (lang === "javascript") return "#eab308";
  return "#94a3b8";
}
import { CodeEditorField } from "./CodeEditorField";
import { LessonInteractiveStudio } from "./LessonInteractiveStudio";
import { SkillsMentorPanel } from "./SkillsMentorPanel";
import { pyodideRunner, type CheckResult } from "./runners/PyodideRunner";

type MobileTab = "lesson" | "editor" | "output" | "mentor";

export function LessonWorkspaceEmbed({
  categoryId,
  pathId,
  lesson,
  prevLessonSlug,
  nextLessonSlug,
}: {
  categoryId: string;
  pathId: string;
  lesson: SkillLesson;
  prevLessonSlug?: string | null;
  nextLessonSlug?: string | null;
}) {
  const isCodingCategory = categoryId === "programming";
  const draftKey = `${pathId}:${lesson.id}`;
  const [files, setFiles] = useState<SkillFile[]>(lesson.starterFiles);
  const [activePath, setActivePath] = useState<string>(lesson.starterFiles[0]?.path || "main.py");
  const [mobileTab, setMobileTab] = useState<MobileTab>("editor");

  // Web runtime state
  const [webSrcdoc, setWebSrcdoc] = useState<string>("");
  const [webRunId, setWebRunId] = useState<string>("init");
  const [consoleLines, setConsoleLines] = useState<string[]>([]);

  // Python runtime state
  const [pyRunning, setPyRunning] = useState(false);
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [stdinText, setStdinText] = useState("");

  // Checks, hints & persistence state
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
  const completedSentRef = useRef(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Hydrate local draft + auth listener
  useEffect(() => {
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
    setCheckResults([]);
    setConsoleLines([]);
    setStdout("");
    setStderr("");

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
  }, [draftKey, lesson]);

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

  // Web sandbox message listener (strictly bound to this iframe's Window + null opaque origin)
  useEffect(() => {
    if (lesson.runtimeType !== "web") return;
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
    if (lesson.runtimeType === "web") {
      const nextId = `run_${Date.now()}`;
      setConsoleLines([]);
      setCheckResults([]);
      setWebRunId(nextId);
      setWebSrcdoc(buildSandboxedWebSrcdoc(files, { runId: nextId, checks: lesson.checks }));
      return;
    }

    // Python execution via isolated Web Worker
    setPyRunning(true);
    setStdout("Running Python...");
    setStderr("");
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
      setCheckResults(res.checkResults);
    } finally {
      setPyRunning(false);
    }
  }, [files, lesson.checks, lesson.runtimeType, stdinText]);

  // Initial web preview mount (strictly for coding lessons)
  useEffect(() => {
    if (isCodingCategory && lesson.runtimeType === "web") {
      const initId = `init_${lesson.id}`;
      setWebRunId(initId);
      setWebSrcdoc(buildSandboxedWebSrcdoc(files, { runId: initId, checks: lesson.checks }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id, isCodingCategory]);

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
          xpReward: 25,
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
          }).catch(() => {});
        }
      }
    } else {
      setLessonPassed(false);
    }
  }, [checkResults, signedIn, categoryId, pathId, lesson.id]);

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
    setLessonPassed(false);
  };

  const handleSaveCloud = async () => {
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
  };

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

  return (
    <div>
      {/* Mobile Tab Switcher */}
      <div className="skills-mobile-tabs" role="tablist" aria-label="Workspace views">
        {(isCodingCategory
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
              ? "Lesson"
              : tab === "editor"
              ? isCodingCategory
                ? "Code"
                : "Interactive Lab"
              : tab === "output"
              ? "Output"
              : "AI Mentor"}
          </button>
        ))}
      </div>

      <div className="skills-lesson-shell">
        {/* Left Pane: Instructional Lesson + Challenge */}
        <section
          className={`skills-lesson-pane ${mobileTab !== "lesson" ? "skills-mobile-hidden" : ""}`}
          aria-label="Lesson instructions"
        >
          <div className="skills-pane-header">
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--accent)" }}>
              {lesson.moduleTitle}
            </span>
            <span className="ws-pill">{lesson.estimatedMinutes} min</span>
          </div>

          <div style={{ padding: "16px 18px", overflowY: "auto", flex: "1 1 auto" }}>
            <h1 style={{ fontSize: 19, margin: "0 0 6px", lineHeight: 1.25, color: "var(--text-primary)" }}>
              {lesson.title}
            </h1>
            <p style={{ fontSize: 13, lineHeight: 1.55, color: "var(--text-secondary)", margin: "0 0 14px" }}>
              {lesson.summary}
            </p>

            {/* Practice Challenge First — clear & unintimidating */}
            <div
              style={{
                padding: 14,
                borderRadius: 10,
                background: "var(--accent-soft)",
                border: "1px solid color-mix(in srgb, var(--accent) 32%, transparent)",
                marginBottom: 14,
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--accent)", marginBottom: 6 }}>
                Your Step-by-Step Goal
              </div>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: "var(--text-primary)", fontWeight: 500 }}>
                {lesson.challengePrompt}
              </p>

              {lesson.hints.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  {lesson.hints.slice(0, revealedHints).map((hint, idx) => (
                    <div
                      key={idx}
                      style={{
                        marginTop: 6,
                        padding: "8px 10px",
                        borderRadius: 8,
                        background: "var(--bg-card)",
                        border: "1px solid var(--border)",
                        fontSize: 12.5,
                        color: "var(--text-primary)",
                      }}
                    >
                      <strong>Hint {idx + 1}:</strong> {hint}
                    </div>
                  ))}
                  {revealedHints < lesson.hints.length && (
                    <button
                      type="button"
                      className="ws-btn ws-btn-sm"
                      style={{ marginTop: 8 }}
                      onClick={() => setRevealedHints((n) => n + 1)}
                    >
                      Need a Hint? ({revealedHints}/{lesson.hints.length})
                    </button>
                  )}
                </div>
              )}
            </div>

            {lesson.explanationBlocks.map((block) => (
              <div key={block.heading} style={{ marginBottom: 14 }}>
                <h2 style={{ fontSize: 14.5, margin: "0 0 6px", color: "var(--text-primary)" }}>{block.heading}</h2>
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
                  <div
                    style={{
                      padding: "8px 12px",
                      borderRadius: 8,
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border)",
                      fontSize: 12.5,
                      lineHeight: 1.5,
                      color: "var(--text-secondary)",
                    }}
                  >
                    <strong>Quick Tip:</strong> {block.tip}
                  </div>
                )}
              </div>
            ))}

            {(lesson.objectives.length > 0 || lesson.commonMistakes.length > 0) && (
              <details
                style={{
                  marginBottom: 14,
                  padding: "10px 12px",
                  borderRadius: 8,
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border)",
                }}
              >
                <summary style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", cursor: "pointer" }}>
                  Extra notes &amp; common mistakes
                </summary>
                <div style={{ marginTop: 10 }}>
                  {lesson.objectives.length > 0 && (
                    <>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>What you practice:</div>
                      <ul style={{ margin: "0 0 10px", paddingLeft: 18, color: "var(--text-secondary)", fontSize: 12.5, lineHeight: 1.55 }}>
                        {lesson.objectives.map((obj) => (
                          <li key={obj}>{obj}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  {lesson.commonMistakes.length > 0 && (
                    <>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>Watch out for:</div>
                      <ul style={{ margin: 0, paddingLeft: 18, color: "var(--text-secondary)", fontSize: 12.5, lineHeight: 1.55 }}>
                        {lesson.commonMistakes.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </details>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              {prevLessonSlug ? (
                <Link href={`/skills/${categoryId}/${pathId}/${prevLessonSlug}`} className="ws-btn ws-btn-sm">
                  ← Previous
                </Link>
              ) : (
                <Link href={`/skills/${categoryId}/${pathId}`} className="ws-btn ws-btn-sm">
                  ← Path Syllabus
                </Link>
              )}
              {nextLessonSlug ? (
                <Link href={`/skills/${categoryId}/${pathId}/${nextLessonSlug}`} className="ws-btn ws-btn-primary ws-btn-sm">
                  Next Lesson →
                </Link>
              ) : categoryId === "programming" ? (
                <Link href="/skills/studio" className="ws-btn ws-btn-primary ws-btn-sm">
                  Open Code Studio →
                </Link>
              ) : (
                <Link href={`/skills/${categoryId}`} className="ws-btn ws-btn-primary ws-btn-sm">
                  Back to Category Lab →
                </Link>
              )}
            </div>
          </div>
        </section>

        {/* Right Pane: Coding IDE (only for Programming) OR Interactive Visual Lab + Goal Checks + AI Mentor */}
        <section
          className={`skills-lesson-pane ${mobileTab === "lesson" ? "skills-mobile-hidden" : ""}`}
          aria-label={isCodingCategory ? "Interactive coding workspace" : "Interactive learning lab"}
        >
          {isCodingCategory ? (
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
                  {pyRunning ? (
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
                        if (window.innerWidth <= 980) setMobileTab("output");
                      }}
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
                    height="clamp(230px, 40dvh, 340px)"
                  />
                )}
              </div>

              {/* Output / Live Preview + Automated Checks */}
              <div className={`skills-output-grid ${mobileTab !== "output" ? "skills-mobile-hidden" : ""}`}>
                {lesson.runtimeType === "web" ? (
                  <div>
                    <div style={{ padding: "6px 14px", fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)", borderBottom: "1px solid var(--border)" }}>
                      Live Isolated Preview
                    </div>
                    <iframe
                      ref={iframeRef}
                      title="Live HTML/CSS/JS Preview"
                      className="skills-preview-iframe"
                      sandbox="allow-scripts"
                      srcDoc={webSrcdoc}
                    />
                    {consoleLines.length > 0 && (
                      <div className="skills-console-box" aria-label="Browser console output">
                        {consoleLines.join("\n")}
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <div style={{ padding: "6px 14px", fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span>Python Console Output</span>
                      <input
                        type="text"
                        className="ws-input"
                        value={stdinText}
                        onChange={(e) => setStdinText(e.target.value)}
                        placeholder="Optional stdin..."
                        aria-label="Optional Python standard input"
                        style={{
                          fontSize: 12,
                          padding: "4px 8px",
                          width: "min(160px, 100%)",
                          flex: "0 1 160px",
                        }}
                      />
                    </div>
                    <div className="skills-console-box" aria-label="Python execution output">
                      {stdout || "Click 'Run & Check ▶' to execute Python in your browser."}
                      {stderr ? `\n\n--- Error ---\n${stderr}` : ""}
                    </div>
                  </div>
                )}

                {/* Checks + Dopamine Victory Loop */}
                <div className="skills-checks-list">
                  {lessonPassed && winInfo && (
                    <div className="skills-victory-banner" role="status">
                      <div>
                        <strong style={{ fontSize: 13.5, color: "var(--text-primary)" }}>
                          Challenge Cleared!{" "}
                          {winInfo.xpAwarded > 0 ? `+${winInfo.xpAwarded} XP` : "Verified ✓"}
                        </strong>
                        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                          {winInfo.leveledUp
                            ? `Level Up! You reached Builder Level ${winInfo.newLevel}!`
                            : winInfo.comboNow > 1
                            ? `${winInfo.comboNow}x Combo Streak active!`
                            : "Great job — keep momentum going in the next lesson."}
                        </div>
                      </div>
                      {nextLessonSlug ? (
                        <Link
                          href={`/skills/${categoryId}/${pathId}/${nextLessonSlug}`}
                          className="ws-btn ws-btn-primary ws-btn-sm"
                        >
                          Continue Next Lesson →
                        </Link>
                      ) : (
                        <Link href="/skills/studio" className="ws-btn ws-btn-primary ws-btn-sm">
                          Build in Code Studio →
                        </Link>
                      )}
                    </div>
                  )}

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ fontSize: 12.5, color: "var(--text-primary)" }}>Automated Checks</strong>
                    {lessonPassed && (
                      <span className="ws-pill ws-pill-ok">All Checks Passed ✓</span>
                    )}
                  </div>
                  {lesson.checks.map((chk) => {
                    const res = checkResults.find((r) => r.id === chk.id);
                    const stateClass = res ? (res.passed ? "pass" : "fail") : "";
                    return (
                      <div key={chk.id} className={`skills-check-item ${stateClass}`}>
                        <span aria-hidden="true">
                          {res ? (res.passed ? "✓" : "✕") : "○"}
                        </span>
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
                        Challenge Cleared!{" "}
                        {winInfo.xpAwarded > 0 ? `+${winInfo.xpAwarded} XP` : "Verified ✓"}
                      </strong>
                      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                        {winInfo.leveledUp
                          ? `Level Up! You reached Builder Level ${winInfo.newLevel}!`
                          : winInfo.comboNow > 1
                          ? `${winInfo.comboNow}x Combo Streak active!`
                          : "Great job — keep momentum going in the next step."}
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
                    <span className="ws-pill ws-pill-ok">All Checks Passed ✓</span>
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
            </div>
          )}

          {/* Contextual AI Mentor */}
          <div className={mobileTab !== "mentor" ? "skills-mobile-hidden" : ""}>
            <SkillsMentorPanel
              categoryId={categoryId}
              pathId={pathId}
              lessonId={lesson.id}
              lessonTitle={lesson.title}
              learningGoal={lesson.challengePrompt}
              runtimeType={lesson.runtimeType}
              files={files}
              activeFilePath={activeFile?.path || "main.py"}
              stdout={lesson.runtimeType === "web" ? webStdoutText : stdout}
              stderr={lesson.runtimeType === "web" ? (webHasError ? webStdoutText : "") : stderr}
              hasError={lesson.runtimeType === "web" ? webHasError : Boolean(stderr)}
              checkResults={checkResults.map((c) => ({
                label: c.label,
                passed: c.passed,
                detail: c.detail,
              }))}
              staticHints={lesson.hints}
              signedIn={signedIn}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
