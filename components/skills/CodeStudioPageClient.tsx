"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { initFirebase } from "@/lib/firebase";
import { buildSandboxedJsSrcdoc, buildSandboxedWebSrcdoc } from "@/lib/skills/web-bundler";
import { loadLocalSkillDraft, saveLocalSkillDraft } from "@/lib/skills/drafts";
import {
  deleteSkillProject,
  getSkillProject,
  listSkillProjects,
  saveSkillProject,
} from "@/lib/skills/client";
import {
  getDefaultMomentum,
  loadLocalMomentum,
  MOMENTUM_EVENT,
  recordMomentumWin,
} from "@/lib/skills/engagement";
import type {
  SkillFile,
  SkillProjectRecord,
  SkillRuntimeType,
  SqlResultTable,
} from "@/lib/skills/types";
import { STUDIO_TEMPLATES, findStudioTemplate } from "@/lib/skills/studio-templates";
import { CodeEditorField } from "./CodeEditorField";
import { SkillsMentorPanel, type MentorExternalTrigger } from "./SkillsMentorPanel";
import { SqlResultView } from "./SqlResultView";
import { pyodideRunner, type CheckResult } from "./runners/PyodideRunner";

const STARTER_PYTHON_TEMPLATE = findStudioTemplate("python")!;

function inferLanguage(filePath: string): SkillFile["language"] {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".js")) return "javascript";
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".sql")) return "sql";
  if (lower.endsWith(".json")) return "json";
  return "markdown";
}

function langDotColor(lang: SkillFile["language"]): string {
  if (lang === "python") return "#3b82f6";
  if (lang === "html") return "#f97316";
  if (lang === "css") return "#06b6d4";
  if (lang === "javascript") return "#eab308";
  if (lang === "sql") return "#a855f7";
  return "#94a3b8";
}

function runtimeBadgeLabel(rt: SkillRuntimeType): string {
  if (rt === "python") return "Python 3";
  if (rt === "sql") return "SQL (SQLite)";
  if (rt === "javascript") return "JavaScript";
  return "HTML / CSS / JS";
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
  const [showExplorer, setShowExplorer] = useState(true);

  // Runtime & Output
  const [webSrcdoc, setWebSrcdoc] = useState("");
  const [webRunId, setWebRunId] = useState("studio_init");
  const [autoPreview, setAutoPreview] = useState(true);
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [consoleLines, setConsoleLines] = useState<string[]>([]);
  const [workerRunning, setWorkerRunning] = useState(false);
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [errorLine, setErrorLine] = useState<number | null>(null);
  const [sqlTables, setSqlTables] = useState<SqlResultTable[] | undefined>(undefined);
  const [stdinText, setStdinText] = useState("");
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null);
  const [questChecks, setQuestChecks] = useState<CheckResult[]>([]);
  const [questCelebration, setQuestCelebration] = useState<{
    xpAwarded: number;
    comboNow: number;
    leveledUp: boolean;
    newLevel: number;
  } | null>(null);

  const [momentum, setMomentum] = useState(getDefaultMomentum);
  const [signedIn, setSignedIn] = useState(false);
  const [savedProjects, setSavedProjects] = useState<SkillProjectRecord[]>([]);
  const [confirmDeleteProjId, setConfirmDeleteProjId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState("");
  const [dockTab, setDockTab] = useState<"output" | "mentor">("output");
  const [mobileView, setMobileView] = useState<"editor" | "output" | "mentor">("editor");
  const [mentorTrigger, setMentorTrigger] = useState<MentorExternalTrigger | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const skipNextAutoSaveRef = useRef(false);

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
      // ignore unauthenticated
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
      skipNextAutoSaveRef.current = true;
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
    } else if (
      localDraft?.files?.length &&
      (!queryProjectId || localDraft.projectId === queryProjectId)
    ) {
      setFiles(localDraft.files);
      setActivePath(localDraft.files[0].path);
      const rt: SkillRuntimeType =
        localDraft.runtimeType ||
        (localDraft.files.some((f) => f.language === "html")
          ? "web"
          : localDraft.files.some((f) => f.language === "sql")
          ? "sql"
          : localDraft.files.some((f) => f.language === "javascript")
          ? "javascript"
          : "python");
      setRuntimeType(rt);
      setSelectedTemplateId(rt);
      setProjectTitle(localDraft.projectTitle || `${runtimeBadgeLabel(rt)} Draft`);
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
            setSelectedTemplateId(cloudProj.runtimeType);
            setFiles(cloudProj.files);
            setActivePath(cloudProj.files[0].path);
            if (cloudProj.runtimeType === "web") {
              const id = `studio_${Date.now()}`;
              setWebRunId(id);
              setWebSrcdoc(buildSandboxedWebSrcdoc(cloudProj.files, { runId: id }));
            }
          }
        } catch {
          // Keep local workspace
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
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }
    const timer = setTimeout(
      () =>
        saveLocalSkillDraft("studio_active", {
          projectId,
          projectTitle,
          categoryId: runtimeType === "sql" ? "data-science" : "programming",
          runtimeType,
          files,
        }),
      400
    );
    return () => clearTimeout(timer);
  }, [files, projectId, projectTitle, runtimeType]);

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
    if (runtimeType !== "web" && runtimeType !== "javascript") return;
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
    setActivePath(tpl.files[0]?.path || "main.py");
    setConsoleLines([]);
    setStdout("");
    setStderr("");
    setErrorLine(null);
    setSqlTables(undefined);
    setQuestChecks([]);
    setQuestCelebration(null);
    setLastDurationMs(null);
    setDockTab("output");
    if (tpl.runtimeType === "web") {
      const id = `studio_${Date.now()}`;
      setWebRunId(id);
      setWebSrcdoc(buildSandboxedWebSrcdoc(tpl.files, { runId: id, checks: tpl.checks }));
    } else {
      setWebSrcdoc("");
    }
  };

  const runStudio = useCallback(async () => {
    setStatusBanner("");
    setQuestCelebration(null);
    setDockTab("output");
    if (typeof window !== "undefined" && window.innerWidth <= 980) {
      setMobileView("output");
    }
    const t0 = performance.now();

    if (runtimeType === "web") {
      const id = `studio_${Date.now()}`;
      setConsoleLines([]);
      setQuestChecks([]);
      setErrorLine(null);
      setWebRunId(id);
      setWebSrcdoc(buildSandboxedWebSrcdoc(files, { runId: id, checks: activeTemplate?.checks }));
      setLastDurationMs(Math.max(1, Math.round(performance.now() - t0)));
      return;
    }

    if (runtimeType === "javascript") {
      const id = `studio_js_${Date.now()}`;
      setConsoleLines([]);
      setQuestChecks([]);
      setErrorLine(null);
      setWebRunId(id);
      setWebSrcdoc(
        buildSandboxedJsSrcdoc(files, {
          runId: id,
          checks: activeTemplate?.checks,
          entryFile: files[0]?.path || "main.js",
        })
      );
      setLastDurationMs(Math.max(1, Math.round(performance.now() - t0)));
      return;
    }

    if (runtimeType === "sql") {
      setWorkerRunning(true);
      setStdout("Executing SQL...");
      setStderr("");
      setErrorLine(null);
      setSqlTables(undefined);
      setQuestChecks([]);
      try {
        const entry = files.find((f) => f.path.endsWith(".sql"))?.path || files[0]?.path || "query.sql";
        const res = await pyodideRunner.runSql({
          files,
          entryFile: entry,
          checks: activeTemplate?.checks,
        });
        setStdout(res.stdout || "");
        setStderr(res.stderr || "");
        setSqlTables(res.tables);
        setLastDurationMs(res.durationMs || Math.round(performance.now() - t0));
        if (res.checkResults?.length) {
          handleQuestCheckResults(res.checkResults);
        }
      } finally {
        setWorkerRunning(false);
      }
      return;
    }

    setWorkerRunning(true);
    setStdout("Running Python...");
    setStderr("");
    setErrorLine(null);
    setQuestChecks([]);
    try {
      const entry = files.find((f) => f.path === "main.py")?.path || files[0]?.path || "main.py";
      const res = await pyodideRunner.run({
        files,
        entryFile: entry,
        stdinText,
        checks: activeTemplate?.checks,
      });
      setStdout(res.stdout || "(No stdout output)");
      setStderr(res.stderr || "");
      setErrorLine(res.errorLine ?? null);
      setLastDurationMs(res.durationMs || Math.round(performance.now() - t0));
      if (res.checkResults?.length) {
        handleQuestCheckResults(res.checkResults);
      }
    } finally {
      setWorkerRunning(false);
    }
  }, [activeTemplate?.checks, files, handleQuestCheckResults, runtimeType, stdinText]);

  // Initial & Auto-preview for Web
  useEffect(() => {
    if (runtimeType !== "web") return;
    if (!webSrcdoc) {
      const id = `studio_init_${Date.now()}`;
      setWebRunId(id);
      setWebSrcdoc(buildSandboxedWebSrcdoc(files, { runId: id, checks: activeTemplate?.checks }));
      return;
    }
    if (!autoPreview) return;
    const timer = setTimeout(() => {
      const id = `studio_live_${Date.now()}`;
      setConsoleLines([]);
      setWebRunId(id);
      setWebSrcdoc(buildSandboxedWebSrcdoc(files, { runId: id, checks: activeTemplate?.checks }));
    }, 550);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtimeType, files, autoPreview]);

  const handleAddFile = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newFileName.trim();
    if (!raw) return;
    if (raw.includes("..") || !/^[A-Za-z0-9._-]+$/.test(raw)) {
      setStatusBanner("Filename may only contain letters, numbers, dots, hyphens, and underscores.");
      return;
    }
    if (files.some((f) => f.path === raw)) {
      setStatusBanner(`File "${raw}" already exists.`);
      return;
    }
    if (files.length >= 15) {
      setStatusBanner("Studio supports up to 15 files per project.");
      return;
    }
    const nextFile: SkillFile = {
      path: raw,
      language: inferLanguage(raw),
      content: "",
    };
    setFiles((prev) => [...prev, nextFile]);
    setActivePath(raw);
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

  const handleSaveCloud = useCallback(async () => {
    if (!signedIn) {
      setStatusBanner("Sign in to save projects to your Learning Allied cloud workspace.");
      return;
    }
    setStatusBanner("Saving project...");
    try {
      const res = await saveSkillProject({
        projectId,
        title: projectTitle.trim() || "Untitled Project",
        categoryId: runtimeType === "sql" ? "data-science" : "programming",
        runtimeType,
        entryFile: files[0]?.path || (runtimeType === "web" ? "index.html" : runtimeType === "sql" ? "query.sql" : runtimeType === "javascript" ? "main.js" : "main.py"),
        files,
      });
      setProjectId(res.project.id);
      syncUrlProjectParam(res.project.id);
      setStatusBanner("Project saved!");
      await loadCloudProjects();
    } catch (err: any) {
      setStatusBanner(err?.message || "Failed to save project.");
    }
  }, [files, loadCloudProjects, projectId, projectTitle, runtimeType, signedIn, syncUrlProjectParam]);

  const handleLoadProject = (proj: SkillProjectRecord) => {
    if (!proj.files?.length) return;
    setProjectId(proj.id);
    syncUrlProjectParam(proj.id);
    setProjectTitle(proj.title);
    setRuntimeType(proj.runtimeType);
    setSelectedTemplateId(proj.runtimeType);
    setFiles(proj.files);
    setActivePath(proj.files[0].path);
    setConsoleLines([]);
    setStdout("");
    setStderr("");
    setErrorLine(null);
    setSqlTables(undefined);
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
  const hasAnyError =
    runtimeType === "web" || runtimeType === "javascript" ? webErr : Boolean(stderr);

  const starterTemplates = STUDIO_TEMPLATES.filter((t) => !t.questPrompt);
  const quests = STUDIO_TEMPLATES.filter((t) => Boolean(t.questPrompt));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Top IDE Toolbar */}
      <div className="skills-studio-toolbar">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", flex: "1 1 280px", minWidth: 0 }}>
          <button
            type="button"
            className="ws-btn ws-btn-sm ws-desktop-only"
            onClick={() => setShowExplorer((v) => !v)}
            title="Toggle explorer sidebar"
          >
            {showExplorer ? "Hide Explorer" : "Explorer"}
          </button>
          <input
            type="text"
            className="ws-input"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            aria-label="Project title"
            style={{
              fontWeight: 600,
              flex: "1 1 160px",
              minWidth: 0,
              maxWidth: 260,
              padding: "6px 10px",
            }}
          />
          <div className="skills-segmented" role="group" aria-label="Switch runtime">
            {starterTemplates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                className={`skills-seg-btn ${runtimeType === tpl.runtimeType && !activeTemplate?.questPrompt ? "active" : ""}`}
                onClick={() => applyStudioTemplate(tpl.id)}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          {runtimeType === "web" && (
            <button
              type="button"
              className={`ws-btn ws-btn-sm ${autoPreview ? "ws-btn-accent" : ""}`}
              onClick={() => setAutoPreview((v) => !v)}
            >
              Live {autoPreview ? "On" : "Off"}
            </button>
          )}
          {workerRunning ? (
            <button type="button" className="ws-btn ws-btn-sm" onClick={() => pyodideRunner.stop()}>
              Stop
            </button>
          ) : (
            <button
              type="button"
              className="ws-btn ws-btn-primary ws-btn-sm"
              onClick={runStudio}
              title="Run code (Ctrl+Enter)"
            >
              Run ▶
            </button>
          )}
          <button type="button" className="ws-btn ws-btn-sm" onClick={handleSaveCloud}>
            Save
          </button>
          <button type="button" className="ws-btn ws-btn-sm" onClick={handleExportJsonBundle}>
            Export
          </button>
        </div>
      </div>

      {/* Active Challenge Brief if a Quest is selected */}
      {activeTemplate?.questPrompt && (
        <div className="skills-quest-strip" role="region" aria-label="Active coding quest">
          <span className="ws-pill ws-pill-accent">Challenge</span>
          <span style={{ fontSize: 13, color: "var(--text-primary)", fontWeight: 500 }}>
            {activeTemplate.questPrompt}
          </span>
          {questChecks.length > 0 && (
            <span className="ws-pill" style={{ marginLeft: "auto" }}>
              {questChecks.filter((c) => c.passed).length}/{questChecks.length} checks passed
            </span>
          )}
        </div>
      )}

      {questCelebration && (
        <div className="skills-victory-banner" role="status">
          <div>
            <strong style={{ fontSize: 13.5, color: "var(--text-primary)" }}>
              Challenge Verified ·{" "}
              {questCelebration.xpAwarded > 0
                ? `+${questCelebration.xpAwarded} XP`
                : "All Checks Passed"}
            </strong>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
              Try another coding challenge or build freely in the studio.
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
            Next Challenge →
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
            {tab === "editor" ? "Editor" : tab === "output" ? `Output${hasAnyError ? " !" : ""}` : "AI Mentor"}
          </button>
        ))}
      </div>

      {/* Main Studio Grid */}
      <div className={`skills-studio-shell ${showExplorer ? "with-explorer" : ""}`}>
        {/* Explorer Rail (Desktop) */}
        {showExplorer && (
          <aside className="skills-explorer-rail ws-desktop-only-flex" aria-label="Studio explorer">
            <div className="skills-explorer-section">
              <div className="skills-explorer-title">
                <span>Files</span>
                <button
                  type="button"
                  className="ws-btn ws-btn-ghost ws-btn-sm"
                  onClick={() => setShowNewFileInput((v) => !v)}
                  style={{ height: 22, padding: "0 6px", fontSize: 11 }}
                >
                  + File
                </button>
              </div>

              {showNewFileInput && (
                <form onSubmit={handleAddFile} style={{ display: "flex", gap: 4, marginBottom: 6 }}>
                  <input
                    type="text"
                    className="ws-input"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="utils.py / app.js"
                    style={{ flex: 1, padding: "4px 8px", fontSize: 12 }}
                  />
                  <button type="submit" className="ws-btn ws-btn-primary ws-btn-sm" style={{ height: 26 }}>
                    Add
                  </button>
                </form>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {files.map((f) => (
                  <div key={f.path} className={`skills-explorer-item ${f.path === activeFile?.path ? "active" : ""}`}>
                    <button
                      type="button"
                      onClick={() => setActivePath(f.path)}
                      style={{ flex: 1, textAlign: "left", display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}
                    >
                      <span className="skills-lang-dot" style={{ background: langDotColor(f.language), marginRight: 0 }} />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {f.path}
                      </span>
                    </button>
                    {files.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Delete ${f.path}`}
                        onClick={() => handleDeleteFile(f.path)}
                        style={{ color: "var(--text-muted)", fontSize: 13, padding: "0 4px" }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="skills-explorer-section">
              <div className="skills-explorer-title">
                <span>Coding Challenges</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                {quests.map((q) => {
                  const solved = momentum.completedIds.includes(q.id);
                  const isCurrent = selectedTemplateId === q.id;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      className={`skills-explorer-item ${isCurrent ? "active" : ""}`}
                      onClick={() => applyStudioTemplate(q.id)}
                      style={{ textAlign: "left", justifyContent: "space-between" }}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {q.label}
                      </span>
                      <span style={{ fontSize: 11, color: solved ? "var(--green)" : "var(--text-muted)" }}>
                        {solved ? "✓" : `+${q.xpReward || 20}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="skills-explorer-section">
              <div className="skills-explorer-title">
                <span>Saved Projects ({savedProjects.length})</span>
              </div>
              {savedProjects.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--text-muted)", padding: "4px 6px" }}>
                  {signedIn ? "Click Save to store builds here." : "Sign in to sync projects."}
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  {savedProjects.map((proj) => (
                    <div key={proj.id} className={`skills-explorer-item ${projectId === proj.id ? "active" : ""}`}>
                      <button
                        type="button"
                        onClick={() => handleLoadProject(proj)}
                        style={{ flex: 1, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                      >
                        {proj.title}
                      </button>
                      <button
                        type="button"
                        aria-label={confirmDeleteProjId === proj.id ? `Confirm delete project ${proj.title}` : `Delete project ${proj.title}`}
                        onClick={async () => {
                          if (confirmDeleteProjId !== proj.id) {
                            setConfirmDeleteProjId(proj.id);
                            return;
                          }
                          setConfirmDeleteProjId(null);
                          try {
                            await deleteSkillProject(proj.id);
                            if (projectId === proj.id) {
                              setProjectId(undefined);
                              syncUrlProjectParam(undefined);
                            }
                            loadCloudProjects();
                          } catch (err: any) {
                            setStatusBanner(err?.message || "Could not delete project.");
                          }
                        }}
                        onBlur={() => {
                          if (confirmDeleteProjId === proj.id) setConfirmDeleteProjId(null);
                        }}
                        style={{ color: confirmDeleteProjId === proj.id ? "#ef4444" : "var(--text-muted)", fontSize: confirmDeleteProjId === proj.id ? 11 : 13, fontWeight: confirmDeleteProjId === proj.id ? 700 : 400, padding: "0 4px" }}
                      >
                        {confirmDeleteProjId === proj.id ? "Delete?" : "×"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Editor Pane */}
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
                </div>
              ))}
              {!showExplorer && (
                <button
                  type="button"
                  className="ws-btn ws-btn-sm"
                  onClick={() => setShowNewFileInput((v) => !v)}
                >
                  + File
                </button>
              )}
            </div>
            <span className="ws-pill">{runtimeBadgeLabel(runtimeType)}</span>
          </div>

          {activeFile && (
            <CodeEditorField
              file={activeFile}
              height="clamp(280px, 56dvh, 520px)"
              onRun={runStudio}
              onSave={handleSaveCloud}
              errorLine={errorLine}
              onChange={(val) =>
                setFiles((prev) =>
                  prev.map((f) => (f.path === activeFile.path ? { ...f, content: val } : f))
                )
              }
            />
          )}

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
                onClick={() => {
                  setDockTab("mentor");
                  setMobileView("mentor");
                  setMentorTrigger({
                    id: Date.now(),
                    mode: "debug",
                    prompt: errorLine
                      ? `Explain what went wrong on line ${errorLine} of ${activeFile?.path || "my code"} and how to fix it.`
                      : `Diagnose the error in my output and explain how to resolve it.`,
                  });
                }}
              >
                Explain Error with AI Mentor →
              </button>
            </div>
          )}
        </section>

        {/* Output + AI Mentor Pane */}
        <section className={`skills-lesson-pane ${mobileView === "editor" ? "skills-mobile-hidden" : ""}`}>
          <div className="skills-pane-header skills-desktop-only-flex">
            <div className="skills-segmented" role="tablist" aria-label="Studio output dock">
              <button
                type="button"
                role="tab"
                aria-selected={dockTab === "output"}
                className={`skills-seg-btn ${dockTab === "output" ? "active" : ""}`}
                onClick={() => setDockTab("output")}
              >
                Output{hasAnyError ? " !" : ""}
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
                {lastDurationMs}ms
              </span>
            )}
          </div>

          <div
            className={`${mobileView !== "output" ? "skills-mobile-hidden" : ""} ${
              dockTab !== "output" ? "skills-desktop-hidden" : ""
            }`}
            style={{ display: "flex", flexDirection: "column", flex: 1 }}
          >
            {runtimeType === "web" ? (
              <div>
                <div className="skills-output-subbar">
                  <span>Live Preview</span>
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
                      375px
                    </button>
                  </div>
                </div>
                <div className={`skills-preview-stage ${previewViewport === "mobile" ? "is-mobile" : ""}`}>
                  <iframe
                    ref={iframeRef}
                    title="Code Studio Live Preview"
                    className="skills-preview-iframe"
                    style={{ height: 320 }}
                    sandbox="allow-scripts"
                    srcDoc={webSrcdoc}
                  />
                </div>
                {consoleLines.length > 0 && (
                  <div className="skills-console-box">{consoleLines.join("\n")}</div>
                )}
              </div>
            ) : runtimeType === "javascript" ? (
              <div>
                <div className="skills-output-subbar">
                  <span>JavaScript Console</span>
                  <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Isolated Sandbox</span>
                </div>
                <iframe
                  ref={iframeRef}
                  title="Code Studio JS Runner"
                  sandbox="allow-scripts"
                  srcDoc={webSrcdoc}
                  style={{ display: "none" }}
                />
                <div className="skills-console-box" style={{ minHeight: 280 }}>
                  {consoleLines.length > 0
                    ? consoleLines.join("\n")
                    : "Click 'Run ▶' (or Ctrl+Enter) to execute JavaScript."}
                </div>
              </div>
            ) : runtimeType === "sql" ? (
              <div>
                <div className="skills-output-subbar">
                  <span>SQLite Query Result</span>
                  <span style={{ fontSize: 11, color: "var(--text-muted)" }}>In-Memory DB</span>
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
                    aria-label="Optional Python stdin"
                    style={{ fontSize: 12, padding: "3px 8px", width: 150 }}
                  />
                </div>
                <div className="skills-console-box" style={{ minHeight: 280 }}>
                  {stdout || "Click 'Run ▶' (or Ctrl+Enter) to execute Python in your browser."}
                  {stderr ? `\n\n--- Error ---\n${stderr}` : ""}
                </div>
              </div>
            )}

            {activeTemplate?.checks && activeTemplate.checks.length > 0 && (
              <div className="skills-checks-list">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: 12.5, color: "var(--text-primary)" }}>
                    Challenge Checks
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

          <div
            className={`${mobileView !== "mentor" ? "skills-mobile-hidden" : ""} ${
              dockTab !== "mentor" ? "skills-desktop-hidden" : ""
            }`}
          >
            <SkillsMentorPanel
              categoryId={runtimeType === "sql" ? "data-science" : "programming"}
              lessonTitle={projectTitle}
              learningGoal={activeTemplate?.questPrompt || `Freeform ${runtimeBadgeLabel(runtimeType)} build inside Code Studio`}
              runtimeType={runtimeType}
              files={files}
              activeFilePath={activeFile?.path || "main.py"}
              stdout={
                runtimeType === "web" || runtimeType === "javascript" ? webStdout : stdout
              }
              stderr={
                runtimeType === "web" || runtimeType === "javascript"
                  ? webErr
                    ? webStdout
                    : ""
                  : stderr
              }
              errorLine={errorLine}
              hasError={hasAnyError}
              checkResults={questChecks.map((c) => ({
                label: c.label,
                passed: c.passed,
                detail: c.detail,
              }))}
              signedIn={signedIn}
              externalTrigger={mentorTrigger}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
