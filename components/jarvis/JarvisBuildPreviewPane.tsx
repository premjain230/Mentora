"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  MAX_BUILD_PROJECTS,
  computeSimpleDiff,
  detectFileLang,
  makeSha,
  slugify,
  type BuildCommit,
  type BuildEnvVar,
  type BuildFile,
  type BuildIssue,
  type BuildProject,
} from "@/components/build/build-types";
import {
  AnalyticsPanel,
  DeploymentsPanel,
  DomainsSettingsPanel,
  EnvVarsPanel,
  IssuesPanel,
  OverviewPanel,
} from "@/components/build/BuildStudioPanels";

const STORAGE_KEY = "la_build_projects_v5";

type CanvasTab =
  | "preview"
  | "code"
  | "files"
  | "diff"
  | "overview"
  | "deployments"
  | "issues"
  | "env"
  | "analytics"
  | "settings";

const MORE_TABS: Array<[CanvasTab, string]> = [
  ["diff", "Diff"],
  ["overview", "Overview"],
  ["deployments", "Deployments"],
  ["issues", "Issues"],
  ["env", "Env Vars"],
  ["analytics", "Analytics"],
  ["settings", "Settings"],
];

function createProject(handle: string, appName: string, initialHtml = ""): BuildProject {
  const safeName = slugify(appName) || "jarvis-app";
  const files: BuildFile[] = [
    {
      path: "README.md",
      content: `# ${appName || safeName}\n\nBuilt inside Jarvis AI Canvas.\n`,
      language: "markdown",
    },
  ];
  if (initialHtml.trim()) {
    files.unshift({
      path: "index.html",
      content: initialHtml,
      language: "html",
    });
  }
  const initialCommit: BuildCommit = {
    id: makeSha(),
    sha: makeSha(),
    branch: "main",
    message: initialHtml.trim() ? "Initial AI build" : "Initial project created",
    author: handle || "builder",
    createdAt: new Date().toISOString(),
    snapshot: files.map((f) => ({ ...f })),
  };
  return {
    id: `proj_${makeSha()}`,
    appName: appName.trim() || "Jarvis App",
    slug: `${slugify(handle) || "builder"}-${safeName}`,
    description: "",
    githubRepo: "",
    customDomain: "",
    activeBranch: "main",
    branches: ["main", "dev"],
    targetLang: "html",
    inputLang: "Auto-Detect (Any Language)",
    prompt: "",
    files,
    commits: [initialCommit],
    issues: [],
    deployments: [],
    envVars: [],
    views: 0,
    buildsCount: initialHtml.trim() ? 1 : 0,
    updatedAt: new Date().toISOString(),
  };
}

export interface JarvisBuildPreviewPaneProps {
  html: string;
  appName: string;
  building: boolean;
  userHandle: string;
  getAuthToken: (() => Promise<string>) | null;
  onClose: () => void;
}

export function JarvisBuildPreviewPane({
  html,
  appName,
  building,
  userHandle,
  getAuthToken,
  onClose,
}: JarvisBuildPreviewPaneProps) {
  const [tab, setTab] = useState<CanvasTab>("preview");
  const [moreOpen, setMoreOpen] = useState(false);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [projects, setProjects] = useState<BuildProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState("");
  const [activeFilePath, setActiveFilePath] = useState("index.html");
  const [hydrated, setHydrated] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newBranchName, setNewBranchName] = useState("");
  const [commitMsg, setCommitMsg] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedDeploy, setCopiedDeploy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  // Load saved Build Studio projects from localStorage (seamless carryover)
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as BuildProject[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProjects(parsed.slice(0, MAX_BUILD_PROJECTS));
          setActiveProjectId(parsed[0].id);
          setActiveFilePath(
            parsed[0].files.find((f) => f.path === "index.html")?.path ||
              parsed[0].files[0]?.path ||
              "README.md"
          );
          setHydrated(true);
          return;
        }
      }
    } catch {}
    const initial = createProject(userHandle, appName || "Jarvis App", html || "");
    setProjects([initial]);
    setActiveProjectId(initial.id);
    setActiveFilePath(html.trim() ? "index.html" : "README.md");
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist changes to localStorage
  useEffect(() => {
    if (!hydrated || projects.length === 0) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(projects.slice(0, MAX_BUILD_PROJECTS))
      );
    } catch {}
  }, [projects, hydrated]);

  // Sync incoming AI-generated HTML into the active project automatically
  useEffect(() => {
    if (!hydrated || !html || !html.trim()) return;
    setProjects((prev) => {
      if (prev.length === 0) {
        const created = createProject(userHandle, appName || "Jarvis App", html);
        setActiveProjectId(created.id);
        setActiveFilePath("index.html");
        return [created];
      }
      const targetId = activeProjectId || prev[0].id;
      return prev.map((p) => {
        if (p.id !== targetId) return p;
        const currentHtml = p.files.find((f) => f.path === "index.html")?.content || "";
        if (currentHtml === html) return p;
        const exists = p.files.some((f) => f.path === "index.html");
        const nextFiles = exists
          ? p.files.map((f) => (f.path === "index.html" ? { ...f, content: html } : f))
          : [{ path: "index.html", content: html, language: "html" }, ...p.files];
        return {
          ...p,
          appName: appName && p.appName === "Jarvis App" ? appName : p.appName,
          files: nextFiles,
          buildsCount: (p.buildsCount || 0) + 1,
          updatedAt: new Date().toISOString(),
        };
      });
    });
    setActiveFilePath("index.html");
    setTab("preview");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html, hydrated]);

  const project = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0] || null,
    [projects, activeProjectId]
  );

  const activeFile = useMemo(
    () =>
      project?.files.find((f) => f.path === activeFilePath) ||
      project?.files.find((f) => f.path.endsWith(".html")) ||
      project?.files[0] ||
      null,
    [project, activeFilePath]
  );

  const htmlPreview = useMemo(() => {
    const fileHtml = project?.files.find((f) => f.path.endsWith(".html"))?.content || "";
    return fileHtml.trim() || html.trim() || "";
  }, [project, html]);

  const hasHtml = Boolean(htmlPreview);
  const appSlug = useMemo(() => {
    const name = project?.appName || appName || "jarvis-app";
    return `${slugify(userHandle) || "builder"}-${slugify(name) || "app"}`;
  }, [project, appName, userHandle]);

  const liveDomainPreview = project?.customDomain?.trim()
    ? project.customDomain.trim().replace(/^https?:\/\//i, "")
    : `learningallied.world/apps/${appSlug}`;

  const updateProject = (updater: (p: BuildProject) => BuildProject) => {
    if (!project) return;
    setProjects((prev) =>
      prev.map((item) =>
        item.id === project.id
          ? { ...updater(item), updatedAt: new Date().toISOString() }
          : item
      )
    );
  };

  const diffLines = useMemo(() => {
    if (!project || !activeFile) return [];
    const last = project.commits[0]?.snapshot.find((f) => f.path === activeFile.path);
    return computeSimpleDiff(last?.content || "", activeFile.content);
  }, [project, activeFile]);

  const handleCopy = async () => {
    const textToCopy = activeFile?.content || htmlPreview;
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {}
  };

  const handleCommit = () => {
    if (!project) return;
    const msg = commitMsg.trim() || `Update ${activeFile?.path || "files"}`;
    const c: BuildCommit = {
      id: makeSha(),
      sha: makeSha(),
      branch: project.activeBranch,
      message: msg,
      author: userHandle || "builder",
      createdAt: new Date().toISOString(),
      snapshot: project.files.map((f) => ({ ...f })),
    };
    updateProject((p) => ({ ...p, commits: [c, ...p.commits].slice(0, 30) }));
    setCommitMsg("");
    setStatusMsg(`Committed "${msg}" (${c.sha}) on ${project.activeBranch}`);
  };

  const handlePublish = async () => {
    if (!hasHtml || publishing || !project) return;
    if (!getAuthToken) {
      setStatusMsg("Sign in to publish live.");
      return;
    }
    setPublishing(true);
    setStatusMsg("");
    const start = Date.now();
    try {
      const token = await getAuthToken();
      const res = await fetch("/api/build/publish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          appName: project.appName || appName || "Jarvis App",
          slug: appSlug,
          ownerHandle: userHandle || "builder",
          code: htmlPreview,
          githubRepo: project.githubRepo,
          customDomain: project.customDomain,
          searchable: project.searchable !== false,
          isPublic: project.isPublic !== false,
          seoDescription: project.seoDescription || "",
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Publish failed.");
      const url = String(json?.url || `/apps/${appSlug}`);
      updateProject((p) => ({
        ...p,
        slug: appSlug,
        deployments: [
          {
            id: makeSha(),
            url,
            branch: p.activeBranch,
            commitSha: p.commits[0]?.sha || makeSha(),
            message: p.commits[0]?.message || `Deploy ${p.appName}`,
            status: "Ready" as const,
            environment: (p.activeBranch === "main" ? "Production" : "Preview") as
              | "Production"
              | "Preview",
            durationMs: Math.max(420, Date.now() - start),
            createdAt: new Date().toISOString(),
          },
          ...p.deployments,
        ].slice(0, 25),
      }));
      setPublishedUrl(url);
      setStatusMsg(`Live at ${url}`);
    } catch (err: any) {
      setStatusMsg(err?.message || "Could not publish app.");
    } finally {
      setPublishing(false);
    }
  };

  const handleNewProject = () => {
    if (projects.length >= MAX_BUILD_PROJECTS) {
      setStatusMsg(`Max ${MAX_BUILD_PROJECTS} projects reached. Delete one in Settings.`);
      return;
    }
    const created = createProject(userHandle, `app-${projects.length + 1}`, "");
    setProjects((prev) => [created, ...prev].slice(0, MAX_BUILD_PROJECTS));
    setActiveProjectId(created.id);
    setActiveFilePath("README.md");
    setPublishedUrl(null);
    setStatusMsg(`Created project "${created.appName}"`);
  };

  const isMoreTabActive = MORE_TABS.some(([id]) => id === tab);

  return (
    <aside
      aria-label="Live Build Canvas"
      className="jarvis-build-preview-pane"
      style={{
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        minHeight: 0,
        height: "100%",
        background: "#09090b",
        color: "#ededed",
        borderLeft: "1px solid var(--border, #27272a)",
        overflow: "hidden",
        position: "relative",
      }}
    >
      <style>{`
        .jarvis-build-preview-pane .vc-card { background: #0a0a0a; border: 1px solid #222; border-radius: 10px; overflow: hidden; }
        .jarvis-build-preview-pane .vc-card-head { padding: 12px 16px; border-bottom: 1px solid #1f1f1f; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
        .jarvis-build-preview-pane .vc-pad { padding: 16px; }
        .jarvis-build-preview-pane .vc-overview-grid { display: grid; grid-template-columns: 1fr; gap: 14px; padding: 14px; }
        .jarvis-build-preview-pane .vc-preview-thumb { width: 100%; height: 150px; border-radius: 8px; border: 1px solid #222; overflow: hidden; background: #111; }
        .jarvis-build-preview-pane .vc-page-title { margin: 0; font-size: 19px; font-weight: 600; }
        .jarvis-build-preview-pane .vc-meta-label { font-size: 11.5px; color: #71717a; margin-bottom: 2px; }
        .jarvis-build-preview-pane .vc-stat { font-size: 20px; font-weight: 600; color: #ededed; }
        .jarvis-build-preview-pane .vc-sub { font-size: 11.5px; color: #71717a; margin-top: 2px; }
        .jarvis-build-preview-pane .vc-list { background: #0a0a0a; border: 1px solid #222; border-radius: 10px; overflow: hidden; }
        .jarvis-build-preview-pane .vc-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 10px 14px; border-bottom: 1px solid #1a1a1a; }
        .jarvis-build-preview-pane .vc-row:last-child { border-bottom: none; }
        .jarvis-build-preview-pane .vc-empty { padding: 24px 14px; text-align: center; color: #71717a; font-size: 12.5px; }
        .jarvis-build-preview-pane .vc-btn { display: inline-flex; align-items: center; gap: 5px; padding: 5px 11px; border-radius: 7px; font-size: 12px; font-weight: 600; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
        .jarvis-build-preview-pane .vc-btn-white { background: #ededed; color: #000; }
        .jarvis-build-preview-pane .vc-btn-ghost { background: #111113; color: #ededed; border-color: #2a2a2a; }
        .jarvis-build-preview-pane .vc-btn-danger { background: transparent; color: #f87171; border-color: #450a0a; }
        .jarvis-build-preview-pane .vc-input { padding: 6px 9px; border-radius: 7px; border: 1px solid #2a2a2a; background: #050505; color: #ededed; font-size: 12px; outline: none; }
        .jarvis-build-preview-pane .vc-badge { padding: 2px 7px; border-radius: 999px; font-size: 10.5px; background: #171717; border: 1px solid #2a2a2a; color: #d4d4d8; }
        .jarvis-build-preview-pane .vc-badge-blue { padding: 2px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 600; background: #1d4ed8; color: #fff; }
        @media (max-width: 900px) {
          .jarvis-build-preview-pane {
            position: fixed;
            inset: 0;
            z-index: 80;
            width: 100vw;
            height: 100dvh;
            border-left: none;
          }
        }
      `}</style>

      {/* Gemini Canvas / Grok Studio-style Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "8px 12px",
          borderBottom: "1px solid #222226",
          background: "#0d0d10",
          flexWrap: "wrap",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          {projects.length > 0 && project ? (
            <select
              aria-label="Switch Build project"
              value={project.id}
              onChange={(e) => {
                const found = projects.find((p) => p.id === e.target.value);
                if (found) {
                  setActiveProjectId(found.id);
                  setActiveFilePath(
                    found.files.find((f) => f.path.endsWith(".html"))?.path ||
                      found.files[0]?.path ||
                      "README.md"
                  );
                }
              }}
              style={{
                padding: "4px 8px",
                borderRadius: 8,
                border: "1px solid #27272a",
                background: "#141417",
                color: "#f4f4f5",
                fontSize: 12,
                fontWeight: 600,
                maxWidth: 140,
                outline: "none",
              }}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.appName}
                </option>
              ))}
            </select>
          ) : null}
          <button
            type="button"
            onClick={handleNewProject}
            title={`New project (${projects.length}/${MAX_BUILD_PROJECTS})`}
            style={{
              width: 24,
              height: 24,
              borderRadius: 7,
              border: "1px solid #27272a",
              background: "#141417",
              color: "#d4d4d8",
              cursor: "pointer",
              fontSize: 14,
              lineHeight: 1,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            +
          </button>

          {/* Compact Primary Tabs */}
          <div style={{ display: "flex", alignItems: "center", gap: 3, marginLeft: 4 }}>
            {(
              [
                ["preview", "Preview"],
                ["code", "Code"],
                ["files", "Files"],
              ] as [CanvasTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setMoreOpen(false);
                }}
                style={{
                  padding: "4px 10px",
                  borderRadius: 999,
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  border: "1px solid transparent",
                  background: tab === id ? "#ededed" : "rgba(255,255,255,0.06)",
                  color: tab === id ? "#09090b" : "#d4d4d8",
                }}
              >
                {label}
              </button>
            ))}

            <div style={{ position: "relative" }}>
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                style={{
                  padding: "4px 9px",
                  borderRadius: 999,
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  border: "1px solid rgba(255,255,255,0.12)",
                  background: isMoreTabActive ? "#ededed" : "rgba(255,255,255,0.06)",
                  color: isMoreTabActive ? "#09090b" : "#d4d4d8",
                }}
              >
                {isMoreTabActive
                  ? MORE_TABS.find(([id]) => id === tab)?.[1]
                  : "More"}{" "}
                ▾
              </button>
              {moreOpen && (
                <>
                  <div
                    onClick={() => setMoreOpen(false)}
                    style={{ position: "fixed", inset: 0, zIndex: 40 }}
                  />
                  <div
                    role="menu"
                    style={{
                      position: "absolute",
                      top: "calc(100% + 6px)",
                      left: 0,
                      minWidth: 150,
                      background: "#141417",
                      border: "1px solid #27272a",
                      borderRadius: 10,
                      padding: 4,
                      zIndex: 50,
                      boxShadow: "0 12px 30px rgba(0,0,0,0.45)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 1,
                    }}
                  >
                    {MORE_TABS.map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setTab(id);
                          setMoreOpen(false);
                        }}
                        style={{
                          padding: "7px 10px",
                          borderRadius: 7,
                          border: "none",
                          textAlign: "left",
                          fontSize: 12,
                          fontWeight: tab === id ? 700 : 500,
                          cursor: "pointer",
                          background: tab === id ? "rgba(255,255,255,0.1)" : "transparent",
                          color: "#f4f4f5",
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {tab === "preview" && hasHtml ? (
            <div style={{ display: "flex", gap: 3 }}>
              {(["desktop", "mobile"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setViewport(v)}
                  style={{
                    padding: "3px 8px",
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: "pointer",
                    border: "1px solid rgba(255,255,255,0.12)",
                    background: viewport === v ? "rgba(255,255,255,0.16)" : "transparent",
                    color: viewport === v ? "#fff" : "#a1a1aa",
                  }}
                >
                  {v === "desktop" ? "Desktop" : "Mobile"}
                </button>
              ))}
            </div>
          ) : null}

          {publishedUrl ? (
            <Link
              href={publishedUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: "4px 10px",
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 600,
                textDecoration: "none",
                border: "1px solid rgba(16,185,129,0.4)",
                background: "rgba(16,185,129,0.14)",
                color: "#6ee7b7",
              }}
            >
              Live ↗
            </Link>
          ) : null}

          <button
            type="button"
            disabled={!hasHtml || publishing || building}
            onClick={() => void handlePublish()}
            style={{
              padding: "4px 11px",
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight: 700,
              cursor: !hasHtml || publishing || building ? "not-allowed" : "pointer",
              border: "none",
              background: hasHtml && !building ? "#ffffff" : "#27272a",
              color: hasHtml && !building ? "#09090b" : "#71717a",
            }}
          >
            {publishing ? "Publishing…" : "Publish"}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close live preview"
            title="Close preview"
            style={{
              width: 26,
              height: 26,
              borderRadius: 999,
              border: "1px solid rgba(255,255,255,0.12)",
              background: "transparent",
              color: "#a1a1aa",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 15,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>
      </div>

      {statusMsg ? (
        <div
          style={{
            padding: "5px 12px",
            fontSize: 11.5,
            background: "rgba(59,130,246,0.12)",
            color: "#93c5fd",
            borderBottom: "1px solid rgba(59,130,246,0.22)",
            flexShrink: 0,
          }}
        >
          {statusMsg}
        </div>
      ) : null}

      {/* Body */}
      {tab === "preview" ? (
        hasHtml ? (
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              justifyContent: "center",
              alignItems: "stretch",
              padding: viewport === "mobile" ? 16 : 0,
              background: "#09090b",
              overflow: "auto",
            }}
          >
            <iframe
              title={project?.appName || appName || "Live Website Preview"}
              sandbox="allow-scripts allow-forms"
              srcDoc={htmlPreview}
              style={{
                width: viewport === "mobile" ? 390 : "100%",
                height: "100%",
                minHeight: 420,
                border: viewport === "mobile" ? "1px solid #27272a" : "none",
                borderRadius: viewport === "mobile" ? 20 : 0,
                background: "#fff",
              }}
            />
          </div>
        ) : (
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: 32,
              textAlign: "center",
              gap: 10,
            }}
          >
            <div style={{ fontSize: 28, color: "#a78bfa" }}>{building ? "…" : "✦"}</div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
              {building ? "Building your live preview…" : "Build Canvas ready"}
            </h3>
            <p
              style={{
                margin: 0,
                fontSize: 12.5,
                color: "#71717a",
                maxWidth: 320,
                lineHeight: 1.5,
              }}
            >
              {building
                ? "Jarvis is crafting your HTML, CSS, and interactive JS. The preview will appear automatically."
                : "Describe any website or app in Jarvis chat to generate, edit, preview, and publish it right here."}
            </p>
          </div>
        )
      ) : (
        <div style={{ flex: 1, minHeight: 0, overflow: "auto", padding: 14 }}>
          {tab === "code" || tab === "diff" ? (
            <div
              style={{
                border: "1px solid #30363d",
                borderRadius: 10,
                overflow: "hidden",
                background: "#0d1117",
                display: "flex",
                flexDirection: "column",
                minHeight: 460,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 12px",
                  background: "#161b22",
                  borderBottom: "1px solid #30363d",
                  gap: 8,
                }}
              >
                <strong style={{ fontSize: 12.5, color: "#e6edf3" }}>
                  {activeFile?.path || "index.html"}
                </strong>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="vc-btn vc-btn-ghost"
                    onClick={() => setReadOnly((v) => !v)}
                  >
                    {readOnly ? "Read-Only" : "Editing"}
                  </button>
                  <button
                    type="button"
                    className="vc-btn vc-btn-ghost"
                    onClick={() => void handleCopy()}
                  >
                    {copiedCode ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
              {tab === "diff" ? (
                <div
                  style={{
                    flex: 1,
                    overflow: "auto",
                    padding: 12,
                    fontFamily: "ui-monospace, Menlo, monospace",
                    fontSize: 12,
                  }}
                >
                  {diffLines.map((line, i) => (
                    <div
                      key={i}
                      style={{
                        padding: "1px 8px",
                        background:
                          line.type === "add"
                            ? "rgba(46,160,67,0.18)"
                            : line.type === "del"
                            ? "rgba(248,81,73,0.18)"
                            : "transparent",
                        color:
                          line.type === "add"
                            ? "#7ee787"
                            : line.type === "del"
                            ? "#ffa198"
                            : "#8b949e",
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {line.type === "add" ? "+ " : line.type === "del" ? "- " : "  "}
                      {line.text}
                    </div>
                  ))}
                </div>
              ) : (
                <textarea
                  value={activeFile?.content || ""}
                  readOnly={readOnly}
                  onChange={(e) => {
                    if (readOnly || !activeFile) return;
                    const nextVal = e.target.value;
                    updateProject((p) => ({
                      ...p,
                      files: p.files.map((f) =>
                        f.path === activeFile.path ? { ...f, content: nextVal } : f
                      ),
                    }));
                  }}
                  spellCheck={false}
                  style={{
                    flex: 1,
                    minHeight: 380,
                    padding: 12,
                    background: readOnly ? "#161b22" : "#0d1117",
                    color: "#e6edf3",
                    border: "none",
                    fontFamily: "ui-monospace, Menlo, monospace",
                    fontSize: 12,
                    lineHeight: 1.55,
                    outline: "none",
                    resize: "vertical",
                  }}
                />
              )}
              {project ? (
                <div
                  style={{
                    display: "flex",
                    gap: 6,
                    padding: 8,
                    borderTop: "1px solid #30363d",
                    background: "#161b22",
                  }}
                >
                  <input
                    className="vc-input"
                    style={{ flex: 1, background: "#0d1117", borderColor: "#30363d" }}
                    placeholder={`Commit on ${project.activeBranch}...`}
                    value={commitMsg}
                    onChange={(e) => setCommitMsg(e.target.value)}
                  />
                  <button
                    type="button"
                    className="vc-btn"
                    style={{ background: "#238636", color: "#fff" }}
                    onClick={handleCommit}
                  >
                    Commit
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === "files" && project ? (
            <div
              style={{
                border: "1px solid #30363d",
                borderRadius: 10,
                overflow: "hidden",
                background: "#0d1117",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                  padding: "10px 12px",
                  background: "#161b22",
                  borderBottom: "1px solid #30363d",
                }}
              >
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <select
                    className="vc-input"
                    value={project.activeBranch}
                    onChange={(e) =>
                      updateProject((p) => ({ ...p, activeBranch: e.target.value }))
                    }
                  >
                    {project.branches.map((b) => (
                      <option key={b} value={b}>
                        ⎇ {b}
                      </option>
                    ))}
                  </select>
                  <input
                    className="vc-input"
                    style={{ width: 96 }}
                    placeholder="+ branch"
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                  />
                  {newBranchName.trim() ? (
                    <button
                      type="button"
                      className="vc-btn vc-btn-ghost"
                      onClick={() => {
                        const c = slugify(newBranchName);
                        if (!c) return;
                        updateProject((p) => ({
                          ...p,
                          branches: p.branches.includes(c) ? p.branches : [...p.branches, c],
                          activeBranch: c,
                        }));
                        setNewBranchName("");
                      }}
                    >
                      Add
                    </button>
                  ) : null}
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="vc-input"
                    style={{ width: 120 }}
                    placeholder="styles.css"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                  />
                  <button
                    type="button"
                    className="vc-btn"
                    style={{ background: "#238636", color: "#fff" }}
                    onClick={() => {
                      const clean = newFileName.trim().replace(/^\/+/, "");
                      if (!clean) return;
                      updateProject((p) => ({
                        ...p,
                        files: p.files.some((f) => f.path === clean)
                          ? p.files
                          : [
                              ...p.files,
                              {
                                path: clean,
                                content: `// ${clean}\n`,
                                language: detectFileLang(clean),
                              },
                            ],
                      }));
                      setActiveFilePath(clean);
                      setTab("code");
                      setNewFileName("");
                    }}
                  >
                    + File
                  </button>
                </div>
              </div>
              {project.files.map((f) => (
                <div
                  key={f.path}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "9px 12px",
                    borderBottom: "1px solid #21262d",
                    fontSize: 12.5,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFilePath(f.path);
                      setTab("code");
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#e6edf3",
                      cursor: "pointer",
                      fontWeight: 500,
                    }}
                  >
                    📄 {f.path}
                  </button>
                  <span style={{ color: "#8b949e", fontSize: 11.5 }}>
                    {f.content.split("\n").length} lines
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {tab === "overview" && project ? (
            <OverviewPanel
              project={project}
              liveUrl={liveDomainPreview}
              publishedUrl={publishedUrl}
              creditsUsd={null}
              projectCount={projects.length}
              maxProjects={MAX_BUILD_PROJECTS}
              publishing={publishing}
              onPublish={() => void handlePublish()}
              onSwitchTab={(t) => setTab(t as CanvasTab)}
            />
          ) : null}

          {tab === "deployments" && project ? (
            <DeploymentsPanel
              deployments={project.deployments}
              publishing={publishing}
              onRedeploy={() => void handlePublish()}
            />
          ) : null}

          {tab === "env" && project ? (
            <EnvVarsPanel
              envVars={project.envVars}
              onAddEnv={(key, value, scope) =>
                updateProject((p) => ({
                  ...p,
                  envVars: [
                    ...p.envVars,
                    { id: makeSha(), key, value, scope } as BuildEnvVar,
                  ],
                }))
              }
              onDeleteEnv={(id) =>
                updateProject((p) => ({
                  ...p,
                  envVars: p.envVars.filter((e) => e.id !== id),
                }))
              }
            />
          ) : null}

          {tab === "issues" && project ? (
            <IssuesPanel
              issues={project.issues}
              onAddIssue={(title, description, label) =>
                updateProject((p) => ({
                  ...p,
                  issues: [
                    {
                      id: makeSha(),
                      number: p.issues.length + 1,
                      title,
                      description,
                      label,
                      status: "open",
                      createdAt: new Date().toISOString(),
                    } as BuildIssue,
                    ...p.issues,
                  ],
                }))
              }
              onToggleIssue={(id) =>
                updateProject((p) => ({
                  ...p,
                  issues: p.issues.map((i) =>
                    i.id === id
                      ? { ...i, status: i.status === "open" ? "closed" : "open" }
                      : i
                  ),
                }))
              }
              onDeleteIssue={(id) =>
                updateProject((p) => ({
                  ...p,
                  issues: p.issues.filter((i) => i.id !== id),
                }))
              }
            />
          ) : null}

          {tab === "analytics" && project ? <AnalyticsPanel project={project} /> : null}

          {tab === "settings" && project ? (
            <DomainsSettingsPanel
              project={project}
              onUpdateMeta={(patch) => updateProject((p) => ({ ...p, ...patch }))}
              copiedDeploy={copiedDeploy}
              onCopyGithubSteps={async () => {
                const repo =
                  project.githubRepo ||
                  `https://github.com/${slugify(userHandle) || "builder"}/${slugify(
                    project.appName
                  )}.git`;
                try {
                  await navigator.clipboard.writeText(
                    `git init\ngit add .\ngit commit -m "${
                      project.commits[0]?.message || "Initial commit"
                    }"\ngit branch -M ${project.activeBranch}\ngit remote add origin ${repo}\ngit push -u origin ${project.activeBranch}`
                  );
                  setCopiedDeploy(true);
                  setTimeout(() => setCopiedDeploy(false), 1800);
                } catch {}
              }}
              onDeleteProject={() => {
                const remaining = projects.filter((p) => p.id !== project.id);
                setProjects(remaining);
                if (remaining.length > 0) {
                  setActiveProjectId(remaining[0].id);
                  setActiveFilePath(remaining[0].files[0]?.path || "README.md");
                } else {
                  const fresh = createProject(userHandle, "Jarvis App", "");
                  setProjects([fresh]);
                  setActiveProjectId(fresh.id);
                  setActiveFilePath("README.md");
                }
              }}
            />
          ) : null}
        </div>
      )}
    </aside>
  );
}
