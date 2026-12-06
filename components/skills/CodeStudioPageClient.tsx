"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { initFirebase } from "@/lib/firebase";
import { buildSandboxedWebSrcdoc } from "@/lib/skills/web-bundler";
import { loadLocalSkillDraft, saveLocalSkillDraft } from "@/lib/skills/drafts";
import {
  deleteSkillProject,
  getSkillProject,
  listSkillProjects,
  saveSkillProject,
} from "@/lib/skills/client";
import {
  computeBuilderRank,
  getDefaultMomentum,
  loadLocalMomentum,
  MOMENTUM_EVENT,
  recordMomentumWin,
} from "@/lib/skills/engagement";
import type {
  SkillFile,
  SkillProjectRecord,
  SkillRuntimeType,
} from "@/lib/skills/types";
import { STUDIO_TEMPLATES, findStudioTemplate } from "@/lib/skills/studio-templates";
import { CodeEditorField } from "./CodeEditorField";
import { SkillsMentorPanel } from "./SkillsMentorPanel";
import { pyodideRunner, type CheckResult } from "./runners/PyodideRunner";

const STARTER_PYTHON_TEMPLATE = findStudioTemplate("python")!;
const STARTER_WEB_TEMPLATE = findStudioTemplate("web")!;

function inferLanguage(filePath: string): SkillFile["language"] {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".js")) return "javascript";
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".json")) return "json";
  return "markdown";
}

function langDotColor(lang: SkillFile["language"]): string {
  if (lang === "python") return "#3b82f6";
  if (lang === "html") return "#f97316";
  if (lang === "css") return "#06b6d4";
  if (lang === "javascript") return "#eab308";
  return "#94a3b8";
}

export function CodeStudioPageClient() {
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("python");
  const [runtimeType, setRuntimeType] = useState<SkillRuntimeType>("python");
  const [projectTitle, setProjectTitle] = useState("Python 3 Workspace");
  const [projectId, setProjectId] = useState<string | undefined>(undefined);
  const [files, setFiles] = useState<SkillFile[]>(STARTER_PYTHON_TEMPLATE.files);
  const [activePath, setActivePath] = useState("main.py");
  const [newFileName, setNewFileName] = useState("");
  const [showNewFileInput, setShowNewFileInput] = useState(false);

  // Runtime & Quest output
  const [webSrcdoc, setWebSrcdoc] = useState("");
  const [webRunId, setWebRunId] = useState("studio_init");
  const [consoleLines, setConsoleLines] = useState<string[]>([]);
  const [pyRunning, setPyRunning] = useState(false);
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null);
  const [questChecks, setQuestChecks] = useState<CheckResult[]>([]);
  const [questCelebration, setQuestCelebration] = useState<{
    xpAwarded: number;
    comboNow: number;
    leveledUp: boolean;
    newLevel: number;
  } | null>(null);

  // Engagement momentum HUD (initialized to SSR-safe defaults, hydrated in useEffect)
  const [momentum, setMomentum] = useState(getDefaultMomentum);

  // Cloud projects & auth
  const [signedIn, setSignedIn] = useState(false);
  const [savedProjects, setSavedProjects] = useState<SkillProjectRecord[]>([]);
  const [statusBanner, setStatusBanner] = useState("");
  const [mobileView, setMobileView] = useState<"editor" | "output" | "mentor">("editor");
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const activeTemplate = useMemo(
    () => findStudioTemplate(selectedTemplateId),
    [selectedTemplateId]
  );

  const syncUrlProjectParam = useCallback((id?: string) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("project", id);
    else url.searchParams.delete("project");
    window.history.replaceState({}, "", url.toString());
  }, []);

  const loadCloudProjects = useCallback(async () => {
    try {
      const res = await listSkillProjects();
      setSavedProjects(res.projects);
    } catch {
      // ignore on unauthenticated
    }
  }, []);

  useEffect(() => {
    setMomentum(loadLocalMomentum());
    const onMom = () => setMomentum(loadLocalMomentum());
    window.addEventListener(MOMENTUM_EVENT, onMom);

    const params =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const queryProjectId = params?.get("project") || null;
    const queryTemplate = params?.get("template") || null;
    const matchedTemplate = !queryProjectId ? findStudioTemplate(queryTemplate) : undefined;

    const localDraft = loadLocalSkillDraft("studio_active");
    if (matchedTemplate) {
      setSelectedTemplateId(matchedTemplate.id);
      setRuntimeType(matchedTemplate.runtimeType);
      setProjectTitle(matchedTemplate.title);
      setFiles(matchedTemplate.files);
      setActivePath(matchedTemplate.files[0]?.path || "main.py");
      setProjectId(undefined);
      if (matchedTemplate.runtimeType === "web") {
        const id = `studio_tpl_${Date.now()}`;
        setWebRunId(id);
        setWebSrcdoc(
          buildSandboxedWebSrcdoc(matchedTemplate.files, {
            runId: id,
            checks: matchedTemplate.checks,
          })
        );
      }
    } else if (localDraft?.files?.length && (!queryProjectId || localDraft.projectId === queryProjectId)) {
      setFiles(localDraft.files);
      setActivePath(localDraft.files[0].path);
      const isWeb =
        localDraft.runtimeType === "web" ||
        localDraft.files.some((f) => f.language === "html");
      setRuntimeType(isWeb ? "web" : "python");
      setSelectedTemplateId(isWeb ? "web" : "python");
      setProjectTitle(
        localDraft.projectTitle || (isWeb ? "Draft Web Project" : "Draft Python Project")
      );
      if (localDraft.projectId) {
        setProjectId(localDraft.projectId);
      }
    }

    let unsub: (() => void) | undefined;
    const hydrateForUser = async (hasUser: boolean) => {
      if (!hasUser) {
        setSavedProjects([]);
        return;
      }
      await loadCloudProjects();
      if (queryProjectId && (!localDraft || localDraft.projectId !== queryProjectId)) {
        try {
          const cloudProj = await getSkillProject(queryProjectId);
          if (cloudProj?.files?.length) {
            setProjectId(cloudProj.id);
            setProjectTitle(cloudProj.title);
            setRuntimeType(cloudProj.runtimeType);
            setSelectedTemplateId(cloudProj.runtimeType === "web" ? "web" : "python");
            setFiles(cloudProj.files);
            setActivePath(cloudProj.files[0].path);
            if (cloudProj.runtimeType === "web") {
              const id = `studio_${Date.now()}`;
              setWebRunId(id);
              setWebSrcdoc(buildSandboxedWebSrcdoc(cloudProj.files, { runId: id }));
            }
          }
        } catch {
          // Keep local workspace if project ID was deleted or belongs to another account
        }
      }
    };

    initFirebase()
      .then(({ auth }) => {
        if (!auth) return;
        const ok = Boolean(auth.currentUser);
        setSignedIn(ok);
        hydrateForUser(ok);
        unsub = auth.onAuthStateChanged((u) => {
          setSignedIn(Boolean(u));
          hydrateForUser(Boolean(u));
        });
      })
      .catch(() => {});

    return () => {
      window.removeEventListener(MOMENTUM_EVENT, onMom);
      if (unsub) unsub();
      pyodideRunner.stop();
    };
  }, [loadCloudProjects]);

  useEffect(() => {
    const timer = setTimeout(
      () =>
        saveLocalSkillDraft("studio_active", {
          projectId,
          projectTitle,
          categoryId: "programming",
          runtimeType,
          files,
        }),
      400
    );
    return () => clearTimeout(timer);
  }, [files, projectId, projectTitle, runtimeType]);

  // Reward helper when a Coding Quest passes all checks
  const handleQuestCheckResults = useCallback(
    (results: CheckResult[]) => {
      setQuestChecks(results);
      if (!results.length) return;
      const allPass = results.every((r) => r.passed);
      if (allPass && activeTemplate?.checks?.length) {
        const win = recordMomentumWin({
          id: activeTemplate.id,
          kind: "quest",
          xpReward: activeTemplate.xpReward || 20,
        });
        setQuestCelebration({
          xpAwarded: win.xpAwarded,
          comboNow: win.comboNow,
          leveledUp: win.leveledUp,
          newLevel: win.newLevel,
        });
      }
    },
    [activeTemplate]
  );

  useEffect(() => {
    if (runtimeType !== "web") return;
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
        handleQuestCheckResults(data.payload);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [runtimeType, webRunId, handleQuestCheckResults]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === activePath) || files[0],
    [files, activePath]
  );

  const applyStudioTemplate = (templateId: string) => {
    const tpl = findStudioTemplate(templateId) || STARTER_PYTHON_TEMPLATE;
    setProjectId(undefined);
    syncUrlProjectParam(undefined);
    setSelectedTemplateId(tpl.id);
    setRuntimeType(tpl.runtimeType);
    setProjectTitle(tpl.title);
    setFiles(tpl.files);
    setActivePath(tpl.files[0]?.path || (tpl.runtimeType === "web" ? "index.html" : "main.py"));
    setConsoleLines([]);
    setStdout("");
    setStderr("");
    setQuestChecks([]);
    setQuestCelebration(null);
    setLastDurationMs(null);
    if (tpl.runtimeType === "web") {
      const id = `studio_${Date.now()}`;
      setWebRunId(id);
      setWebSrcdoc(buildSandboxedWebSrcdoc(tpl.files, { runId: id, checks: tpl.checks }));
    } else {
      setWebSrcdoc("");
    }
  };

  const switchTemplate = (nextRuntime: SkillRuntimeType) => {
    applyStudioTemplate(nextRuntime === "web" ? STARTER_WEB_TEMPLATE.id : STARTER_PYTHON_TEMPLATE.id);
  };

  const runStudio = async () => {
    setStatusBanner("");
    setQuestCelebration(null);
    if (typeof window !== "undefined" && window.innerWidth <= 980) {
      setMobileView("output");
    }
    const t0 = performance.now();
    if (runtimeType === "web") {
      const id = `studio_${Date.now()}`;
      setConsoleLines([]);
      setQuestChecks([]);
      setWebRunId(id);
      setWebSrcdoc(buildSandboxedWebSrcdoc(files, { runId: id, checks: activeTemplate?.checks }));
      setLastDurationMs(Math.max(1, Math.round(performance.now() - t0)));
      return;
    }

    setPyRunning(true);
    setStdout("Running Python...");
    setStderr("");
    setQuestChecks([]);
    try {
      const entry = files.find((f) => f.path === "main.py")?.path || files[0]?.path || "main.py";
      const res = await pyodideRunner.run({
        files,
        entryFile: entry,
        checks: activeTemplate?.checks,
      });
      setStdout(res.stdout || "(No stdout output)");
      setStderr(res.stderr || "");
      setLastDurationMs(res.durationMs || Math.round(performance.now() - t0));
      if (res.checkResults?.length) {
        handleQuestCheckResults(res.checkResults);
      }
    } finally {
      setPyRunning(false);
    }
  };

  useEffect(() => {
    if (runtimeType === "web" && !webSrcdoc) {
      const id = `studio_init_${Date.now()}`;
      setWebRunId(id);
      setWebSrcdoc(buildSandboxedWebSrcdoc(files, { runId: id, checks: activeTemplate?.checks }));
    }
  }, [runtimeType, webSrcdoc, files, activeTemplate]);

  const handleAddFile = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newFileName.trim();
    if (!raw) return;
    if (raw.includes("..") || !/^[A-Za-z0-9._-]+$/.test(raw)) {
      setStatusBanner("Filename may only contain letters, numbers, dots, hyphens, and underscores.");
      return;
    }
    const clean = raw;
    if (files.some((f) => f.path === clean)) {
      setStatusBanner(`File "${clean}" already exists.`);
      return;
    }
    if (files.length >= 15) {
      setStatusBanner("Studio supports up to 15 files per project.");
      return;
    }
    const nextFile: SkillFile = {
      path: clean,
      language: inferLanguage(clean),
      content: "",
    };
    setFiles((prev) => [...prev, nextFile]);
    setActivePath(clean);
    setNewFileName("");
    setShowNewFileInput(false);
  };

  const handleDeleteFile = (pathToRemove: string) => {
    if (files.length <= 1) {
      setStatusBanner("A project must contain at least one file.");
      return;
    }
    const next = files.filter((f) => f.path !== pathToRemove);
    setFiles(next);
    if (activePath === pathToRemove) {
      setActivePath(next[0].path);
    }
  };

  const handleSaveCloud = async () => {
    if (!signedIn) {
      setStatusBanner("Sign in to save projects to your Learning Allied cloud workspace.");
      return;
    }
    setStatusBanner("Saving project...");
    try {
      const res = await saveSkillProject({
        projectId,
        title: projectTitle.trim() || "Untitled Project",
        categoryId: "programming",
        runtimeType,
        entryFile: runtimeType === "web" ? "index.html" : "main.py",
        files,
      });
      setProjectId(res.project.id);
      syncUrlProjectParam(res.project.id);
      setStatusBanner("Project saved!");
      await loadCloudProjects();
    } catch (err: any) {
      setStatusBanner(err?.message || "Failed to save project.");
    }
  };

  const handleLoadProject = (proj: SkillProjectRecord) => {
    if (!proj.files?.length) return;
    setProjectId(proj.id);
    syncUrlProjectParam(proj.id);
    setProjectTitle(proj.title);
    setRuntimeType(proj.runtimeType);
    setSelectedTemplateId(proj.runtimeType === "web" ? "web" : "python");
    setFiles(proj.files);
    setActivePath(proj.files[0].path);
    setConsoleLines([]);
    setStdout("");
    setStderr("");
    setQuestChecks([]);
    setQuestCelebration(null);
    if (proj.runtimeType === "web") {
      const id = `studio_${Date.now()}`;
      setWebRunId(id);
      setWebSrcdoc(buildSandboxedWebSrcdoc(proj.files, { runId: id }));
    }
  };

  const handleExportJsonBundle = () => {
    const bundle = {
      title: projectTitle,
      runtimeType,
      exportedAt: new Date().toISOString(),
      files,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "project"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const webStdout = consoleLines.join("\n");
  const webErr = consoleLines.some((l) => l.startsWith("[error]"));
  const rank = computeBuilderRank(momentum.xp);
  const quests = STUDIO_TEMPLATES.filter((t) => Boolean(t.questPrompt));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Top Coding Toolbar */}
      <div
        className="ws-panel"
        style={{
          padding: "12px 16px",
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", flex: "1 1 240px", minWidth: 0 }}>
          <input
            type="text"
            className="ws-input"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            aria-label="Project title"
            style={{
              fontWeight: 600,
              flex: "1 1 150px",
              minWidth: 0,
              maxWidth: "100%",
              padding: "6px 10px",
            }}
          />
          <button
            type="button"
            className={`ws-btn ws-btn-sm ${selectedTemplateId === "python" ? "ws-btn-accent" : ""}`}
            onClick={() => switchTemplate("python")}
          >
            Python 3
          </button>
          <button
            type="button"
            className={`ws-btn ws-btn-sm ${selectedTemplateId === "web" ? "ws-btn-accent" : ""}`}
            onClick={() => switchTemplate("web")}
          >
            HTML / CSS / JS
          </button>
          <span className="ws-pill ws-pill-accent" title="Builder XP & Combo">
            Lv.{rank.level} {rank.title} · {momentum.xp} XP
            {momentum.comboCount > 1 ? ` · ${momentum.comboCount}x 🔥` : ""}
          </span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          {lastDurationMs !== null && (
            <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              Ran in {lastDurationMs}ms
            </span>
          )}
          {pyRunning ? (
            <button type="button" className="ws-btn ws-btn-sm" onClick={() => pyodideRunner.stop()}>
              Stop
            </button>
          ) : (
            <button type="button" className="ws-btn ws-btn-primary ws-btn-sm" onClick={runStudio}>
              Run Code ▶
            </button>
          )}
          <button type="button" className="ws-btn ws-btn-sm" onClick={handleSaveCloud}>
            Save Project
          </button>
          <button type="button" className="ws-btn ws-btn-sm" onClick={handleExportJsonBundle}>
            Export
          </button>
        </div>
      </div>

      {/* Quick Coding Quests Bar (Micro-Dopamine Loop inside Code Studio) */}
      <div className="skills-quest-strip" aria-label="Quick coding quests">
        <span style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--accent)" }}>
          Coding Quests:
        </span>
        {quests.map((q) => {
          const solved = momentum.completedIds.includes(q.id);
          const isCurrent = selectedTemplateId === q.id;
          return (
            <button
              key={q.id}
              type="button"
              className={`ws-btn ws-btn-sm ${isCurrent ? "ws-btn-accent" : ""}`}
              onClick={() => applyStudioTemplate(q.id)}
            >
              {solved ? "✓ " : "⚡ "}
              {q.label}
            </button>
          );
        })}
        {activeTemplate?.questPrompt && (
          <span style={{ fontSize: 12.5, color: "var(--text-secondary)", marginLeft: "auto" }}>
            {activeTemplate.questPrompt}
          </span>
        )}
      </div>

      {questCelebration && (
        <div className="skills-victory-banner" role="status">
          <div>
            <strong style={{ fontSize: 14, color: "var(--text-primary)" }}>
              Quest Cleared!{" "}
              {questCelebration.xpAwarded > 0
                ? `+${questCelebration.xpAwarded} XP`
                : "Checks Verified ✓"}
            </strong>
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 2 }}>
              {questCelebration.leveledUp
                ? `Level Up! You reached Level ${questCelebration.newLevel}!`
                : questCelebration.comboNow > 1
                ? `${questCelebration.comboNow}x Flow Combo active — keep your streak going!`
                : "Try another quest or build freely inside Code Studio."}
            </div>
          </div>
          <button
            type="button"
            className="ws-btn ws-btn-primary ws-btn-sm"
            onClick={() => {
              const curIdx = quests.findIndex((q) => q.id === selectedTemplateId);
              const nextQ = quests[(curIdx + 1) % quests.length];
              applyStudioTemplate(nextQ.id);
            }}
          >
            Next Coding Quest →
          </button>
        </div>
      )}

      {statusBanner && (
        <div
          style={{
            padding: "8px 14px",
            borderRadius: 8,
            background: "var(--accent-soft)",
            border: "1px solid color-mix(in srgb, var(--accent) 28%, transparent)",
            fontSize: 13,
            color: "var(--text-primary)",
          }}
        >
          {statusBanner}{" "}
          {!signedIn && (
            <Link href="/login" style={{ color: "var(--accent)", fontWeight: 600 }}>
              Log in →
            </Link>
          )}
        </div>
      )}

      {/* Mobile tab switcher */}
      <div className="skills-mobile-tabs">
        {(["editor", "output", "mentor"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            className={`skills-mobile-tab ${mobileView === tab ? "active" : ""}`}
            onClick={() => setMobileView(tab)}
          >
            {tab === "editor" ? "Editor" : tab === "output" ? "Output" : "AI Mentor"}
          </button>
        ))}
      </div>

      <div className="skills-lesson-shell">
        {/* Left: Files + Saved Projects + Editor */}
        <section className={`skills-lesson-pane ${mobileView !== "editor" ? "skills-mobile-hidden" : ""}`}>
          <div className="skills-pane-header">
            <div className="skills-file-tabs">
              {files.map((f) => (
                <div key={f.path} style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
                  <button
                    type="button"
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
                  {files.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Delete ${f.path}`}
                      onClick={() => handleDeleteFile(f.path)}
                      style={{ fontSize: 12, color: "var(--text-muted)", padding: "2px 4px" }}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                className="ws-btn ws-btn-sm"
                onClick={() => setShowNewFileInput((v) => !v)}
              >
                + File
              </button>
            </div>
          </div>

          {showNewFileInput && (
            <form
              onSubmit={handleAddFile}
              style={{
                display: "flex",
                gap: 8,
                padding: "8px 12px",
                borderBottom: "1px solid var(--border)",
                background: "var(--bg-elevated)",
              }}
            >
              <input
                type="text"
                className="ws-input"
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                placeholder="e.g. utils.py or about.html"
                style={{ flex: 1, padding: "6px 10px" }}
              />
              <button type="submit" className="ws-btn ws-btn-primary ws-btn-sm">
                Add
              </button>
            </form>
          )}

          {activeFile && (
            <CodeEditorField
              file={activeFile}
              height="clamp(240px, 44dvh, 410px)"
              onChange={(val) =>
                setFiles((prev) =>
                  prev.map((f) => (f.path === activeFile.path ? { ...f, content: val } : f))
                )
              }
            />
          )}

          {savedProjects.length > 0 && (
            <div style={{ padding: "12px 14px", borderTop: "1px solid var(--border)" }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", marginBottom: 8 }}>
                Saved Coding Projects ({savedProjects.length})
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {savedProjects.map((proj) => (
                  <div
                    key={proj.id}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "4px 10px",
                      borderRadius: 6,
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border)",
                      fontSize: 12.5,
                    }}
                  >
                    <button type="button" onClick={() => handleLoadProject(proj)} style={{ fontWeight: 500, color: "var(--text-primary)" }}>
                      {proj.title}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete project ${proj.title}`}
                      onClick={async () => {
                        await deleteSkillProject(proj.id).catch(() => {});
                        if (projectId === proj.id) {
                          setProjectId(undefined);
                          syncUrlProjectParam(undefined);
                        }
                        loadCloudProjects();
                      }}
                      style={{ color: "var(--text-muted)" }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right: Preview/Console + Quest Checks + AI Mentor */}
        <section className={`skills-lesson-pane ${mobileView === "editor" ? "skills-mobile-hidden" : ""}`}>
          <div className={mobileView !== "output" ? "skills-mobile-hidden" : ""}>
            {runtimeType === "web" ? (
              <div>
                <div style={{ padding: "8px 14px", fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)", borderBottom: "1px solid var(--border)" }}>
                  Live Isolated Preview
                </div>
                <iframe
                  ref={iframeRef}
                  title="Code Studio Live Preview"
                  className="skills-preview-iframe"
                  style={{ height: 290 }}
                  sandbox="allow-scripts"
                  srcDoc={webSrcdoc}
                />
                {consoleLines.length > 0 && (
                  <div className="skills-console-box">{consoleLines.join("\n")}</div>
                )}
              </div>
            ) : (
              <div>
                <div style={{ padding: "8px 14px", fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)", borderBottom: "1px solid var(--border)" }}>
                  Python 3 Console
                </div>
                <div className="skills-console-box" style={{ minHeight: 240 }}>
                  {stdout || "Click 'Run Code ▶' to execute Python in your browser."}
                  {stderr ? `\n\n--- Error ---\n${stderr}` : ""}
                </div>
              </div>
            )}

            {activeTemplate?.checks && activeTemplate.checks.length > 0 && (
              <div className="skills-checks-list">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: 12.5, color: "var(--text-primary)" }}>
                    Quest Checks
                  </strong>
                  {questCelebration && (
                    <span className="ws-pill ws-pill-ok">All Checks Passed ✓</span>
                  )}
                </div>
                {activeTemplate.checks.map((chk) => {
                  const res = questChecks.find((r) => r.id === chk.id);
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
            )}
          </div>

          <div className={mobileView !== "mentor" ? "skills-mobile-hidden" : ""}>
            <SkillsMentorPanel
              categoryId="programming"
              lessonTitle={projectTitle}
              learningGoal={activeTemplate?.questPrompt || "Freeform coding build inside Code Studio"}
              runtimeType={runtimeType}
              files={files}
              activeFilePath={activeFile?.path || "main.py"}
              stdout={runtimeType === "web" ? webStdout : stdout}
              stderr={runtimeType === "web" ? (webErr ? webStdout : "") : stderr}
              hasError={runtimeType === "web" ? webErr : Boolean(stderr)}
              checkResults={questChecks.map((c) => ({
                label: c.label,
                passed: c.passed,
                detail: c.detail,
              }))}
              signedIn={signedIn}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
