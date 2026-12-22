"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthContext";
import { streamWorkspaceChat } from "@/lib/workspace/client";
import {
  AI_FREE_DAILY_LIMIT,
  AI_PRO_DAILY_LIMIT,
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
  type BuildTab,
} from "./build-types";
import {
  AnalyticsPanel,
  DeploymentsPanel,
  DomainsSettingsPanel,
  EnvVarsPanel,
  IssuesPanel,
  OverviewPanel,
} from "./BuildStudioPanels";
import { DESIGN_TEMPLATES, THREE_D_WEB_BLUEPRINT } from "./build-templates";

const STORAGE_KEY = "la_build_projects_v3";
const AI_QUOTA_KEY = "la_build_ai_quota_v1";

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

function buildStarterHtml(appName: string, prompt: string): string {
  const title = (appName || "My App").replace(/[<>]/g, "");
  const desc = (prompt || "Built in plain English with Learning Allied Build Studio.").replace(/[<>]/g, "");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #000; color: #ededed; min-height: 100vh; display: grid; place-items: center; padding: 32px; }
    .box { max-width: 640px; border: 1px solid #262626; background: #0a0a0a; border-radius: 16px; padding: 36px; text-align: center; }
    h1 { margin: 0 0 12px; font-size: 32px; letter-spacing: -0.03em; }
    p { margin: 0; color: #a1a1aa; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="box">
    <h1>${title}</h1>
    <p>${desc}</p>
  </div>
</body>
</html>`;
}

function createProject(
  handle: string,
  opts: { appName: string; githubRepo: string; inputLang: string; targetLang: string; prompt?: string }
): BuildProject {
  const safeName = slugify(opts.appName) || "my-app";
  const selectedLang = CODE_LANGUAGES.find((l) => l.id === opts.targetLang) || CODE_LANGUAGES[0];
  const mainFile: BuildFile =
    opts.targetLang === "html"
      ? {
          path: "index.html",
          content: buildStarterHtml(opts.appName, opts.prompt || ""),
          language: "html",
        }
      : {
          path: selectedLang.defaultFile,
          content: `// ${opts.appName} — ${selectedLang.label}\n`,
          language: selectedLang.id,
        };
  const files: BuildFile[] = [
    mainFile,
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
    message: "Initial project setup",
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
    targetLang: opts.targetLang,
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

export function BuildStudioView() {
  const { user, userData, isPro } = useAuth();
  const aiLimit = isPro ? AI_PRO_DAILY_LIMIT : AI_FREE_DAILY_LIMIT;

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
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [tab, setTab] = useState<BuildTab>("overview");

  // Onboarding wizard state
  const [obName, setObName] = useState("");
  const [obHasGithub, setObHasGithub] = useState<"no" | "yes">("no");
  const [obGithubUrl, setObGithubUrl] = useState("");
  const [obInputLang, setObInputLang] = useState("Auto-Detect (Any Language)");
  const [obTargetLang, setObTargetLang] = useState("html");
  const [obTemplateId, setObTemplateId] = useState("obsidian_fintech");
  const [selectedTemplateId, setSelectedTemplateId] = useState("obsidian_fintech");
  const [obError, setObError] = useState("");

  // Code editor state
  const [activeFilePath, setActiveFilePath] = useState("index.html");
  const [editorMode, setEditorMode] = useState<"files" | "code" | "diff" | "ai">("files");
  const [aiMessages, setAiMessages] = useState<Array<{ id: string; role: "user" | "assistant"; text: string; code?: string; targetPath?: string }>>([]);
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
  const [aiUsed, setAiUsed] = useState(0);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as BuildProject[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProjects(parsed.slice(0, MAX_BUILD_PROJECTS));
          setActiveProjectId(parsed[0].id);
          setActiveFilePath(parsed[0].files[0]?.path || "index.html");
        } else {
          setShowOnboarding(true);
        }
      } else {
        setShowOnboarding(true);
      }
      const qRaw = window.localStorage.getItem(AI_QUOTA_KEY);
      if (qRaw) {
        const q = JSON.parse(qRaw);
        if (q?.date === todayKey()) setAiUsed(Number(q.count || 0));
      }
    } catch {
      setShowOnboarding(true);
    } finally {
      setHydrated(true);
    }
  }, []);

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

  const handleCompleteOnboarding = (e: React.FormEvent) => {
    e.preventDefault();
    setObError("");
    if (projects.length >= MAX_BUILD_PROJECTS) {
      setObError(`You have reached the maximum of ${MAX_BUILD_PROJECTS} projects. Delete one to create a new project.`);
      return;
    }
    if (!obName.trim()) {
      setObError("Please enter a project name.");
      return;
    }
    if (obHasGithub === "yes" && !obGithubUrl.trim()) {
      setObError("Paste your GitHub repository URL, or choose 'Start fresh'.");
      return;
    }
    const created = createProject(userHandle, {
      appName: obName.trim(),
      githubRepo: obHasGithub === "yes" ? obGithubUrl.trim() : "",
      inputLang: obInputLang,
      targetLang: obTargetLang,
    });
    if (obTargetLang === "html") {
      const tpl = DESIGN_TEMPLATES.find((t) => t.id === obTemplateId) || DESIGN_TEMPLATES[0];
      created.files = created.files.map((f) =>
        f.path === "index.html" ? { ...f, content: tpl.starterHtml(obName.trim()) } : f
      );
      created.commits[0].snapshot = created.files.map((f) => ({ ...f }));
    }
    setSelectedTemplateId(obTemplateId);
    setProjects((prev) => [created, ...prev].slice(0, MAX_BUILD_PROJECTS));
    setActiveProjectId(created.id);
    setActiveFilePath(created.files[0].path);
    setShowOnboarding(false);
    setTab("overview");
    setObName("");
    setObGithubUrl("");
    setObHasGithub("no");
    setStatusMsg(`Created "${created.appName}" (${projects.length + 1}/${MAX_BUILD_PROJECTS} projects).`);
  };

  const handleCompile = async () => {
    if (!project || !project.prompt.trim() || compiling) return;
    if (aiUsed >= aiLimit) {
      setStatusMsg(`Daily AI limit reached (${aiUsed}/${aiLimit}). Upgrade to continue.`);
      return;
    }
    const promptText = project.prompt.trim();
    setAiMessages((prev) => [...prev, { id: makeSha(), role: "user", text: promptText }]);
    updateProject((p) => ({ ...p, prompt: "" }));
    setCompiling(true);
    setStatusMsg("Thinking…");
    const selectedTarget =
      CODE_LANGUAGES.find((l) => l.id === project.targetLang) || CODE_LANGUAGES[0];

    try {
      if (user) {
        setAiUsed((prev) => {
          const next = prev + 1;
          try {
            window.localStorage.setItem(AI_QUOTA_KEY, JSON.stringify({ date: todayKey(), count: next }));
          } catch {}
          return next;
        });
        let out = "";
        const activeTemplate =
          DESIGN_TEMPLATES.find((t) => t.id === selectedTemplateId) || DESIGN_TEMPLATES[0];
        const wants3D =
          Boolean(activeTemplate.is3D) || /\b(3d|three\.?js|webgl|spline|shader|orbit|immersive)\b/i.test(promptText);
        const compilerPrompt =
          project.targetLang === "html"
            ? `You are Learning Allied Build AI (Claude-like senior designer & 3D WebGL engineer). Input language: ${project.inputLang}.\nFOLLOW THIS DESIGN SYSTEM STRICTLY (DO NOT make generic AI slop):\n${activeTemplate.styleRules}\n${wants3D ? THREE_D_WEB_BLUEPRINT : ""}\nOutput a brief 1-sentence note followed by ONE complete, self-contained HTML file with inline <style> and <script> in a single \`\`\`html code block.\n\nProject: ${project.appName}\n\nRequest:\n${promptText}`
            : `You are Learning Allied Build AI (Claude-like coding partner). Input language: ${project.inputLang}. Output a brief 1-sentence note followed by clean, runnable ${selectedTarget.label} code in a single \`\`\`${selectedTarget.ext} code block.\n\nProject: ${project.appName}\n\nRequest:\n${promptText}`;

        await streamWorkspaceChat(
          { question: compilerPrompt, mode: "general", useWebSearch: false },
          { onDelta: (chunk) => (out += chunk) }
        );

        const extracted =
          project.targetLang === "html"
            ? extractHtmlFromResponse(out)
            : out.match(/```[a-zA-Z0-9+#-]*\s*([\s\S]*?)```/)?.[1]?.trim() || "";
        const targetPath = project.targetLang === "html" ? "index.html" : selectedTarget.defaultFile;

        setAiMessages((prev) => [
          ...prev,
          {
            id: makeSha(),
            role: "assistant",
            text: extracted
              ? `Updated ${targetPath} using ${selectedTarget.label}.`
              : out.trim() || "No response generated.",
            code: extracted || undefined,
            targetPath: extracted ? targetPath : undefined,
          },
        ]);
        if (extracted) {
          updateProject((p) => {
            const exists = p.files.some((f) => f.path === targetPath);
            const nextFiles = exists
              ? p.files.map((f) => (f.path === targetPath ? { ...f, content: extracted } : f))
              : [...p.files, { path: targetPath, content: extracted, language: selectedTarget.id }];
            return { ...p, files: nextFiles, buildsCount: p.buildsCount + 1 };
          });
          setActiveFilePath(targetPath);
          setStatusMsg(`✓ Applied AI output to ${targetPath}.`);
          setCompiling(false);
          return;
        }
      }
      setAiMessages((prev) => [
        ...prev,
        {
          id: makeSha(),
          role: "assistant",
          text: user
            ? "Could not extract a code block — try describing the layout or feature more specifically."
            : "Please sign in to chat and compile code with Build AI.",
        },
      ]);
      setStatusMsg(user ? "Ready." : "Please sign in to compile with AI.");
    } catch {
      setStatusMsg("Compile failed — please retry.");
    } finally {
      setCompiling(false);
    }
  };

  const handlePublishLive = async () => {
    if (!project) return;
    if (!user) {
      setStatusMsg("Sign in to publish your app live.");
      return;
    }
    const htmlFile = project.files.find((f) => f.path.endsWith(".html")) || activeFile;
    if (!htmlFile) return;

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
      setStatusMsg(`Deployed live at ${window.location.origin}${url}`);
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

  const sharedCss = `
    .vc-shell { min-height: 100vh; background: #000000; color: #ededed; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; }
    .vc-sidebar { width: 228px; flex-shrink: 0; border-right: 1px solid #1f1f1f; background: #000; padding: 14px 10px; display: flex; flex-direction: column; gap: 4px; position: sticky; top: 0; height: 100vh; overflow-y: auto; }
    .vc-nav-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 7px; font-size: 13px; color: #a1a1aa; background: none; border: none; width: 100%; text-align: left; cursor: pointer; text-decoration: none; font-weight: 500; }
    .vc-nav-item:hover { background: #111; color: #ededed; }
    .vc-nav-item.is-active { background: #171717; color: #ededed; font-weight: 600; }
    .vc-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .vc-topbar { height: 52px; border-bottom: 1px solid #1f1f1f; padding: 0 22px; display: flex; align-items: center; justify-content: space-between; gap: 12px; background: #000; position: sticky; top: 0; z-index: 20; }
    .vc-content { padding: 24px; max-width: 1220px; width: 100%; margin: 0 auto; display: flex; flex-direction: column; gap: 18px; }
    .vc-card { background: #0a0a0a; border: 1px solid #222222; border-radius: 10px; overflow: hidden; }
    .vc-card-head { padding: 14px 18px; border-bottom: 1px solid #1f1f1f; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
    .vc-pad { padding: 18px; }
    .vc-overview-grid { display: grid; grid-template-columns: 320px 1fr; gap: 22px; padding: 18px; align-items: start; }
    .vc-preview-thumb { width: 100%; height: 190px; border-radius: 8px; border: 1px solid #222; overflow: hidden; background: #111; }
    .vc-page-title { margin: 0; font-size: 24px; font-weight: 600; letter-spacing: -0.02em; }
    .vc-meta-label { font-size: 12px; color: #71717a; margin-bottom: 3px; }
    .vc-stat { font-size: 24px; font-weight: 600; letter-spacing: -0.02em; color: #ededed; }
    .vc-sub { font-size: 12px; color: #71717a; margin-top: 3px; }
    .vc-list { background: #0a0a0a; border: 1px solid #222222; border-radius: 10px; overflow: hidden; }
    .vc-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 13px 16px; border-bottom: 1px solid #1a1a1a; }
    .vc-row:last-child { border-bottom: none; }
    .vc-empty { padding: 34px 18px; text-align: center; color: #71717a; font-size: 13px; }
    .vc-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 6px 13px; border-radius: 7px; font-size: 12.5px; font-weight: 500; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
    .vc-btn-white { background: #ededed; color: #000; }
    .vc-btn-white:hover { background: #fff; }
    .vc-btn-ghost { background: #0a0a0a; color: #ededed; border-color: #2a2a2a; }
    .vc-btn-ghost:hover { background: #141414; }
    .vc-btn-danger { background: transparent; color: #f87171; border-color: #450a0a; }
    .vc-input { padding: 7px 11px; border-radius: 7px; border: 1px solid #2a2a2a; background: #050505; color: #ededed; font-size: 12.5px; outline: none; }
    .vc-input:focus { border-color: #52525b; }
    .vc-badge { padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 500; background: #171717; border: 1px solid #2a2a2a; color: #d4d4d8; }
    .vc-badge-blue { padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #1d4ed8; color: #fff; }
    @media (max-width: 860px) {
      .vc-shell { flex-direction: column; }
      .vc-sidebar { width: 100%; height: auto; position: static; flex-direction: row; overflow-x: auto; border-right: none; border-bottom: 1px solid #1f1f1f; }
      .vc-overview-grid { grid-template-columns: 1fr; }
    }
  `;

  if (!hydrated) {
    return (
      <div className="vc-shell" style={{ placeItems: "center", justifyContent: "center" }}>
        <style>{sharedCss}</style>
        <div style={{ color: "#71717a", fontSize: 13 }}>Loading Build Studio…</div>
      </div>
    );
  }

  // Personalized First-Entry Onboarding (Vercel-style dark card)
  if (showOnboarding || !project) {
    return (
      <div className="vc-shell" style={{ justifyContent: "center", alignItems: "center", padding: 24 }}>
        <style>{sharedCss}</style>
        <form
          onSubmit={handleCompleteOnboarding}
          className="vc-card vc-pad"
          style={{ width: "100%", maxWidth: 500, display: "flex", flexDirection: "column", gap: 16 }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: 8, textDecoration: "none", color: "#ededed", fontWeight: 700, fontSize: 14 }}>
              <img src="/learningallied-white.svg" alt="" width={20} height={20} />
              <span>Build Studio</span>
            </Link>
            <span className="vc-badge">{projects.length} / {MAX_BUILD_PROJECTS} projects</span>
          </div>

          <div>
            <h1 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 600, letterSpacing: "-0.02em" }}>
              Create your project
            </h1>
            <p style={{ margin: 0, fontSize: 13, color: "#71717a" }}>
              Personalize your workspace — connect an existing GitHub repo or start from scratch.
            </p>
          </div>

          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, color: "#a1a1aa" }}>
            Project name
            <input
              className="vc-input"
              placeholder="e.g. portfolio, saas-landing, api-demo"
              value={obName}
              onChange={(e) => setObName(e.target.value)}
            />
            {obName.trim() ? (
              <span style={{ fontSize: 11.5, color: "#71717a" }}>
                URL: learningallied.world/apps/{userHandle}-{slugify(obName) || "app"}
              </span>
            ) : null}
          </label>

          <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 12.5, color: "#a1a1aa" }}>
            <span>Does this project already exist on GitHub?</span>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className={`vc-btn ${obHasGithub === "no" ? "vc-btn-white" : "vc-btn-ghost"}`} style={{ flex: 1 }} onClick={() => setObHasGithub("no")}>
                No, start fresh
              </button>
              <button type="button" className={`vc-btn ${obHasGithub === "yes" ? "vc-btn-white" : "vc-btn-ghost"}`} style={{ flex: 1 }} onClick={() => setObHasGithub("yes")}>
                Yes, connect GitHub
              </button>
            </div>
            {obHasGithub === "yes" ? (
              <input
                className="vc-input"
                placeholder="https://github.com/username/repository"
                value={obGithubUrl}
                onChange={(e) => setObGithubUrl(e.target.value)}
              />
            ) : null}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, color: "#a1a1aa" }}>
              Write in
              <select className="vc-input" value={obInputLang} onChange={(e) => setObInputLang(e.target.value)}>
                {NATURAL_LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, color: "#a1a1aa" }}>
              Compile to
              <select className="vc-input" value={obTargetLang} onChange={(e) => setObTargetLang(e.target.value)}>
                {CODE_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>{l.label}</option>
                ))}
              </select>
            </label>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, color: "#a1a1aa" }}>
            <span>Pick a design direction ({DESIGN_TEMPLATES.length} curated &amp; 3D templates)</span>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, maxHeight: 220, overflowY: "auto", paddingRight: 2 }}>
              {DESIGN_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setObTemplateId(tpl.id)}
                  style={{
                    textAlign: "left",
                    padding: "9px 10px",
                    borderRadius: 8,
                    border: obTemplateId === tpl.id ? "1px solid #ededed" : "1px solid #262626",
                    background: obTemplateId === tpl.id ? "#171717" : "#050505",
                    color: "#ededed",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                    {tpl.swatches.map((hex) => (
                      <span key={hex} style={{ width: 10, height: 10, borderRadius: "50%", background: hex, border: "1px solid rgba(255,255,255,0.2)" }} />
                    ))}
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 12.5 }}>{tpl.name}</div>
                  <div style={{ fontSize: 10.5, color: "#71717a", marginTop: 2 }}>{tpl.vibe}</div>
                </button>
              ))}
            </div>
          </div>

          {obError ? (
            <div style={{ fontSize: 12.5, color: "#f87171", background: "#1a0606", border: "1px solid #450a0a", padding: "8px 10px", borderRadius: 7 }}>
              {obError}
            </div>
          ) : null}

          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            {projects.length > 0 ? (
              <button type="button" className="vc-btn vc-btn-ghost" onClick={() => setShowOnboarding(false)}>
                Cancel
              </button>
            ) : (
              <Link href="/home" className="vc-btn vc-btn-ghost">
                Back to Home
              </Link>
            )}
            <button type="submit" className="vc-btn vc-btn-white">
              Create Project →
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="vc-shell">
      <style>{sharedCss}</style>

      {/* Left Vercel-style Sidebar */}
      <aside className="vc-sidebar" aria-label="Build Studio navigation">
        <div style={{ padding: "4px 8px 12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
          <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: 7, textDecoration: "none", color: "#ededed", fontWeight: 600, fontSize: 13.5 }}>
            <img src="/learningallied-white.svg" alt="" width={18} height={18} />
            <span>{userHandle}</span>
          </Link>
          <span className="vc-badge" style={{ fontSize: 10 }}>{projects.length}/{MAX_BUILD_PROJECTS}</span>
        </div>

        {(
          [
            ["overview", "Overview"],
            ["code", "Code & Files"],
            ["deployments", "Deployments"],
            ["analytics", "Analytics"],
            ["issues", "Issues"],
            ["env", "Environment Variables"],
            ["settings", "Domains & Settings"],
          ] as [BuildTab, string][]
        ).map(([id, label]) => (
          <button key={id} type="button" className={`vc-nav-item ${tab === id ? "is-active" : ""}`} onClick={() => setTab(id)}>
            <span>{label}</span>
          </button>
        ))}

        <div style={{ marginTop: "auto", paddingTop: 14, borderTop: "1px solid #1f1f1f", display: "flex", flexDirection: "column", gap: 4 }}>
          <Link href="/home" className="vc-nav-item">← Home</Link>
          <Link href="/chat" className="vc-nav-item">AI Chat</Link>
          <Link href="/jarvis" className="vc-nav-item">Jarvis</Link>
        </div>
      </aside>

      {/* Right Main Area */}
      <div className="vc-main">
        <header className="vc-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <select
              aria-label="Switch project"
              className="vc-input"
              value={project.id}
              onChange={(e) => {
                const found = projects.find((p) => p.id === e.target.value);
                if (found) {
                  setActiveProjectId(found.id);
                  setActiveFilePath(found.files[0]?.path || "index.html");
                }
              }}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.appName}</option>
              ))}
            </select>
            <span style={{ fontSize: 12, color: "#71717a" }}>
              {tab === "overview" ? "Overview" : tab === "env" ? "Environment Variables" : tab[0].toUpperCase() + tab.slice(1)}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              className={`vc-btn ${tab === "code" && editorMode === "ai" ? "vc-btn-white" : "vc-btn-ghost"}`}
              onClick={() => {
                setTab("code");
                setEditorMode("ai");
              }}
            >
              ✦ AI
            </button>
            <span className="vc-badge">{aiUsed}/{aiLimit} AI</span>
            <button
              type="button"
              className="vc-btn vc-btn-ghost"
              onClick={() => {
                if (projects.length >= MAX_BUILD_PROJECTS) {
                  setStatusMsg(`Maximum of ${MAX_BUILD_PROJECTS} projects reached. Delete one in Settings to add another.`);
                  return;
                }
                setShowOnboarding(true);
              }}
            >
              + Create New
            </button>
          </div>
        </header>

        <main className="vc-content">
          {statusMsg ? (
            <div style={{ padding: "8px 12px", borderRadius: 8, background: "#0f172a", border: "1px solid #1e3a8a", color: "#93c5fd", fontSize: 12.5 }}>
              {statusMsg}
            </div>
          ) : null}

          {tab === "overview" ? (
            <OverviewPanel
              project={project}
              liveUrl={liveDomainPreview}
              publishedUrl={publishedUrl}
              aiUsed={aiUsed}
              aiLimit={aiLimit}
              projectCount={projects.length}
              maxProjects={MAX_BUILD_PROJECTS}
              publishing={publishing}
              onPublish={() => void handlePublishLive()}
              onSwitchTab={setTab}
            />
          ) : null}

          {tab === "deployments" ? (
            <DeploymentsPanel deployments={project.deployments} publishing={publishing} onRedeploy={() => void handlePublishLive()} />
          ) : null}

          {tab === "env" ? (
            <EnvVarsPanel
              envVars={project.envVars}
              onAddEnv={(key, value, scope) => {
                const next: BuildEnvVar = { id: makeSha(), key, value, scope };
                updateProject((p) => ({ ...p, envVars: [...p.envVars, next] }));
              }}
              onDeleteEnv={(id) =>
                updateProject((p) => ({ ...p, envVars: p.envVars.filter((e) => e.id !== id) }))
              }
            />
          ) : null}

          {tab === "issues" ? (
            <IssuesPanel
              issues={project.issues}
              onAddIssue={(title, description, label) => {
                const issue: BuildIssue = {
                  id: makeSha(),
                  number: project.issues.length + 1,
                  title,
                  description,
                  label,
                  status: "open",
                  createdAt: new Date().toISOString(),
                };
                updateProject((p) => ({ ...p, issues: [issue, ...p.issues] }));
              }}
              onToggleIssue={(id) =>
                updateProject((p) => ({
                  ...p,
                  issues: p.issues.map((i) =>
                    i.id === id ? { ...i, status: i.status === "open" ? "closed" : "open" } : i
                  ),
                }))
              }
              onDeleteIssue={(id) =>
                updateProject((p) => ({ ...p, issues: p.issues.filter((i) => i.id !== id) }))
              }
            />
          ) : null}

          {tab === "analytics" ? <AnalyticsPanel project={project} /> : null}

          {tab === "settings" ? (
            <DomainsSettingsPanel
              project={project}
              onUpdateMeta={(patch) => updateProject((p) => ({ ...p, ...patch }))}
              copiedDeploy={copiedDeploy}
              onCopyGithubSteps={async () => {
                const repo = project.githubRepo || `https://github.com/${userHandle}/${slugify(project.appName)}.git`;
                try {
                  await navigator.clipboard.writeText(
                    `git init\ngit add .\ngit commit -m "${project.commits[0]?.message || "Initial commit"}"\ngit branch -M ${project.activeBranch}\ngit remote add origin ${repo}\ngit push -u origin ${project.activeBranch}`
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
                  setActiveFilePath(remaining[0].files[0]?.path || "index.html");
                } else {
                  setActiveProjectId("");
                  setShowOnboarding(true);
                }
              }}
            />
          ) : null}

          {tab === "code" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* GitHub-style Repo Bar + Prominent AI Toggle */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <select className="vc-input" value={project.activeBranch} onChange={(e) => updateProject((p) => ({ ...p, activeBranch: e.target.value }))}>
                    {project.branches.map((b) => <option key={b} value={b}>⎇ {b}</option>)}
                  </select>
                  <input className="vc-input" style={{ width: 130 }} placeholder="+ branch" value={newBranchName} onChange={(e) => setNewBranchName(e.target.value)} />
                  {newBranchName.trim() ? (
                    <button
                      type="button"
                      className="vc-btn vc-btn-ghost"
                      onClick={() => {
                        const clean = slugify(newBranchName);
                        if (!clean || project.branches.includes(clean)) return;
                        updateProject((p) => ({ ...p, branches: [...p.branches, clean], activeBranch: clean }));
                        setNewBranchName("");
                      }}
                    >
                      Create
                    </button>
                  ) : null}
                  <span style={{ fontSize: 12.5, color: "#8b949e" }}>
                    <strong>{project.commits.length}</strong> commit{project.commits.length === 1 ? "" : "s"}
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <button type="button" className={`vc-btn ${editorMode === "files" ? "vc-btn-white" : "vc-btn-ghost"}`} onClick={() => setEditorMode("files")}>
                    Files
                  </button>
                  <button type="button" className={`vc-btn ${editorMode === "code" ? "vc-btn-white" : "vc-btn-ghost"}`} onClick={() => setEditorMode("code")}>
                    {activeFile?.path || "Code"}
                  </button>
                  <button type="button" className={`vc-btn ${editorMode === "diff" ? "vc-btn-white" : "vc-btn-ghost"}`} onClick={() => setEditorMode("diff")}>
                    Diff
                  </button>
                  <button
                    type="button"
                    className="vc-btn"
                    style={{
                      background: editorMode === "ai" ? "#d97757" : "#1c1c1a",
                      color: editorMode === "ai" ? "#ffffff" : "#f5f4f0",
                      borderColor: editorMode === "ai" ? "#d97757" : "#3a3935",
                      fontWeight: 600,
                    }}
                    onClick={() => setEditorMode("ai")}
                  >
                    ✦ AI
                  </button>
                </div>
              </div>

              {/* ── GITHUB-STYLE FILES TABLE ──────────────────────────────── */}
              {editorMode === "files" ? (
                <div style={{ border: "1px solid #30363d", borderRadius: 8, overflow: "hidden", background: "#0d1117" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "10px 16px", background: "#161b22", borderBottom: "1px solid #30363d", fontSize: 13 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <strong style={{ color: "#e6edf3" }}>{userHandle}</strong>
                      <span style={{ color: "#8b949e" }}>{project.commits[0]?.message || "Initial commit"}</span>
                      {project.commits[0] ? (
                        <code style={{ color: "#8b949e", fontSize: 12 }}>{project.commits[0].sha}</code>
                      ) : null}
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input className="vc-input" style={{ width: 140, background: "#0d1117", borderColor: "#30363d" }} placeholder="New file (App.tsx)" value={newFileName} onChange={(e) => setNewFileName(e.target.value)} />
                      <button
                        type="button"
                        className="vc-btn"
                        style={{ background: "#238636", color: "#fff", borderColor: "#2ea043" }}
                        onClick={() => {
                          const clean = newFileName.trim().replace(/^\/+/, "");
                          if (!clean) return;
                          updateProject((p) => ({
                            ...p,
                            files: p.files.some((f) => f.path === clean)
                              ? p.files
                              : [...p.files, { path: clean, content: `// ${clean}\n`, language: detectFileLang(clean) }],
                          }));
                          setActiveFilePath(clean);
                          setEditorMode("code");
                          setNewFileName("");
                        }}
                      >
                        + Add file
                      </button>
                    </div>
                  </div>

                  {project.files.map((f) => (
                    <div
                      key={f.path}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "minmax(160px, 1.2fr) minmax(0, 2fr) auto",
                        alignItems: "center",
                        gap: 12,
                        padding: "10px 16px",
                        borderBottom: "1px solid #21262d",
                        fontSize: 13.5,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFilePath(f.path);
                          setEditorMode("code");
                        }}
                        style={{ textAlign: "left", background: "none", border: "none", color: "#e6edf3", cursor: "pointer", padding: 0, display: "flex", alignItems: "center", gap: 8, fontWeight: 500 }}
                      >
                        <span style={{ color: "#8b949e" }}>📄</span>
                        <span>{f.path}</span>
                      </button>
                      <span style={{ color: "#8b949e", fontSize: 12.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {project.commits[0]?.message || "Initial project setup"}
                      </span>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <span style={{ color: "#8b949e", fontSize: 12 }}>{f.content.split("\n").length} lines</span>
                        {project.files.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => {
                              const remaining = project.files.filter((x) => x.path !== f.path);
                              updateProject((p) => ({ ...p, files: remaining }));
                              if (activeFilePath === f.path) setActiveFilePath(remaining[0].path);
                            }}
                            style={{ background: "none", border: "none", color: "#f85149", cursor: "pointer", fontSize: 12 }}
                          >
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {/* ── CLAUDE AI-INSPIRED DARK WORKSPACE ─────────────────────── */}
              {editorMode === "ai" ? (
                <div
                  style={{
                    borderRadius: 16,
                    border: "1px solid #2e2d29",
                    background: "#141413",
                    color: "#f5f4f0",
                    minHeight: 540,
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                  }}
                >
                  <div style={{ flex: 1, padding: "28px 20px", maxWidth: 760, width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: 18, overflow: "auto" }}>
                    {aiMessages.length === 0 ? (
                      <div style={{ margin: "auto 0", textAlign: "center", padding: "36px 0" }}>
                        <div style={{ fontSize: 28, color: "#d97757", marginBottom: 10 }}>✦</div>
                        <h2 style={{ margin: "0 0 8px", fontSize: 26, fontWeight: 500, fontFamily: "Georgia, serif", letterSpacing: "-0.02em" }}>
                          What should we build in {project.appName}?
                        </h2>
                        <p style={{ margin: 0, fontSize: 14, color: "#a6a29a" }}>
                          Write in English, Hindi, Spanish, or any language — I&apos;ll write clean code right into your repository.
                        </p>
                      </div>
                    ) : (
                      aiMessages.map((msg) => (
                        <div
                          key={msg.id}
                          style={{
                            alignSelf: msg.role === "user" ? "flex-end" : "stretch",
                            maxWidth: msg.role === "user" ? "82%" : "100%",
                            background: msg.role === "user" ? "#262624" : "transparent",
                            borderRadius: 16,
                            padding: msg.role === "user" ? "11px 16px" : "4px 2px",
                            fontSize: 14.5,
                            lineHeight: 1.65,
                            color: "#f5f4f0",
                          }}
                        >
                          <div>{msg.text}</div>
                          {msg.code && msg.targetPath ? (
                            <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveFilePath(msg.targetPath!);
                                  setEditorMode("code");
                                }}
                                style={{ padding: "6px 12px", borderRadius: 999, border: "1px solid #3f3d38", background: "#1f1f1d", color: "#f5f4f0", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                              >
                                Open {msg.targetPath} →
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>

                  {/* Claude-style floating rounded bottom composer */}
                  <div style={{ padding: "12px 18px 20px", maxWidth: 780, width: "100%", margin: "0 auto" }}>
                    <div style={{ borderRadius: 20, border: "1px solid #34332f", background: "#1e1e1c", padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
                      <textarea
                        rows={2}
                        value={project.prompt}
                        onChange={(e) => updateProject((p) => ({ ...p, prompt: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void handleCompile();
                          }
                        }}
                        placeholder="How can I help you build today?"
                        style={{ width: "100%", border: "none", background: "transparent", color: "#f5f4f0", fontSize: 14.5, lineHeight: 1.5, outline: "none", resize: "none", fontFamily: "inherit" }}
                      />
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <select className="vc-input" style={{ background: "#2a2a27", borderColor: "#3a3935", color: "#e5e3dc" }} value={selectedTemplateId} onChange={(e) => setSelectedTemplateId(e.target.value)} aria-label="Design template">
                            {DESIGN_TEMPLATES.map((tpl) => <option key={tpl.id} value={tpl.id}>Style: {tpl.name}</option>)}
                          </select>
                          <select className="vc-input" style={{ background: "#2a2a27", borderColor: "#3a3935", color: "#e5e3dc" }} value={project.inputLang} onChange={(e) => updateProject((p) => ({ ...p, inputLang: e.target.value }))}>
                            {NATURAL_LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                          </select>
                          <select className="vc-input" style={{ background: "#2a2a27", borderColor: "#3a3935", color: "#e5e3dc" }} value={project.targetLang} onChange={(e) => updateProject((p) => ({ ...p, targetLang: e.target.value }))}>
                            {CODE_LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                          </select>
                        </div>
                        <button
                          type="button"
                          disabled={compiling || !project.prompt.trim()}
                          onClick={() => void handleCompile()}
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 10,
                            border: "none",
                            background: project.prompt.trim() ? "#d97757" : "#3a3935",
                            color: "#fff",
                            fontWeight: 700,
                            fontSize: 15,
                            cursor: compiling ? "wait" : "pointer",
                          }}
                          title="Send to Build AI"
                        >
                          {compiling ? "…" : "↑"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* ── CODE EDITOR & DIFF (GitHub dark style) ────────────────── */}
              {editorMode === "code" || editorMode === "diff" ? (
                <div style={{ border: "1px solid #30363d", borderRadius: 8, overflow: "hidden", background: "#0d1117", display: "flex", flexDirection: "column", minHeight: 500 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "9px 14px", background: "#161b22", borderBottom: "1px solid #30363d" }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: "#e6edf3" }}>{activeFile?.path}</span>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" className="vc-btn vc-btn-ghost" style={{ padding: "4px 10px" }} onClick={() => setReadOnly((v) => !v)}>
                        {readOnly ? "Read-Only" : "Editing"}
                      </button>
                      <button
                        type="button"
                        className="vc-btn vc-btn-ghost"
                        style={{ padding: "4px 10px" }}
                        onClick={async () => {
                          if (!activeFile) return;
                          try {
                            await navigator.clipboard.writeText(activeFile.content);
                            setCopiedCode(true);
                            setTimeout(() => setCopiedCode(false), 1500);
                          } catch {}
                        }}
                      >
                        {copiedCode ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>

                  {editorMode === "diff" ? (
                    <div style={{ flex: 1, overflow: "auto", padding: 14, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12 }}>
                      {diffLines.map((line, i) => (
                        <div
                          key={i}
                          style={{
                            padding: "1px 8px",
                            background: line.type === "add" ? "rgba(46,160,67,0.18)" : line.type === "del" ? "rgba(248,81,73,0.18)" : "transparent",
                            color: line.type === "add" ? "#7ee787" : line.type === "del" ? "#ffa198" : "#8b949e",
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
                      onChange={(e) =>
                        !readOnly &&
                        activeFile &&
                        updateProject((p) => ({
                          ...p,
                          files: p.files.map((f) => (f.path === activeFile.path ? { ...f, content: e.target.value } : f)),
                        }))
                      }
                      spellCheck={false}
                      style={{ flex: 1, minHeight: 420, padding: 14, background: readOnly ? "#161b22" : "#0d1117", color: "#e6edf3", border: "none", fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12.5, lineHeight: 1.55, outline: "none", resize: "vertical" }}
                    />
                  )}

                  <div style={{ display: "flex", gap: 8, padding: 10, borderTop: "1px solid #30363d", background: "#161b22" }}>
                    <input className="vc-input" style={{ flex: 1, background: "#0d1117", borderColor: "#30363d" }} placeholder={`Commit message on ${project.activeBranch}...`} value={commitMsg} onChange={(e) => setCommitMsg(e.target.value)} />
                    <button type="button" className="vc-btn" style={{ background: "#238636", color: "#fff", borderColor: "#2ea043" }} onClick={handleCommit}>
                      Commit changes
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
