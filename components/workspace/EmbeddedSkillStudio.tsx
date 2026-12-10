"use client";

import React, { useCallback, useEffect, useState } from "react";
import { workspaceRequest } from "@/lib/workspace/client";
import type { SkillStudioRecord } from "@/lib/workspace/types";
import type { SkillFile } from "@/lib/skills/types";
import { buildSandboxedJsSrcdoc, buildSandboxedWebSrcdoc } from "@/lib/skills/web-bundler";
import { CodeEditorField } from "@/components/skills/CodeEditorField";
import { pyodideRunner } from "@/components/skills/runners/PyodideRunner";
import { PromptEngineeringStudio } from "./PromptEngineeringStudio";

type StudioMainTab = "studio" | "roadmap" | "project" | "assess";
type CodingSubTab = "editor" | "output" | "review";

interface CodeReviewResult {
  summary: string;
  strengths: string[];
  issues: { severity: string; title: string; explanation: string }[];
  betterApproach: string;
  nextConceptToPractice: string;
}

interface AssessmentQuestion {
  id: string;
  question: string;
  options: string[];
}

export function EmbeddedSkillStudio({
  studioId,
  onAskMentor,
}: {
  studioId: string;
  onAskMentor?: (promptText: string) => void;
}) {
  const [studio, setStudio] = useState<SkillStudioRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mainTab, setMainTab] = useState<StudioMainTab>("studio");

  // Coding state
  const [files, setFiles] = useState<SkillFile[]>([]);
  const [activeFilePath, setActiveFilePath] = useState<string>("main.py");
  const [codingTab, setCodingTab] = useState<CodingSubTab>("editor");
  const [running, setRunning] = useState(false);
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [webSrcdoc, setWebSrcdoc] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [codeReview, setCodeReview] = useState<CodeReviewResult | null>(null);

  // Universal practice state
  const [practiceInput, setPracticeInput] = useState("");
  const [submittingPractice, setSubmittingPractice] = useState(false);
  const [practiceFeedback, setPracticeFeedback] = useState<any>(null);

  // Assessment state
  const [assessQuestions, setAssessQuestions] = useState<AssessmentQuestion[]>([]);
  const [assessAnswers, setAssessAnswers] = useState<Record<number, number>>({});
  const [loadingAssess, setLoadingAssess] = useState(false);
  const [submittingAssess, setSubmittingAssess] = useState(false);

  const loadStudio = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await workspaceRequest<{ studio: SkillStudioRecord }>("studio", {
        query: { id: studioId },
      });
      setStudio(res.studio);
      const loadedFiles = (res.studio.files || []) as SkillFile[];
      setFiles(loadedFiles);
      setActiveFilePath(res.studio.activeFilePath || loadedFiles[0]?.path || "main.py");
    } catch (err: any) {
      setError(err?.message || "Could not load Skill Studio.");
    } finally {
      setLoading(false);
    }
  }, [studioId]);

  useEffect(() => {
    void loadStudio();
  }, [loadStudio]);

  const activeFile = files.find((f) => f.path === activeFilePath) || files[0];

  const updateActiveFileContent = (nextContent: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.path === (activeFile?.path || activeFilePath) ? { ...f, content: nextContent } : f))
    );
  };

  const handleSaveState = async (patch: Partial<SkillStudioRecord> = {}) => {
    if (!studio) return;
    setNotice("");
    try {
      const res = await workspaceRequest<{ studio: SkillStudioRecord }>("studio", {
        method: "POST",
        body: {
          action: "save_state",
          studioId: studio.id,
          files,
          activeFilePath,
          ...patch,
        },
      });
      if (res.studio) setStudio(res.studio);
      setNotice("Progress saved.");
      window.setTimeout(() => setNotice(""), 2500);
    } catch (err: any) {
      setError(err?.message || "Could not save progress.");
    }
  };

  const handleRunCode = async () => {
    if (!studio || running) return;
    setRunning(true);
    setStdout("");
    setStderr("");
    setWebSrcdoc("");
    setCodingTab("output");

    try {
      if (studio.runtime === "python") {
        const res = await pyodideRunner.run({ files, entryFile: activeFile?.path || "main.py" });
        setStdout(res.stdout || "");
        setStderr(res.stderr || "");
      } else if (studio.runtime === "sql") {
        const res = await pyodideRunner.runSql({ files, entryFile: activeFile?.path || "query.sql" });
        if (res.stderr) setStderr(res.stderr);
        const tablesText = (res.tables || [])
          .map((t) => `${t.columns.join(" | ")}\n${t.rows.map((r) => r.join(" | ")).join("\n")}`)
          .join("\n\n");
        setStdout(tablesText || res.stdout || "Query executed.");
      } else if (studio.runtime === "javascript") {
        setWebSrcdoc(buildSandboxedJsSrcdoc(files, { runId: `studio_${studio.id}`, entryFile: activeFile?.path || "index.js" }));
      } else {
        setWebSrcdoc(buildSandboxedWebSrcdoc(files, { runId: `studio_${studio.id}` }));
      }
      void handleSaveState();
    } catch (err: any) {
      setStderr(err?.message || "Execution failed.");
    } finally {
      setRunning(false);
    }
  };

  const handleReviewCode = async () => {
    if (!studio || reviewing || !activeFile) return;
    setReviewing(true);
    setError("");
    setCodingTab("review");
    try {
      const res = await workspaceRequest<{ review: CodeReviewResult }>("studio", {
        method: "POST",
        body: {
          action: "review_code",
          studioId: studio.id,
          filePath: activeFile.path,
          code: activeFile.content,
          stdout,
          stderr,
        },
      });
      setCodeReview(res.review);
    } catch (err: any) {
      setError(err?.message || "Could not review code.");
    } finally {
      setReviewing(false);
    }
  };

  const handleNewChallenge = async () => {
    if (!studio) return;
    setError("");
    try {
      const res = await workspaceRequest<{ studio: SkillStudioRecord }>("studio", {
        method: "POST",
        body: { action: "generate_challenge", studioId: studio.id },
      });
      if (res.studio) setStudio(res.studio);
      setPracticeFeedback(null);
    } catch (err: any) {
      setError(err?.message || "Could not generate challenge.");
    }
  };

  const handleSubmitPractice = async (submissionText: string) => {
    if (!studio || !submissionText.trim() || submittingPractice) return;
    setSubmittingPractice(true);
    setError("");
    try {
      const res = await workspaceRequest<{ result: any; studio: SkillStudioRecord }>("studio", {
        method: "POST",
        body: {
          action: "submit_practice",
          studioId: studio.id,
          submission: submissionText,
        },
      });
      setPracticeFeedback(res.result);
      if (res.studio) setStudio(res.studio);
    } catch (err: any) {
      setError(err?.message || "Could not evaluate submission.");
    } finally {
      setSubmittingPractice(false);
    }
  };

  const toggleRoadmapModule = (modId: string) => {
    if (!studio) return;
    const nextRoadmap = studio.roadmap.map((m) =>
      m.id === modId
        ? { ...m, status: (m.status === "completed" ? "in_progress" : "completed") as "pending" | "in_progress" | "completed" }
        : m
    );
    void handleSaveState({ roadmap: nextRoadmap });
  };

  const toggleProjectMilestone = (pmId: string) => {
    if (!studio) return;
    const nextMs = studio.projectMilestones.map((pm) =>
      pm.id === pmId ? { ...pm, completed: !pm.completed } : pm
    );
    void handleSaveState({ projectMilestones: nextMs });
  };

  const handleGenerateAssessment = async () => {
    if (!studio || loadingAssess) return;
    setLoadingAssess(true);
    setError("");
    try {
      const res = await workspaceRequest<{ questions: AssessmentQuestion[] }>("studio", {
        method: "POST",
        body: { action: "generate_assessment", studioId: studio.id },
      });
      setAssessQuestions(res.questions || []);
      setAssessAnswers({});
    } catch (err: any) {
      setError(err?.message || "Could not generate assessment.");
    } finally {
      setLoadingAssess(false);
    }
  };

  const handleSubmitAssessment = async () => {
    if (!studio || submittingAssess || assessQuestions.length === 0) return;
    setSubmittingAssess(true);
    setError("");
    try {
      const answers = assessQuestions.map((_, idx) => assessAnswers[idx] ?? -1);
      const res = await workspaceRequest<{ studio: SkillStudioRecord }>("studio", {
        method: "POST",
        body: { action: "submit_assessment", studioId: studio.id, answers },
      });
      if (res.studio) setStudio(res.studio);
      setAssessQuestions([]);
    } catch (err: any) {
      setError(err?.message || "Could not grade assessment.");
    } finally {
      setSubmittingAssess(false);
    }
  };

  if (loading) {
    return (
      <div className="ws-embed-card">
        <div className="ws-embed-head">
          <span className="ws-embed-badge">Skill Studio</span>
          <span style={{ fontSize: 12.5, color: "var(--text-muted)" }}>Initializing studio…</span>
        </div>
      </div>
    );
  }

  if (error && !studio) {
    return (
      <div className="ws-embed-card">
        <div className="ws-embed-head">
          <span className="ws-embed-badge">Skill Studio</span>
          <button type="button" className="ws-btn ws-btn-sm" onClick={() => void loadStudio()}>
            Retry
          </button>
        </div>
        <p style={{ color: "#ef4444", fontSize: 12.5, margin: "8px 0 0" }}>{error}</p>
      </div>
    );
  }

  if (!studio) return null;

  return (
    <section className="ws-embed-card ws-studio-card" aria-label={`Skill Studio: ${studio.skillName}`}>
      <div className="ws-embed-head">
        <div className="ws-embed-title-group">
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className="ws-embed-badge">
              {studio.archetype === "coding"
                ? `Code Studio · ${studio.runtime}`
                : studio.archetype === "prompt_engineering"
                ? "Prompt Engineering Studio"
                : "Skill Studio"}
            </span>
            <span className="ws-embed-meta" style={{ textTransform: "capitalize" }}>
              {studio.level}
            </span>
          </div>
          <h3 className="ws-embed-title">{studio.skillName}</h3>
          {studio.goal ? <p className="ws-embed-sub">{studio.goal}</p> : null}
        </div>

        <div className="ws-embed-progress-box">
          <div className="ws-embed-progress-label">
            <span>Mastery</span>
            <strong>{studio.masteryPct}%</strong>
          </div>
          <div className="ws-progress-track">
            <div className="ws-progress-fill" style={{ width: `${studio.masteryPct}%` }} />
          </div>
          {notice ? <span className="ws-embed-meta" style={{ color: "var(--accent)" }}>{notice}</span> : null}
        </div>
      </div>

      <div className="ws-embed-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === "studio"}
          className={`ws-embed-tab ${mainTab === "studio" ? "active" : ""}`}
          onClick={() => setMainTab("studio")}
        >
          Interactive Studio
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === "roadmap"}
          className={`ws-embed-tab ${mainTab === "roadmap" ? "active" : ""}`}
          onClick={() => setMainTab("roadmap")}
        >
          Learning Path ({studio.roadmap.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === "project"}
          className={`ws-embed-tab ${mainTab === "project" ? "active" : ""}`}
          onClick={() => setMainTab("project")}
        >
          Project Builder
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === "assess"}
          className={`ws-embed-tab ${mainTab === "assess" ? "active" : ""}`}
          onClick={() => setMainTab("assess")}
        >
          Skill Assessment
        </button>
      </div>

      {error ? <p style={{ color: "#ef4444", fontSize: 12.5, margin: "8px 0" }}>{error}</p> : null}

      {mainTab === "studio" ? (
        studio.archetype === "prompt_engineering" ? (
          <PromptEngineeringStudio studio={studio} onStudioUpdate={setStudio} />
        ) : studio.archetype === "coding" ? (
          <div className="ws-coding-studio">
            {studio.activeChallenge ? (
              <div className="ws-studio-challenge">
                <div className="ws-studio-challenge-head">
                  <span className="ws-embed-badge">Challenge · {studio.activeChallenge.difficulty}</span>
                  <button type="button" className="ws-btn ws-btn-sm" onClick={() => void handleNewChallenge()}>
                    New Challenge
                  </button>
                </div>
                <div style={{ fontWeight: 600, fontSize: 13.5, marginTop: 6 }}>
                  {studio.activeChallenge.title}
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                  {studio.activeChallenge.prompt}
                </p>
              </div>
            ) : null}

            {files.length > 1 ? (
              <div className="ws-file-tabs">
                {files.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    className={`ws-file-tab ${f.path === activeFile?.path ? "active" : ""}`}
                    onClick={() => setActiveFilePath(f.path)}
                  >
                    {f.path}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="ws-coding-toolbar">
              <div className="ws-coding-subtabs">
                <button
                  type="button"
                  className={`ws-chip-btn ${codingTab === "editor" ? "active" : ""}`}
                  onClick={() => setCodingTab("editor")}
                >
                  Code Editor
                </button>
                <button
                  type="button"
                  className={`ws-chip-btn ${codingTab === "output" ? "active" : ""}`}
                  onClick={() => setCodingTab("output")}
                >
                  Output Console
                </button>
                <button
                  type="button"
                  className={`ws-chip-btn ${codingTab === "review" ? "active" : ""}`}
                  onClick={() => setCodingTab("review")}
                >
                  AI Code Review
                </button>
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => void handleSaveState()}
                >
                  Save
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  disabled={reviewing}
                  onClick={() => void handleReviewCode()}
                >
                  {reviewing ? "Reviewing…" : "Review Code"}
                </button>
                <button
                  type="button"
                  className="ws-btn ws-btn-sm ws-btn-primary"
                  disabled={running}
                  onClick={() => void handleRunCode()}
                >
                  {running ? "Running…" : "Run Code"}
                </button>
              </div>
            </div>

            {codingTab === "editor" && activeFile ? (
              <div className="ws-code-editor-box">
                <CodeEditorField
                  file={activeFile}
                  onChange={updateActiveFileContent}
                  onRun={() => void handleRunCode()}
                  onSave={() => void handleSaveState()}
                  height="240px"
                />
              </div>
            ) : null}

            {codingTab === "output" ? (
              <div className="ws-console-box">
                {webSrcdoc ? (
                  <iframe
                    title="Sandbox Output"
                    sandbox="allow-scripts"
                    srcDoc={webSrcdoc}
                    className="ws-sandbox-iframe"
                  />
                ) : (
                  <>
                    {stdout ? <pre className="ws-stdout">{stdout}</pre> : null}
                    {stderr ? <pre className="ws-stderr">{stderr}</pre> : null}
                    {!stdout && !stderr ? (
                      <p className="ws-embed-empty">Click <strong>Run Code</strong> to see output here.</p>
                    ) : null}
                    {stderr && onAskMentor ? (
                      <button
                        type="button"
                        className="ws-btn ws-btn-sm"
                        style={{ marginTop: 8 }}
                        onClick={() =>
                          onAskMentor(`I got this error in ${activeFile?.path}:\n\`\`\`\n${stderr}\n\`\`\`\nCan you explain why and help me fix it?`)
                        }
                      >
                        Explain Error with AI Mentor
                      </button>
                    ) : null}
                  </>
                )}
              </div>
            ) : null}

            {codingTab === "review" ? (
              <div className="ws-review-box">
                {!codeReview ? (
                  <p className="ws-embed-empty">
                    Click <strong>Review Code</strong> to get a detailed AI code review with strengths, edge cases, and refactored suggestions.
                  </p>
                ) : (
                  <div className="ws-eval-section">
                    <p style={{ margin: "0 0 8px", fontSize: 13 }}>{codeReview.summary}</p>
                    {codeReview.strengths?.length ? (
                      <>
                        <h4>Strengths</h4>
                        <ul>{codeReview.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
                      </>
                    ) : null}
                    {codeReview.issues?.length ? (
                      <>
                        <h4>Suggestions &amp; Issues</h4>
                        <ul>
                          {codeReview.issues.map((iss, i) => (
                            <li key={i}>
                              <strong>[{iss.severity}] {iss.title}:</strong> {iss.explanation}
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                    {codeReview.betterApproach ? (
                      <>
                        <h4>Refactored Approach</h4>
                        <pre className="ws-test-output">{codeReview.betterApproach}</pre>
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="ws-universal-studio">
            {studio.activeChallenge ? (
              <div className="ws-studio-challenge">
                <div className="ws-studio-challenge-head">
                  <span className="ws-embed-badge">Practice Arena · {studio.activeChallenge.difficulty}</span>
                  <button type="button" className="ws-btn ws-btn-sm" onClick={() => void handleNewChallenge()}>
                    New Challenge
                  </button>
                </div>
                <div style={{ fontWeight: 600, fontSize: 13.5, marginTop: 6 }}>
                  {studio.activeChallenge.title}
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                  {studio.activeChallenge.prompt}
                </p>
              </div>
            ) : null}

            <textarea
              className="ws-textarea"
              rows={5}
              placeholder={`Write your ${studio.skillName} solution, analysis, or draft here…`}
              value={practiceInput}
              onChange={(e) => setPracticeInput(e.target.value)}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
              <button
                type="button"
                className="ws-btn ws-btn-sm ws-btn-primary"
                disabled={submittingPractice || !practiceInput.trim()}
                onClick={() => void handleSubmitPractice(practiceInput)}
              >
                {submittingPractice ? "Evaluating…" : "Submit for AI Evaluation"}
              </button>
            </div>

            {practiceFeedback ? (
              <div className="ws-eval-section" style={{ marginTop: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <span className="ws-embed-badge">
                    Score: {practiceFeedback.score}/100 · {practiceFeedback.passed ? "Passed" : "Keep Refining"}
                  </span>
                </div>
                <p style={{ margin: "0 0 8px", fontSize: 13 }}>{practiceFeedback.feedback}</p>
                {practiceFeedback.adaptedNextStep ? (
                  <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
                    <strong>Next step:</strong> {practiceFeedback.adaptedNextStep}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        )
      ) : null}

      {mainTab === "roadmap" ? (
        <div className="ws-embed-body">
          <div className="ws-embed-task-list">
            {studio.roadmap.map((mod, idx) => {
              const isDone = mod.status === "completed";
              return (
                <div key={mod.id} className={`ws-embed-task ${isDone ? "done" : ""}`}>
                  <div className="ws-embed-task-row">
                    <button
                      type="button"
                      className={`ws-task-check ${isDone ? "checked" : ""}`}
                      onClick={() => toggleRoadmapModule(mod.id)}
                      aria-label={`Toggle module ${mod.title}`}
                    >
                      {isDone ? "✓" : ""}
                    </button>
                    <div className="ws-embed-task-main">
                      <span className="ws-embed-task-title">
                        {idx + 1}. {mod.title}
                      </span>
                      <span className="ws-embed-task-meta">{mod.summary}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {mainTab === "project" ? (
        <div className="ws-embed-body">
          <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "var(--text-secondary)" }}>
            Build a real project to solidify your {studio.skillName} skills.
          </p>
          <div className="ws-embed-task-list">
            {studio.projectMilestones.map((pm) => (
              <div key={pm.id} className={`ws-embed-task ${pm.completed ? "done" : ""}`}>
                <div className="ws-embed-task-row">
                  <button
                    type="button"
                    className={`ws-task-check ${pm.completed ? "checked" : ""}`}
                    onClick={() => toggleProjectMilestone(pm.id)}
                    aria-label={`Toggle milestone ${pm.title}`}
                  >
                    {pm.completed ? "✓" : ""}
                  </button>
                  <div className="ws-embed-task-main">
                    <span className="ws-embed-task-title">{pm.title}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {mainTab === "assess" ? (
        <div className="ws-embed-body">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Skill Mastery Assessment</span>
            <button
              type="button"
              className="ws-btn ws-btn-sm ws-btn-primary"
              disabled={loadingAssess}
              onClick={() => void handleGenerateAssessment()}
            >
              {loadingAssess ? "Generating…" : assessQuestions.length ? "Regenerate Quiz" : "Start Assessment"}
            </button>
          </div>

          {assessQuestions.length > 0 ? (
            <div className="ws-assess-list">
              {assessQuestions.map((q, qIdx) => (
                <div key={q.id} className="ws-assess-q">
                  <div className="ws-assess-q-title">
                    {qIdx + 1}. {q.question}
                  </div>
                  <div className="ws-assess-options">
                    {q.options.map((opt, oIdx) => (
                      <label key={oIdx} className="ws-assess-opt">
                        <input
                          type="radio"
                          name={`assess-${q.id}`}
                          checked={assessAnswers[qIdx] === oIdx}
                          onChange={() => setAssessAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="ws-btn ws-btn-sm ws-btn-primary"
                disabled={submittingAssess}
                onClick={() => void handleSubmitAssessment()}
              >
                {submittingAssess ? "Grading…" : "Submit Assessment"}
              </button>
            </div>
          ) : studio.lastAssessment ? (
            <div className="ws-eval-section">
              <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>
                Last Score: {studio.lastAssessment.scorePct}% ({studio.lastAssessment.correct}/{studio.lastAssessment.total})
              </div>
              {studio.lastAssessment.breakdown.map((b, i) => (
                <div key={b.id} style={{ fontSize: 12.5, marginBottom: 6 }}>
                  <strong>{i + 1}. {b.isCorrect ? "✓" : "✕"} {b.question}</strong>
                  <div style={{ color: "var(--text-secondary)" }}>{b.explanation}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="ws-embed-empty">
              Take a quick 3-question assessment to measure your understanding and adapt your learning path.
            </p>
          )}
        </div>
      ) : null}

      <div className="ws-embed-foot">
        <span className="ws-embed-meta">Auto-persisted to your Learning Profile</span>
        {onAskMentor ? (
          <button
            type="button"
            className="ws-btn ws-btn-sm"
            onClick={() =>
              onAskMentor(`In my ${studio.skillName} Studio, I'd like help with: `)
            }
          >
            Ask AI Mentor
          </button>
        ) : null}
      </div>
    </section>
  );
}
