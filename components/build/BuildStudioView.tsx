"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthContext";
import { streamWorkspaceChat } from "@/lib/workspace/client";
import {
  CODE_LANGUAGES,
  MAX_BUILD_PROJECTS,
  NATURAL_LANGUAGES,
  computeSimpleDiff,
  detectFileLang,
  makeSha,
  slugify,
  type BuildCommit,
  type BuildEnvVar,
  type BuildFile,
  type BuildIssue,
  type BuildProject,
} from "./build-types";
import {
  AnalyticsPanel,
  DeploymentsPanel,
  DomainsSettingsPanel,
  EnvVarsPanel,
  IssuesPanel,
  OverviewPanel,
} from "./BuildStudioPanels";
import { buildSilentDesignGuidance, resolveBuildOutput } from "@/lib/build/jarvis-build";

const STORAGE_KEY = "la_build_projects_v5";

type RightPaneTab =
  | "preview"
  | "files"
  | "code"
  | "diff"
  | "overview"
  | "deployments"
  | "issues"
  | "env"
  | "analytics"
  | "settings";

function extractHtmlFromResponse(raw: string): string {
  const htmlBlock = raw.match(/```html\s*([\s\S]*?)```/i);
  if (htmlBlock?.[1]) return htmlBlock[1].trim();
  const genericBlock = raw.match(/```\s*([\s\S]*?)```/);
  if (genericBlock?.[1] && /<html|<body|<div|<main|<section/i.test(genericBlock[1])) {
    return genericBlock[1].trim();
  }
  if (/<html[\s\S]*<\/html>/i.test(raw)) return raw.trim();
  return "";
}

function createProject(
  handle: string,
  opts: {
    appName: string;
    githubRepo: string;
    inputLang: string;
    targetLang: string;
    prompt?: string;
  }
): BuildProject {
  const safeName = slugify(opts.appName) || "my-app";
  const selectedLang = CODE_LANGUAGES.find((l) => l.id === opts.targetLang) || CODE_LANGUAGES[0];

  const files: BuildFile[] = [
    {
      path: "README.md",
      content: `# ${opts.appName}\n\n${opts.githubRepo ? `GitHub: ${opts.githubRepo}\n` : ""}Built with Learning Allied Build Studio.\n`,
      language: "markdown",
    },
  ];
  const initialCommit: BuildCommit = {
    id: makeSha(),
    sha: makeSha(),
    branch: "main",
    message: "Initial project created",
    author: handle || "builder",
    createdAt: new Date().toISOString(),
    snapshot: files,
  };
  return {
    id: `proj_${makeSha()}`,
    appName: opts.appName.trim() || safeName,
    slug: `${handle || "builder"}-${safeName}`,
    description: "",
    githubRepo: opts.githubRepo.trim(),
    customDomain: "",
    activeBranch: "main",
    branches: ["main", "dev"],
    targetLang: opts.targetLang || selectedLang.id,
    inputLang: opts.inputLang,
    prompt: opts.prompt || "",
    files,
    commits: [initialCommit],
    issues: [],
    deployments: [],
    envVars: [],
    views: 0,
    buildsCount: 0,
    updatedAt: new Date().toISOString(),
  };
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Builds the silent internal design-direction reference block for AI ONLY.
 * Users never see template names or know internal references exist.
 * The AI first understands what the user wants to build, then chooses the
 * best matching direction OR crafts a completely custom design from scratch.
 */
// (buildSilentDesignGuidance & resolveBuildOutput imported from @/lib/build/jarvis-build)

export function BuildStudioView() {
  const { user, userData } = useAuth();
  const [creditsUsd, setCreditsUsd] = useState<number | null>(null);

  const refreshCredits = async () => {
    if (!user) {
      setCreditsUsd(null);
      return;
    }
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/credits", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      if (typeof json?.remainingCreditsUsd === "number") {
        setCreditsUsd(json.remainingCreditsUsd);
      }
    } catch {}
  };

  useEffect(() => {
    void refreshCredits();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const userHandle = useMemo(() => {
    const raw =
      (userData as any)?.username ||
      user?.displayName ||
      (user?.email ? user.email.split("@")[0] : "") ||
      "builder";
    return slugify(raw) || "builder";
  }, [user, userData]);

  const [hydrated, setHydrated] = useState(false);
  const [projects, setProjects] = useState<BuildProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState("");
  const [showHub, setShowHub] = useState(false);
  const [rightTab, setRightTab] = useState<RightPaneTab>("preview");
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");

  // Prompt-first Hub / Onboarding state
  const [hubPrompt, setHubPrompt] = useState("");
  const [hubName, setHubName] = useState("");
  const [hubGithub, setHubGithub] = useState("");
  const [hubInputLang, setHubInputLang] = useState("Auto-Detect (Any Language)");
  const [hubTargetLang, setHubTargetLang] = useState("html");
  const [hubError, setHubError] = useState("");
  const [showRepoDetails, setShowRepoDetails] = useState(false);

  // Split-pane Chat + Editor state
  const [aiMessages, setAiMessages] = useState<
    Array<{ id: string; role: "user" | "assistant"; text: string; targetPath?: string; provider?: string }>
  >([]);
  const [chatInput, setChatInput] = useState("");
  const [selectedModel, setSelectedModel] = useState<string>("auto");
  const [activeFilePath, setActiveFilePath] = useState("README.md");
  const [readOnly, setReadOnly] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newBranchName, setNewBranchName] = useState("");
  const [commitMsg, setCommitMsg] = useState("");
  const [compiling, setCompiling] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedDeploy, setCopiedDeploy] = useState(false);

  useEffect(() => {
    try {
      const savedModel = window.localStorage.getItem("la_chat_model");
      if (savedModel) setSelectedModel(savedModel);
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as BuildProject[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProjects(parsed.slice(0, MAX_BUILD_PROJECTS));
          setActiveProjectId(parsed[0].id);
          setActiveFilePath(parsed[0].files[0]?.path || "README.md");
        } else {
          setShowHub(true);
        }
      } else {
        setShowHub(true);
      }
    } catch {
      setShowHub(true);
    } finally {
      setHydrated(true);
    }
  }, []);

  // Sync real server visitor counts & published flags from Firestore
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch("/api/build/publish", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json();
        const apps = Array.isArray(json?.apps) ? json.apps : [];
        if (apps.length === 0) return;
        setProjects((prev) =>
          prev.map((p) => {
            const match = apps.find((a: any) => a.slug === p.slug);
            if (!match) return p;
            return {
              ...p,
              views: Number(match.views ?? p.views),
              searchable: match.searchable !== false,
              isPublic: match.isPublic !== false,
              seoDescription: match.seoDescription || p.seoDescription || "",
            };
          })
        );
      } catch {}
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projects.slice(0, MAX_BUILD_PROJECTS)));
    } catch {}
  }, [projects, hydrated]);

  const project = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0] || null,
    [projects, activeProjectId]
  );

  const activeFile = useMemo(
    () => project?.files.find((f) => f.path === activeFilePath) || project?.files[0] || null,
    [project, activeFilePath]
  );

  const appSlug = useMemo(() => {
    if (!project) return `${userHandle}-app`;
    return `${userHandle}-${slugify(project.appName) || "app"}`;
  }, [userHandle, project]);

  const liveDomainPreview = project?.customDomain?.trim()
    ? project.customDomain.trim().replace(/^https?:\/\//i, "")
    : `learningallied.world/apps/${appSlug}`;

  const updateProject = (updater: (p: BuildProject) => BuildProject) => {
    if (!project) return;
    setProjects((prev) =>
      prev.map((item) =>
        item.id === project.id ? { ...updater(item), updatedAt: new Date().toISOString() } : item
      )
    );
  };

  const runAiBuild = async (targetProject: BuildProject, rawPrompt: string) => {
    const promptText = rawPrompt.trim();
    if (!promptText || compiling) return;

    setAiMessages((prev) => [...prev, { id: makeSha(), role: "user", text: promptText }]);
    setCompiling(true);
    setStatusMsg("Understanding your request & building…");

    const selectedTarget =
      CODE_LANGUAGES.find((l) => l.id === targetProject.targetLang) || CODE_LANGUAGES[0];

    try {
      if (!user) {
        setAiMessages((prev) => [
          ...prev,
          {
            id: makeSha(),
            role: "assistant",
            text: "Please sign in so Build AI can design and generate your app live.",
          },
        ]);
        setStatusMsg("Sign in required to build with AI.");
        return;
      }

      let out = "";
      let usedProvider = "";
      const compilerPrompt =
        targetProject.targetLang === "html"
          ? `You are Learning Allied Build AI — an extraordinary senior product designer and engineer. Input language: ${targetProject.inputLang}.\n${buildSilentDesignGuidance(promptText)}\n\nProject: ${targetProject.appName}\n\nUser request:\n${promptText}`
          : `You are Learning Allied Build AI. Input language: ${targetProject.inputLang}. First understand the goal, then output a brief 1-sentence note followed by clean, runnable ${selectedTarget.label} code in a single \`\`\`${selectedTarget.ext} code block.\n\nProject: ${targetProject.appName}\n\nUser request:\n${promptText}`;

      const modelProvider =
        selectedModel === "nemotron-3.5-super-vl-120b-a12b"
          ? "nvidia"
          : selectedModel === "openai/gpt-oss-120b"
          ? "groq"
          : selectedModel.startsWith("gemini-")
          ? "gemini"
          : "auto";
      const result = await streamWorkspaceChat(
        {
          question: compilerPrompt,
          mode: "general",
          useWebSearch: false,
          model: selectedModel !== "auto" ? selectedModel : undefined,
          provider: modelProvider !== "auto" ? modelProvider : undefined,
        },
        {
          onDelta: (chunk) => (out += chunk),
          onMeta: (meta) => {
            if (meta.provider) usedProvider = meta.provider;
          },
        }
      );

      const finalProvider = result.provider || usedProvider;
      const resolved =
        targetProject.targetLang === "html"
          ? resolveBuildOutput(out, targetProject.appName)
          : { html: out.match(/```[a-zA-Z0-9+#-]*\s*([\s\S]*?)```/)?.[1]?.trim() || "", mode: "custom" as const };
      const extracted = resolved.html;
      const targetPath =
        targetProject.targetLang === "html" ? "index.html" : selectedTarget.defaultFile;

      setAiMessages((prev) => [
        ...prev,
        {
          id: makeSha(),
          role: "assistant",
          text: extracted
            ? resolved.mode === "template"
              ? `Customized ${targetPath} cleanly with tailored copy.`
              : `Built ${targetPath} (${selectedTarget.label}).`
            : out.trim() || "Could not generate code — try a clearer description.",
          targetPath: extracted ? targetPath : undefined,
          provider: finalProvider || undefined,
        },
      ]);

      if (extracted) {
        setProjects((prev) =>
          prev.map((p) => {
            if (p.id !== targetProject.id) return p;
            const exists = p.files.some((f) => f.path === targetPath);
            const nextFiles = exists
              ? p.files.map((f) => (f.path === targetPath ? { ...f, content: extracted } : f))
              : [...p.files, { path: targetPath, content: extracted, language: selectedTarget.id }];
            return { ...p, files: nextFiles, buildsCount: p.buildsCount + 1, updatedAt: new Date().toISOString() };
          })
        );
        setActiveFilePath(targetPath);
        setRightTab(targetProject.targetLang === "html" ? "preview" : "code");
        const fallbackNote = finalProvider && finalProvider.toLowerCase() === "groq" ? " (fallback: Groq)" : "";
        setStatusMsg(`✓ Built ${targetPath}${fallbackNote}`);
        void refreshCredits();
      } else {
        setStatusMsg("No code generated — try adding more detail.");
      }
    } catch {
      setStatusMsg("Build failed — please retry.");
    } finally {
      setCompiling(false);
    }
  };

  const handleStartFromHub = () => {
    setHubError("");
    if (projects.length >= MAX_BUILD_PROJECTS) {
      setHubError(`Maximum ${MAX_BUILD_PROJECTS} projects reached. Delete one in Settings to create another.`);
      return;
    }
    if (!hubPrompt.trim() && !hubName.trim()) {
      setHubError("Describe what you want to build or enter a project name.");
      return;
    }
    const derivedName =
      hubName.trim() ||
      (hubPrompt.trim() ? hubPrompt.trim().split(/\s+/).slice(0, 3).join("-") : `project-${projects.length + 1}`);
    const created = createProject(userHandle, {
      appName: derivedName,
      githubRepo: hubGithub.trim(),
      inputLang: hubInputLang,
      targetLang: hubTargetLang,
      prompt: hubPrompt.trim(),
    });
    setProjects((prev) => [created, ...prev].slice(0, MAX_BUILD_PROJECTS));
    setActiveProjectId(created.id);
    setActiveFilePath(created.files[0].path);
    setAiMessages([]);
    setShowHub(false);
    setRightTab("preview");

    if (hubPrompt.trim()) {
      const promptToRun = hubPrompt.trim();
      setHubPrompt("");
      void runAiBuild(created, promptToRun);
    }
  };

  const handlePublishLive = async () => {
    if (!project) return;
    if (!user) {
      setStatusMsg("Sign in to publish your app live.");
      return;
    }
    const htmlFile = project.files.find((f) => f.path.endsWith(".html"));
    if (!htmlFile) {
      setStatusMsg("Run your first AI build before publishing.");
      return;
    }

    setPublishing(true);
    const start = Date.now();
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/build/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          appName: project.appName,
          slug: appSlug,
          ownerHandle: userHandle,
          code: htmlFile.content,
          githubRepo: project.githubRepo,
          customDomain: project.customDomain,
          searchable: project.searchable !== false,
          isPublic: project.isPublic !== false,
          seoDescription: project.seoDescription || "",
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Publish failed.");
      const url = String(json.url || `/apps/${appSlug}`);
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
            environment: (p.activeBranch === "main" ? "Production" : "Preview") as "Production" | "Preview",
            durationMs: Math.max(420, Date.now() - start),
            createdAt: new Date().toISOString(),
          },
          ...p.deployments,
        ].slice(0, 25),
      }));
      setPublishedUrl(url);
      setStatusMsg(`Live at ${window.location.origin}${url}`);
    } catch (err: any) {
      setStatusMsg(err?.message || "Could not publish app.");
    } finally {
      setPublishing(false);
    }
  };

  const handleCommit = () => {
    if (!project) return;
    const msg = commitMsg.trim() || `Update ${activeFile?.path || "files"}`;
    const c: BuildCommit = {
      id: makeSha(),
      sha: makeSha(),
      branch: project.activeBranch,
      message: msg,
      author: userHandle,
      createdAt: new Date().toISOString(),
      snapshot: project.files.map((f) => ({ ...f })),
    };
    updateProject((p) => ({ ...p, commits: [c, ...p.commits].slice(0, 30) }));
    setCommitMsg("");
    setStatusMsg(`Committed "${msg}" (${c.sha}) on ${project.activeBranch}`);
  };

  const diffLines = useMemo(() => {
    if (!project || !activeFile) return [];
    const last = project.commits[0]?.snapshot.find((f) => f.path === activeFile.path);
    return computeSimpleDiff(last?.content || "", activeFile.content);
  }, [project, activeFile]);

  const htmlPreview = project?.files.find((f) => f.path.endsWith(".html"))?.content || "";
  const canPreview = Boolean(project && project.buildsCount > 0 && htmlPreview.trim());

  const css = `
    .lv-root { height: 100%; min-height: 0; background: #000; color: #ededed; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; flex-direction: column; overflow: hidden; }
    .lv-hub { height: 100%; min-height: 0; overflow-y: auto; background: radial-gradient(ellipse 80% 55% at 50% 82%, rgba(236,72,153,0.34), rgba(59,130,246,0.22) 45%, rgba(0,0,0,0) 78%), #09090b; color: #f5f5f5; display: flex; flex-direction: column; }
    .lv-nav { height: 54px; padding: 0 20px; border-bottom: 1px solid rgba(255,255,255,0.08); display: flex; align-items: center; justify-content: space-between; gap: 10px; background: rgba(9,9,11,0.8); backdrop-filter: blur(12px); position: sticky; top: 0; z-index: 30; }
    .lv-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 6px 13px; border-radius: 999px; font-size: 12.5px; font-weight: 600; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
    .lv-btn-white { background: #ffffff; color: #09090b; }
    .lv-btn-ghost { background: rgba(255,255,255,0.06); color: #ededed; border-color: rgba(255,255,255,0.12); }
    .lv-input { padding: 6px 10px; border-radius: 8px; border: 1px solid #27272a; background: #111113; color: #ededed; font-size: 12.5px; outline: none; }
    .lv-badge { padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #18181b; border: 1px solid #27272a; color: #d4d4d8; }
    .lv-split { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(320px, 390px) minmax(0, 1fr); overflow: hidden; }
    .lv-chat-pane { border-right: 1px solid #1f1f22; background: #141413; display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
    .lv-right-pane { background: #000; display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; }
    .lv-tabbar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 14px; border-bottom: 1px solid #1f1f22; background: #09090b; flex-wrap: wrap; }
    .vc-card { background: #0a0a0a; border: 1px solid #222; border-radius: 10px; overflow: hidden; }
    .vc-card-head { padding: 14px 18px; border-bottom: 1px solid #1f1f1f; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
    .vc-pad { padding: 18px; }
    .vc-overview-grid { display: grid; grid-template-columns: 300px 1fr; gap: 20px; padding: 18px; }
    .vc-preview-thumb { width: 100%; height: 180px; border-radius: 8px; border: 1px solid #222; overflow: hidden; background: #111; }
    .vc-page-title { margin: 0; font-size: 22px; font-weight: 600; }
    .vc-meta-label { font-size: 12px; color: #71717a; margin-bottom: 3px; }
    .vc-stat { font-size: 22px; font-weight: 600; color: #ededed; }
    .vc-sub { font-size: 12px; color: #71717a; margin-top: 3px; }
    .vc-list { background: #0a0a0a; border: 1px solid #222; border-radius: 10px; overflow: hidden; }
    .vc-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 12px 16px; border-bottom: 1px solid #1a1a1a; }
    .vc-row:last-child { border-bottom: none; }
    .vc-empty { padding: 30px 18px; text-align: center; color: #71717a; font-size: 13px; }
    .vc-btn { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 7px; font-size: 12px; font-weight: 600; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
    .vc-btn-white { background: #ededed; color: #000; }
    .vc-btn-ghost { background: #0a0a0a; color: #ededed; border-color: #2a2a2a; }
    .vc-btn-danger { background: transparent; color: #f87171; border-color: #450a0a; }
    .vc-input { padding: 7px 10px; border-radius: 7px; border: 1px solid #2a2a2a; background: #050505; color: #ededed; font-size: 12.5px; outline: none; }
    .vc-badge { padding: 2px 8px; border-radius: 999px; font-size: 11px; background: #171717; border: 1px solid #2a2a2a; color: #d4d4d8; }
    .vc-badge-blue { padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #1d4ed8; color: #fff; }
    @media (max-width: 960px) {
      .lv-split { grid-template-columns: 1fr; }
      .lv-chat-pane { min-height: 360px; border-right: none; border-bottom: 1px solid #1f1f22; }
      .vc-overview-grid { grid-template-columns: 1fr; }
    }
  `;

  if (!hydrated) {
    return (
      <div className="lv-root" style={{ alignItems: "center", justifyContent: "center" }}>
        <style>{css}</style>
        <div style={{ color: "#71717a", fontSize: 13 }}>Loading Build Studio…</div>
      </div>
    );
  }

  /* ── PROMPT-FIRST HUB (Zero visible templates — AI decides silently) ─────── */
  if (showHub || !project) {
    return (
      <div className="lv-hub">
        <style>{css}</style>
        <header className="lv-nav">
          <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: 15 }}>
            <img src="/learningallied-white.svg" alt="" width={22} height={22} />
            <span>Learning Allied Build</span>
          </Link>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="lv-badge">{projects.length} / {MAX_BUILD_PROJECTS} projects</span>
            {projects.length > 0 ? (
              <button type="button" className="lv-btn lv-btn-ghost" onClick={() => setShowHub(false)}>
                Open Workspace
              </button>
            ) : null}
            <Link href="/home" className="lv-btn lv-btn-ghost">Home</Link>
          </div>
        </header>

        <div style={{ flex: 1, maxWidth: 820, width: "100%", margin: "0 auto", padding: "96px 20px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div style={{ textAlign: "center", marginBottom: 30 }}>
            <h1 style={{ fontSize: "clamp(38px, 6vw, 64px)", letterSpacing: "-0.04em", lineHeight: 1.02, margin: "0 0 12px", fontWeight: 800 }}>
              Build something real.
            </h1>
            <p style={{ fontSize: 17, color: "#a1a1aa", margin: 0 }}>
              Describe your app in English or any language. Build AI designs, codes, and prepares it for live hosting.
            </p>
          </div>

          <div
            style={{
              borderRadius: 24,
              border: "1px solid rgba(255,255,255,0.14)",
              background: "rgba(20,20,22,0.92)",
              boxShadow: "0 28px 80px rgba(0,0,0,0.55)",
              padding: "16px 18px",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <textarea
              rows={3}
              value={hubPrompt}
              onChange={(e) => setHubPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleStartFromHub();
                }
              }}
              placeholder="Ask Learning Allied Build to create a portfolio, SaaS dashboard, 3D landing page, API..."
              style={{ width: "100%", border: "none", background: "transparent", color: "#fff", fontSize: 15.5, lineHeight: 1.5, outline: "none", resize: "none", fontFamily: "inherit" }}
            />

            {showRepoDetails ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 8, paddingTop: 6, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                <input className="lv-input" placeholder="Project name (e.g. my-portfolio)" value={hubName} onChange={(e) => setHubName(e.target.value)} />
                <input className="lv-input" placeholder="Existing GitHub URL (optional)" value={hubGithub} onChange={(e) => setHubGithub(e.target.value)} />
              </div>
            ) : null}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="lv-btn lv-btn-ghost" onClick={() => setShowRepoDetails((v) => !v)}>
                  {showRepoDetails ? "− Details" : "+ Name / GitHub"}
                </button>
                <select className="lv-input" value={hubInputLang} onChange={(e) => setHubInputLang(e.target.value)}>
                  {NATURAL_LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
                <select className="lv-input" value={hubTargetLang} onChange={(e) => setHubTargetLang(e.target.value)}>
                  {CODE_LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                </select>
              </div>
              <button type="button" className="lv-btn lv-btn-white" onClick={handleStartFromHub}>
                Build ↑
              </button>
            </div>
            {hubError ? <div style={{ color: "#f87171", fontSize: 12.5 }}>{hubError}</div> : null}
          </div>

          {projects.length > 0 ? (
            <section style={{ marginTop: 36 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  Your Projects ({projects.length}/{MAX_BUILD_PROJECTS})
                </h2>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 12 }}>
                {projects.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      padding: 14,
                      borderRadius: 14,
                      border: "1px solid rgba(255,255,255,0.12)",
                      background: "rgba(20,20,22,0.88)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14.5 }}>{p.appName}</div>
                      <div style={{ fontSize: 11.5, color: "#a1a1aa", marginTop: 3 }}>
                        {p.views} view{p.views === 1 ? "" : "s"} · {p.deployments.length} deploy{p.deployments.length === 1 ? "" : "s"} · {p.searchable !== false ? "Searchable" : "No-Index"}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="lv-btn lv-btn-white"
                        style={{ flex: 1, padding: "5px 10px" }}
                        onClick={() => {
                          setActiveProjectId(p.id);
                          setActiveFilePath(p.files[0]?.path || "README.md");
                          setShowHub(false);
                          setRightTab(p.buildsCount > 0 ? "preview" : "overview");
                        }}
                      >
                        Open →
                      </button>
                      {p.deployments[0]?.url ? (
                        <Link
                          href={p.deployments[0].url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lv-btn lv-btn-ghost"
                          style={{ padding: "5px 10px" }}
                        >
                          ↗
                        </Link>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    );
  }

  /* ── SPLIT-PANE BUILDER WORKSPACE ────────────────────────────────────────── */
  return (
    <div className="lv-root">
      <style>{css}</style>

      <header className="lv-nav">
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: 7, color: "#fff", textDecoration: "none", fontWeight: 700, fontSize: 14 }}>
            <img src="/learningallied-white.svg" alt="" width={20} height={20} />
          </Link>
          <select
            className="lv-input"
            aria-label="Switch project"
            value={project.id}
            onChange={(e) => {
              const found = projects.find((p) => p.id === e.target.value);
              if (found) {
                setActiveProjectId(found.id);
                setActiveFilePath(found.files[0]?.path || "README.md");
              }
            }}
          >
            {projects.map((p) => <option key={p.id} value={p.id}>{p.appName}</option>)}
          </select>
          <span className="lv-badge">{projects.length}/{MAX_BUILD_PROJECTS}</span>
          <Link href="/usage" className="lv-badge" style={{ textDecoration: "none" }}>
            {creditsUsd !== null ? `$${creditsUsd.toFixed(2)} credits` : "Usage & Credits"}
          </Link>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="lv-btn lv-btn-ghost" onClick={() => setShowHub(true)}>
            + New Project
          </button>
          <Link href="/home" className="lv-btn lv-btn-ghost">Home</Link>
          {publishedUrl ? (
            <Link href={publishedUrl} target="_blank" rel="noopener noreferrer" className="lv-btn lv-btn-ghost">
              Visit Live ↗
            </Link>
          ) : null}
          <button type="button" className="lv-btn lv-btn-white" disabled={publishing || !canPreview} onClick={() => void handlePublishLive()}>
            {publishing ? "Publishing…" : "Publish"}
          </button>
        </div>
      </header>

      <div className="lv-split">
        {/* LEFT PANE: Claude AI-inspired Builder Chat */}
        <section className="lv-chat-pane">
          <div style={{ flex: 1, padding: 16, display: "flex", flexDirection: "column", gap: 14, overflow: "auto" }}>
            {aiMessages.length === 0 ? (
              <div style={{ margin: "auto 0", textAlign: "center", padding: "24px 12px" }}>
                <div style={{ fontSize: 26, color: "#d97757", marginBottom: 8 }}>✦</div>
                <h2 style={{ margin: "0 0 6px", fontSize: 20, fontWeight: 500, fontFamily: "Georgia, serif" }}>
                  What should we build in {project.appName}?
                </h2>
                <p style={{ margin: 0, fontSize: 13, color: "#a6a29a" }}>
                  Write in any language — your live preview unlocks after the first AI response.
                </p>
              </div>
            ) : (
              aiMessages.map((msg) => (
                <div
                  key={msg.id}
                  style={{
                    alignSelf: msg.role === "user" ? "flex-end" : "stretch",
                    maxWidth: msg.role === "user" ? "88%" : "100%",
                    background: msg.role === "user" ? "#262624" : "transparent",
                    borderRadius: 14,
                    padding: msg.role === "user" ? "10px 13px" : "2px 0",
                    fontSize: 13.5,
                    lineHeight: 1.55,
                    color: "#f5f4f0",
                  }}
                >
                  <div>{msg.text}</div>
                  {msg.provider ? (
                    <div style={{ fontSize: 11, color: "#71717a", marginTop: 4 }}>
                      Model provider: {msg.provider}
                    </div>
                  ) : null}
                  {msg.targetPath ? (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFilePath(msg.targetPath!);
                        setRightTab("code");
                      }}
                      style={{ marginTop: 8, padding: "4px 10px", borderRadius: 999, border: "1px solid #3f3d38", background: "#1f1f1d", color: "#f5f4f0", fontSize: 11.5, fontWeight: 600, cursor: "pointer" }}
                    >
                      View {msg.targetPath} →
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>

          <div style={{ padding: 12, borderTop: "1px solid #262522" }}>
            {statusMsg ? (
              <div style={{ fontSize: 11.5, color: "#93c5fd", marginBottom: 6 }}>{statusMsg}</div>
            ) : null}
            <div style={{ borderRadius: 18, border: "1px solid #34332f", background: "#1e1e1c", padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
              <textarea
                rows={2}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    const q = chatInput;
                    setChatInput("");
                    void runAiBuild(project, q);
                  }
                }}
                placeholder="Ask Build AI to design, build, or edit..."
                style={{ width: "100%", border: "none", background: "transparent", color: "#f5f4f0", fontSize: 13.5, outline: "none", resize: "none", fontFamily: "inherit" }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 11.5, color: "#8a867e" }}>
                    {CODE_LANGUAGES.find((l) => l.id === project.targetLang)?.label || project.targetLang}
                  </span>
                  <select
                    aria-label="Select AI Model"
                    title="Switch AI model"
                    value={selectedModel}
                    onChange={(e) => {
                      const next = e.target.value;
                      setSelectedModel(next);
                      try {
                        window.localStorage.setItem("la_chat_model", next);
                      } catch {}
                    }}
                    style={{
                      fontSize: 11.5,
                      color: "#e7e5e0",
                      background: "#262624",
                      border: "1px solid #3f3d38",
                      borderRadius: 999,
                      padding: "3px 8px",
                      cursor: "pointer",
                      outline: "none",
                    }}
                  >
                    <option value="auto">Auto (Smart)</option>
                    <option value="gemini-4-helium">Gemini Helium</option>
                    <option value="gemini-4-hydrogen">Gemini Hydrogen</option>
                    <option value="nemotron-3.5-super-vl-120b-a12b">Nemotron 3.5 Super</option>
                    <option value="openai/gpt-oss-120b">OpenAI OSS 120B</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={compiling || !chatInput.trim()}
                  onClick={() => {
                    const q = chatInput;
                    setChatInput("");
                    void runAiBuild(project, q);
                  }}
                  style={{ width: 32, height: 32, borderRadius: 10, border: "none", background: chatInput.trim() ? "#d97757" : "#3a3935", color: "#fff", fontWeight: 700, cursor: compiling ? "wait" : "pointer" }}
                >
                  {compiling ? "…" : "↑"}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT PANE */}
        <section className="lv-right-pane">
          <div className="lv-tabbar">
            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
              {(
                [
                  ["preview", "Preview"],
                  ["files", "Files"],
                  ["code", "Code"],
                  ["diff", "Diff"],
                  ["overview", "Overview"],
                  ["deployments", "Deployments"],
                  ["issues", "Issues"],
                  ["env", "Env Vars"],
                  ["analytics", "Analytics"],
                  ["settings", "Settings"],
                ] as [RightPaneTab, string][]
              ).map(([id, label]) => (
                <button key={id} type="button" className={`lv-btn ${rightTab === id ? "lv-btn-white" : "lv-btn-ghost"}`} style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setRightTab(id)}>
                  {label}
                </button>
              ))}
            </div>

            {rightTab === "preview" && canPreview ? (
              <div style={{ display: "flex", gap: 4 }}>
                {(["desktop", "mobile"] as const).map((v) => (
                  <button key={v} type="button" className={`lv-btn ${viewport === v ? "lv-btn-white" : "lv-btn-ghost"}`} style={{ padding: "3px 9px", fontSize: 11 }} onClick={() => setViewport(v)}>
                    {v === "desktop" ? "Desktop" : "Mobile"}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {rightTab === "preview" ? (
            canPreview ? (
              <div style={{ flex: 1, background: "#09090b", display: "flex", justifyContent: "center", padding: viewport === "mobile" ? 16 : 0 }}>
                <iframe
                  title="Live Preview"
                  sandbox="allow-scripts allow-forms"
                  srcDoc={htmlPreview}
                  style={{ width: viewport === "mobile" ? 390 : "100%", height: "100%", minHeight: "calc(100vh - 106px)", border: viewport === "mobile" ? "1px solid #27272a" : "none", borderRadius: viewport === "mobile" ? 20 : 0, background: "#fff" }}
                />
              </div>
            ) : (
              <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 36, textAlign: "center", gap: 10 }}>
                <div style={{ fontSize: 28, color: "#d97757" }}>{compiling ? "…" : "✦"}</div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
                  {compiling ? "Building your first version…" : "Live preview unlocks after the first AI response"}
                </h3>
                <p style={{ margin: 0, fontSize: 13.5, color: "#71717a", maxWidth: 420 }}>
                  {compiling
                    ? "Build AI is understanding your request and crafting a custom layout."
                    : "Send your first prompt on the left. Once Build AI generates your app, it will appear live right here."}
                </p>
              </div>
            )
          ) : (
            <div style={{ flex: 1, overflow: "auto", padding: 20 }}>
              {rightTab === "overview" ? (
                <OverviewPanel project={project} liveUrl={liveDomainPreview} publishedUrl={publishedUrl} creditsUsd={creditsUsd} projectCount={projects.length} maxProjects={MAX_BUILD_PROJECTS} publishing={publishing} onPublish={() => void handlePublishLive()} onSwitchTab={(t) => setRightTab(t as RightPaneTab)} />
              ) : null}
              {rightTab === "deployments" ? (
                <DeploymentsPanel deployments={project.deployments} publishing={publishing} onRedeploy={() => void handlePublishLive()} />
              ) : null}
              {rightTab === "env" ? (
                <EnvVarsPanel
                  envVars={project.envVars}
                  onAddEnv={(key, value, scope) => updateProject((p) => ({ ...p, envVars: [...p.envVars, { id: makeSha(), key, value, scope } as BuildEnvVar] }))}
                  onDeleteEnv={(id) => updateProject((p) => ({ ...p, envVars: p.envVars.filter((e) => e.id !== id) }))}
                />
              ) : null}
              {rightTab === "issues" ? (
                <IssuesPanel
                  issues={project.issues}
                  onAddIssue={(title, description, label) => updateProject((p) => ({ ...p, issues: [{ id: makeSha(), number: p.issues.length + 1, title, description, label, status: "open", createdAt: new Date().toISOString() } as BuildIssue, ...p.issues] }))}
                  onToggleIssue={(id) => updateProject((p) => ({ ...p, issues: p.issues.map((i) => (i.id === id ? { ...i, status: i.status === "open" ? "closed" : "open" } : i)) }))}
                  onDeleteIssue={(id) => updateProject((p) => ({ ...p, issues: p.issues.filter((i) => i.id !== id) }))}
                />
              ) : null}
              {rightTab === "analytics" ? <AnalyticsPanel project={project} /> : null}
              {rightTab === "settings" ? (
                <DomainsSettingsPanel
                  project={project}
                  onUpdateMeta={(patch) => updateProject((p) => ({ ...p, ...patch }))}
                  copiedDeploy={copiedDeploy}
                  onCopyGithubSteps={async () => {
                    const repo = project.githubRepo || `https://github.com/${userHandle}/${slugify(project.appName)}.git`;
                    try {
                      await navigator.clipboard.writeText(`git init\ngit add .\ngit commit -m "${project.commits[0]?.message || "Initial commit"}"\ngit branch -M ${project.activeBranch}\ngit remote add origin ${repo}\ngit push -u origin ${project.activeBranch}`);
                      setCopiedDeploy(true);
                      setTimeout(() => setCopiedDeploy(false), 1800);
                    } catch {}
                  }}
                  onDeleteProject={() => {
                    const remaining = projects.filter((p) => p.id !== project.id);
                    setProjects(remaining);
                    if (remaining.length > 0) setActiveProjectId(remaining[0].id);
                    else setShowHub(true);
                  }}
                />
              ) : null}

              {rightTab === "files" ? (
                <div style={{ border: "1px solid #30363d", borderRadius: 8, overflow: "hidden", background: "#0d1117" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "10px 14px", background: "#161b22", borderBottom: "1px solid #30363d", fontSize: 12.5 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <select className="vc-input" value={project.activeBranch} onChange={(e) => updateProject((p) => ({ ...p, activeBranch: e.target.value }))}>
                        {project.branches.map((b) => <option key={b} value={b}>⎇ {b}</option>)}
                      </select>
                      <input className="vc-input" style={{ width: 110 }} placeholder="+ branch" value={newBranchName} onChange={(e) => setNewBranchName(e.target.value)} />
                      {newBranchName.trim() ? (
                        <button type="button" className="vc-btn vc-btn-ghost" onClick={() => { const c = slugify(newBranchName); if (!c) return; updateProject((p) => ({ ...p, branches: p.branches.includes(c) ? p.branches : [...p.branches, c], activeBranch: c })); setNewBranchName(""); }}>Add</button>
                      ) : null}
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <input className="vc-input" style={{ width: 140 }} placeholder="New file (App.tsx)" value={newFileName} onChange={(e) => setNewFileName(e.target.value)} />
                      <button
                        type="button"
                        className="vc-btn"
                        style={{ background: "#238636", color: "#fff" }}
                        onClick={() => {
                          const clean = newFileName.trim().replace(/^\/+/, "");
                          if (!clean) return;
                          updateProject((p) => ({
                            ...p,
                            files: p.files.some((f) => f.path === clean) ? p.files : [...p.files, { path: clean, content: `// ${clean}\n`, language: detectFileLang(clean) }],
                          }));
                          setActiveFilePath(clean);
                          setRightTab("code");
                          setNewFileName("");
                        }}
                      >
                        + Add file
                      </button>
                    </div>
                  </div>
                  {project.files.map((f) => (
                    <div key={f.path} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderBottom: "1px solid #21262d", fontSize: 13 }}>
                      <button type="button" onClick={() => { setActiveFilePath(f.path); setRightTab("code"); }} style={{ background: "none", border: "none", color: "#e6edf3", cursor: "pointer", fontWeight: 500 }}>
                        📄 {f.path}
                      </button>
                      <span style={{ color: "#8b949e", fontSize: 12 }}>{f.content.split("\n").length} lines</span>
                    </div>
                  ))}
                </div>
              ) : null}

              {rightTab === "code" || rightTab === "diff" ? (
                <div style={{ border: "1px solid #30363d", borderRadius: 8, overflow: "hidden", background: "#0d1117", display: "flex", flexDirection: "column", minHeight: 520 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 14px", background: "#161b22", borderBottom: "1px solid #30363d" }}>
                    <strong style={{ fontSize: 13, color: "#e6edf3" }}>{activeFile?.path}</strong>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" className="vc-btn vc-btn-ghost" onClick={() => setReadOnly((v) => !v)}>{readOnly ? "Read-Only" : "Editing"}</button>
                      <button type="button" className="vc-btn vc-btn-ghost" onClick={async () => { if (!activeFile) return; try { await navigator.clipboard.writeText(activeFile.content); setCopiedCode(true); setTimeout(() => setCopiedCode(false), 1500); } catch {} }}>{copiedCode ? "Copied" : "Copy"}</button>
                    </div>
                  </div>
                  {rightTab === "diff" ? (
                    <div style={{ flex: 1, overflow: "auto", padding: 14, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12 }}>
                      {diffLines.map((line, i) => (
                        <div key={i} style={{ padding: "1px 8px", background: line.type === "add" ? "rgba(46,160,67,0.18)" : line.type === "del" ? "rgba(248,81,73,0.18)" : "transparent", color: line.type === "add" ? "#7ee787" : line.type === "del" ? "#ffa198" : "#8b949e", whiteSpace: "pre-wrap" }}>
                          {line.type === "add" ? "+ " : line.type === "del" ? "- " : "  "}{line.text}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <textarea
                      value={activeFile?.content || ""}
                      readOnly={readOnly}
                      onChange={(e) => !readOnly && activeFile && updateProject((p) => ({ ...p, files: p.files.map((f) => (f.path === activeFile.path ? { ...f, content: e.target.value } : f)) }))}
                      spellCheck={false}
                      style={{ flex: 1, minHeight: 430, padding: 14, background: readOnly ? "#161b22" : "#0d1117", color: "#e6edf3", border: "none", fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12.5, lineHeight: 1.55, outline: "none", resize: "vertical" }}
                    />
                  )}
                  <div style={{ display: "flex", gap: 8, padding: 10, borderTop: "1px solid #30363d", background: "#161b22" }}>
                    <input className="vc-input" style={{ flex: 1, background: "#0d1117", borderColor: "#30363d" }} placeholder={`Commit message on ${project.activeBranch}...`} value={commitMsg} onChange={(e) => setCommitMsg(e.target.value)} />
                    <button type="button" className="vc-btn" style={{ background: "#238636", color: "#fff" }} onClick={handleCommit}>Commit changes</button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
