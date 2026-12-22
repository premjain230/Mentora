"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthContext";
import { streamWorkspaceChat } from "@/lib/workspace/client";
import {
  AI_FREE_DAILY_LIMIT,
  AI_PRO_DAILY_LIMIT,
  CODE_LANGUAGES,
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

const STORAGE_KEY = "la_build_projects_v2";
const AI_QUOTA_KEY = "la_build_ai_quota_v1";

const DEFAULT_ENGLISH = `Create a clean, modern portfolio landing page for an AI designer named Maya.
Include:
- A bold headline and short bio
- 3 featured project cards with hover lift
- A working dark/light theme toggle button
- A simple contact form that shows a thank-you message when submitted`;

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

function compileLocalFallback(prompt: string, appName: string): string {
  const safeTitle = (appName || "My App").replace(/[<>]/g, "");
  const lines = prompt
    .split(/\n+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter(Boolean);
  const headline = lines[0] || `Welcome to ${safeTitle}`;
  const bullets = lines.slice(1, 6);

  const cardsHtml = (
    bullets.length
      ? bullets
      : ["Fast, responsive layout", "Built with plain English", "Ready to export & deploy"]
  )
    .map(
      (item, i) => `
      <div class="card">
        <span class="badge">0${i + 1}</span>
        <h3>${item.replace(/[<>]/g, "")}</h3>
        <p>Generated live inside Learning Allied Build Studio. Edit freely in English or real code.</p>
      </div>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    :root { --bg: #f6f9ff; --card: #ffffff; --text: #0f172a; --muted: #475569; --accent: #2563eb; --line: #e2e8f0; }
    body.dark { --bg: #0b1120; --card: #111827; --text: #f8fafc; --muted: #94a3b8; --accent: #60a5fa; --line: #1e293b; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: radial-gradient(circle at top, #dbeafe 0%, var(--bg) 52%); color: var(--text); min-height: 100vh; padding: 32px 20px; transition: background .25s, color .25s; }
    body.dark { background: radial-gradient(circle at top, #172554 0%, var(--bg) 55%); }
    .wrap { max-width: 960px; margin: 0 auto; }
    header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 48px; }
    .brand { font-weight: 800; font-size: 18px; letter-spacing: -0.02em; }
    .toggle { border: 1px solid var(--line); background: var(--card); color: var(--text); padding: 8px 14px; border-radius: 999px; font-weight: 600; cursor: pointer; }
    .hero { text-align: center; max-width: 700px; margin: 0 auto 44px; }
    .pill { display: inline-block; padding: 5px 12px; border-radius: 999px; background: rgba(37,99,235,0.12); color: var(--accent); font-size: 12px; font-weight: 700; margin-bottom: 14px; }
    h1 { font-size: clamp(32px, 5vw, 52px); line-height: 1.06; letter-spacing: -0.03em; margin: 0 0 14px; }
    p.sub { font-size: 17px; color: var(--muted); line-height: 1.55; margin: 0 auto 24px; }
    .cta { display: inline-block; padding: 12px 24px; border-radius: 999px; background: var(--accent); color: #fff; font-weight: 700; border: none; cursor: pointer; font-size: 15px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; margin-bottom: 40px; }
    .card { background: var(--card); border: 1px solid var(--line); border-radius: 18px; padding: 22px; box-shadow: 0 10px 28px rgba(15,23,42,0.05); transition: transform .18s ease; }
    .card:hover { transform: translateY(-3px); }
    .badge { font-size: 11px; font-weight: 800; color: var(--accent); }
    .card h3 { margin: 8px 0 6px; font-size: 16px; }
    .card p { margin: 0; font-size: 13.5px; color: var(--muted); line-height: 1.5; }
    .contact { background: var(--card); border: 1px solid var(--line); border-radius: 20px; padding: 24px; max-width: 520px; margin: 0 auto; }
    .contact input, .contact textarea { width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--line); background: transparent; color: var(--text); margin-bottom: 10px; font-family: inherit; }
    .msg { color: #10b981; font-weight: 600; font-size: 13px; margin-top: 8px; display: none; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand">${safeTitle}</div>
      <button class="toggle" onclick="document.body.classList.toggle('dark')">Toggle Theme</button>
    </header>
    <section class="hero">
      <div class="pill">Built with Plain English · Learning Allied</div>
      <h1>${headline.replace(/[<>]/g, "")}</h1>
      <p class="sub">Real, editable HTML, CSS &amp; JavaScript compiled from natural language.</p>
      <button class="cta" onclick="document.getElementById('contact').scrollIntoView({behavior:'smooth'})">Get in touch →</button>
    </section>
    <section class="grid">${cardsHtml}</section>
    <section class="contact" id="contact">
      <h2 style="margin:0 0 12px;font-size:18px;">Send a message</h2>
      <form onsubmit="event.preventDefault(); document.getElementById('ok').style.display='block'; this.reset();">
        <input type="text" placeholder="Your name" required />
        <input type="email" placeholder="you@example.com" required />
        <textarea rows="3" placeholder="Tell us about your project..." required></textarea>
        <button class="cta" type="submit" style="width:100%;">Send Message</button>
        <div class="msg" id="ok">✓ Message sent! We'll get back to you shortly.</div>
      </form>
    </section>
  </div>
</body>
</html>`;
}

function createInitialProject(handle: string): BuildProject {
  const html = compileLocalFallback(DEFAULT_ENGLISH, "Maya Portfolio");
  const files: BuildFile[] = [
    { path: "index.html", content: html, language: "html" },
    {
      path: "README.md",
      content: `# Maya Portfolio\n\nBuilt inside **Learning Allied Build Studio**.\n- Edit in plain English (or any language) or real code\n- Commit changes, switch branches, track issues & deploy live`,
      language: "markdown",
    },
  ];
  const initialCommit: BuildCommit = {
    id: makeSha(),
    sha: makeSha(),
    branch: "main",
    message: "Initial commit: portfolio starter",
    author: handle || "builder",
    createdAt: new Date().toISOString(),
    snapshot: files,
  };
  return {
    id: `proj_${makeSha()}`,
    appName: "maya-portfolio",
    slug: `${handle || "builder"}-maya-portfolio`,
    description: "Starter portfolio app built with Learning Allied Build Studio",
    githubRepo: "",
    customDomain: "",
    activeBranch: "main",
    branches: ["main", "dev"],
    targetLang: "html",
    inputLang: "Auto-Detect (Any Language)",
    prompt: DEFAULT_ENGLISH,
    files,
    commits: [initialCommit],
    issues: [],
    deployments: [],
    envVars: [],
    views: 0,
    buildsCount: 1,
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

  const [projects, setProjects] = useState<BuildProject[]>(() => [createInitialProject("builder")]);
  const [activeProjectId, setActiveProjectId] = useState<string>("");
  const [tab, setTab] = useState<BuildTab>("code");
  const [activeFilePath, setActiveFilePath] = useState("index.html");
  const [editorMode, setEditorMode] = useState<"english" | "code" | "diff">("english");
  const [readOnly, setReadOnly] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newBranchName, setNewBranchName] = useState("");
  const [commitMsg, setCommitMsg] = useState("");
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [compiling, setCompiling] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedDeploy, setCopiedDeploy] = useState(false);
  const [aiUsed, setAiUsed] = useState(0);

  // Load saved projects & daily AI quota from localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as BuildProject[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setProjects(parsed);
          setActiveProjectId(parsed[0].id);
          setActiveFilePath(parsed[0].files[0]?.path || "index.html");
        }
      }
      const qRaw = window.localStorage.getItem(AI_QUOTA_KEY);
      if (qRaw) {
        const q = JSON.parse(qRaw);
        if (q?.date === todayKey()) setAiUsed(Number(q.count || 0));
      }
    } catch {}
  }, []);

  // Persist projects whenever updated
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projects.slice(0, 15)));
    } catch {}
  }, [projects]);

  const project = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0],
    [projects, activeProjectId]
  );

  const activeFile = useMemo(
    () => project.files.find((f) => f.path === activeFilePath) || project.files[0],
    [project.files, activeFilePath]
  );

  const appSlug = useMemo(() => {
    const namePart = slugify(project.appName) || "my-app";
    return `${userHandle}-${namePart}`;
  }, [userHandle, project.appName]);

  const liveDomainPreview = project.customDomain.trim()
    ? project.customDomain.trim().replace(/^https?:\/\//i, "")
    : `learningallied.world/apps/${appSlug}`;

  const updateProject = (updater: (p: BuildProject) => BuildProject) => {
    setProjects((prev) =>
      prev.map((item) =>
        item.id === project.id ? { ...updater(item), updatedAt: new Date().toISOString() } : item
      )
    );
  };

  const incrementAiQuota = () => {
    setAiUsed((prev) => {
      const next = prev + 1;
      try {
        window.localStorage.setItem(AI_QUOTA_KEY, JSON.stringify({ date: todayKey(), count: next }));
      } catch {}
      return next;
    });
  };

  const updateActiveFileContent = (nextContent: string) => {
    if (readOnly || !activeFile) return;
    updateProject((p) => ({
      ...p,
      files: p.files.map((f) => (f.path === activeFile.path ? { ...f, content: nextContent } : f)),
    }));
  };

  const handleCompile = async () => {
    const prompt = project.prompt.trim();
    if (!prompt || compiling) return;
    if (aiUsed >= aiLimit) {
      setStatusMsg(`Daily AI limit reached (${aiUsed}/${aiLimit}). Upgrade for more compiles!`);
      return;
    }

    setCompiling(true);
    setStatusMsg("Compiling with AI…");
    const selectedTarget =
      CODE_LANGUAGES.find((l) => l.id === project.targetLang) || CODE_LANGUAGES[0];

    try {
      if (user) {
        incrementAiQuota();
        let out = "";
        const compilerPrompt =
          project.targetLang === "html"
            ? `You are the Learning Allied Build Studio compiler. Input language: ${project.inputLang}. Understand the user's request in ANY human language and output ONE complete, self-contained, modern, responsive, interactive HTML file with inline <style> and <script>. Output ONLY a single \`\`\`html code block.\n\nProject: ${project.appName}\n\nRequest:\n${prompt}`
            : `You are the Learning Allied Build Studio compiler. Input language: ${project.inputLang}. Understand the user's request in ANY human language and output clean, well-commented, production-ready ${selectedTarget.label} code. Output ONLY a single \`\`\`${selectedTarget.ext} code block.\n\nProject: ${project.appName}\n\nRequest:\n${prompt}`;

        await streamWorkspaceChat(
          { question: compilerPrompt, mode: "general", useWebSearch: false },
          { onDelta: (chunk) => (out += chunk) }
        );

        const extracted =
          project.targetLang === "html"
            ? extractHtmlFromResponse(out)
            : out.match(/```[a-zA-Z0-9+#-]*\s*([\s\S]*?)```/)?.[1]?.trim() || out.trim();

        if (extracted) {
          const targetPath =
            project.targetLang === "html" ? "index.html" : selectedTarget.defaultFile;
          updateProject((p) => {
            const exists = p.files.some((f) => f.path === targetPath);
            const nextFiles = exists
              ? p.files.map((f) => (f.path === targetPath ? { ...f, content: extracted } : f))
              : [...p.files, { path: targetPath, content: extracted, language: selectedTarget.id }];
            return { ...p, files: nextFiles, buildsCount: p.buildsCount + 1 };
          });
          setActiveFilePath(targetPath);
          if (project.targetLang !== "html") setEditorMode("code");
          setStatusMsg(`✓ Compiled to ${selectedTarget.label} (${targetPath}).`);
          setCompiling(false);
          return;
        }
      }

      const fallback = compileLocalFallback(prompt, project.appName || "My App");
      updateProject((p) => ({
        ...p,
        files: p.files.map((f) => (f.path === "index.html" ? { ...f, content: fallback } : f)),
        buildsCount: p.buildsCount + 1,
      }));
      setActiveFilePath("index.html");
      setStatusMsg(
        user
          ? "Preview updated locally."
          : "Guest demo compiled locally — sign in for full AI generation across all languages."
      );
    } catch {
      setStatusMsg("Compile failed — please retry.");
    } finally {
      setCompiling(false);
    }
  };

  const handleCommit = () => {
    const msg = commitMsg.trim() || `Update ${activeFile?.path || "files"}`;
    const newCommit: BuildCommit = {
      id: makeSha(),
      sha: makeSha(),
      branch: project.activeBranch,
      message: msg,
      author: userHandle,
      createdAt: new Date().toISOString(),
      snapshot: project.files.map((f) => ({ ...f })),
    };
    updateProject((p) => ({ ...p, commits: [newCommit, ...p.commits].slice(0, 30) }));
    setCommitMsg("");
    setStatusMsg(`✓ Committed "${msg}" (${newCommit.sha}) on ${project.activeBranch}`);
  };

  const handleRestoreCommit = (commit: BuildCommit) => {
    updateProject((p) => ({ ...p, files: commit.snapshot.map((f) => ({ ...f })) }));
    setStatusMsg(`↩ Restored files to commit ${commit.sha} ("${commit.message}")`);
  };

  const handleAddFile = () => {
    const clean = newFileName.trim().replace(/^\/+/, "");
    if (!clean) return;
    if (project.files.some((f) => f.path === clean)) {
      setActiveFilePath(clean);
      setNewFileName("");
      return;
    }
    const nextFile: BuildFile = {
      path: clean,
      content: `// ${clean}\n`,
      language: detectFileLang(clean),
    };
    updateProject((p) => ({ ...p, files: [...p.files, nextFile] }));
    setActiveFilePath(clean);
    setEditorMode("code");
    setNewFileName("");
  };

  const handleDeleteFile = (path: string) => {
    if (project.files.length <= 1) return;
    const remaining = project.files.filter((f) => f.path !== path);
    updateProject((p) => ({ ...p, files: remaining }));
    if (activeFilePath === path) setActiveFilePath(remaining[0].path);
  };

  const handleCreateBranch = () => {
    const clean = slugify(newBranchName);
    if (!clean || project.branches.includes(clean)) return;
    updateProject((p) => ({
      ...p,
      branches: [...p.branches, clean],
      activeBranch: clean,
    }));
    setNewBranchName("");
    setStatusMsg(`Switched to new branch "${clean}".`);
  };

  const handlePublishLive = async () => {
    if (!user) {
      setStatusMsg("Please sign in to publish your app live to /apps/" + appSlug);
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
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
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
      const dep = {
        id: makeSha(),
        url,
        branch: project.activeBranch,
        commitSha: project.commits[0]?.sha || makeSha(),
        message: project.commits[0]?.message || `Deploy ${project.appName}`,
        status: "Ready" as const,
        environment: project.activeBranch === "main" ? ("Production" as const) : ("Preview" as const),
        durationMs: Math.max(420, Date.now() - start),
        createdAt: new Date().toISOString(),
      };
      updateProject((p) => ({
        ...p,
        slug: appSlug,
        deployments: [dep, ...p.deployments].slice(0, 25),
        views: p.views + 1,
      }));
      setPublishedUrl(url);
      setStatusMsg(`🚀 Deployed live at ${window.location.origin}${url}`);
    } catch (err: any) {
      setStatusMsg(err?.message || "Could not publish app.");
    } finally {
      setPublishing(false);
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

  const handleCopyGithubSteps = async () => {
    const repo = project.githubRepo.trim() || `https://github.com/${userHandle}/${slugify(project.appName) || "my-app"}.git`;
    const steps = [
      `git init`,
      `git add .`,
      `git commit -m "${project.commits[0]?.message || "Initial commit"}"`,
      `git branch -M ${project.activeBranch}`,
      `git remote add origin ${repo}`,
      `git push -u origin ${project.activeBranch}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(steps);
      setCopiedDeploy(true);
      setTimeout(() => setCopiedDeploy(false), 1800);
    } catch {}
  };

  const diffLines = useMemo(() => {
    if (!activeFile) return [];
    const lastCommitFile = project.commits[0]?.snapshot.find((f) => f.path === activeFile.path);
    return computeSimpleDiff(lastCommitFile?.content || "", activeFile.content);
  }, [project.commits, activeFile]);

  const htmlPreviewContent =
    project.files.find((f) => f.path.endsWith(".html"))?.content || "";
  const isHtmlActive = Boolean(activeFile?.path.endsWith(".html"));

  return (
    <div className="bs-root">
      <style>{`
        .bs-root { min-height: 100vh; background: linear-gradient(180deg, #e5f2ff 0%, #f8fbff 18%, #ffffff 100%); color: #0f172a; font-family: var(--font-main, system-ui, -apple-system, sans-serif); display: flex; flex-direction: column; }
        .bs-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px; box-shadow: 0 8px 24px rgba(15,23,42,0.04); }
        .bs-btn { padding: 7px 14px; border-radius: 999px; font-weight: 600; font-size: 12.5px; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; border: 1px solid transparent; }
        .bs-btn-primary { background: #2563eb; color: #fff; }
        .bs-btn-secondary { background: #fff; color: #0f172a; border-color: #cbd5e1; }
        .bs-btn-danger { background: #fee2e2; color: #b91c1c; border-color: #fecaca; }
        .bs-input { padding: 7px 10px; border-radius: 9px; border: 1px solid #cbd5e1; font-size: 12.5px; background: #fff; color: #0f172a; outline: none; }
        .bs-pill { padding: 2px 8px; border-radius: 999px; background: #eff6ff; color: #1d4ed8; font-size: 11px; font-weight: 700; }
        .bs-kpi-label { font-size: 12px; color: #64748b; font-weight: 600; }
        .bs-kpi-num { font-size: 28px; font-weight: 800; letter-spacing: -0.02em; margin: 4px 0 2px; }
        .bs-kpi-sub { font-size: 11.5px; color: #64748b; }
        .bs-tabs { display: flex; gap: 4px; overflow-x: auto; padding: 0 20px; border-bottom: 1px solid #e2e8f0; background: rgba(255,255,255,0.85); }
        .bs-tab { padding: 10px 14px; font-size: 13px; font-weight: 600; color: #475569; background: none; border: none; border-bottom: 2px solid transparent; cursor: pointer; white-space: nowrap; }
        .bs-tab.is-active { color: #0f172a; border-bottom-color: #2563eb; }
      `}</style>

      {/* Top Navbar */}
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "12px 20px", borderBottom: "1px solid #e2e8f0", background: "rgba(255,255,255,0.88)", backdropFilter: "blur(12px)", position: "sticky", top: 0, zIndex: 25 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: 8, textDecoration: "none", color: "#0f172a", fontWeight: 800, fontSize: 15 }}>
            <img src="/learningallied-black.svg" alt="" width={22} height={22} />
            <span>Build Studio</span>
          </Link>
          <span style={{ color: "#cbd5e1" }}>/</span>
          <select
            aria-label="Switch project"
            className="bs-input"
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
              <option key={p.id} value={p.id}>
                {p.appName}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="bs-btn bs-btn-secondary"
            onClick={() => {
              const next = createInitialProject(userHandle);
              next.appName = `app-${projects.length + 1}`;
              setProjects((prev) => [next, ...prev]);
              setActiveProjectId(next.id);
              setActiveFilePath("index.html");
            }}
          >
            + New App
          </button>
          <span className="bs-pill">{aiUsed}/{aiLimit} AI today</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Link href="/home" className="bs-btn bs-btn-secondary">Home</Link>
          <Link href="/chat" className="bs-btn bs-btn-secondary">AI Chat</Link>
          <Link href="/jarvis" className="bs-btn bs-btn-secondary">Jarvis</Link>
          <button type="button" className="bs-btn bs-btn-secondary" onClick={handleDownloadActive}>
            Download File
          </button>
          <button type="button" className="bs-btn bs-btn-primary" disabled={publishing} onClick={() => void handlePublishLive()}>
            {publishing ? "Deploying…" : "Publish Live"}
          </button>
          {publishedUrl ? (
            <Link href={publishedUrl} target="_blank" rel="noopener noreferrer" className="bs-btn bs-btn-secondary">
              Open Live ↗
            </Link>
          ) : null}
        </div>
      </header>

      {/* GitHub + Vercel Sub-Navigation Tabs */}
      <nav className="bs-tabs" aria-label="Build Studio sections">
        {(
          [
            ["overview", "Overview"],
            ["code", `Code (${project.files.length})`],
            ["deployments", `Deployments (${project.deployments.length})`],
            ["issues", `Issues (${project.issues.filter((i) => i.status === "open").length})`],
            ["env", `Env Vars (${project.envVars.length})`],
            ["analytics", "Analytics"],
            ["settings", "Domains & Settings"],
          ] as [BuildTab, string][]
        ).map(([id, label]) => (
          <button key={id} type="button" className={`bs-tab ${tab === id ? "is-active" : ""}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      {/* Tab Content */}
      <main style={{ flex: 1, padding: 16, maxWidth: 1440, width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: 14 }}>
        {statusMsg ? (
          <div style={{ padding: "8px 14px", borderRadius: 10, background: "#eff6ff", border: "1px solid #bfdbfe", fontSize: 12.5, color: "#1d4ed8", fontWeight: 600 }}>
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
            publishing={publishing}
            onPublish={() => void handlePublishLive()}
            onSwitchTab={setTab}
          />
        ) : null}

        {tab === "deployments" ? (
          <DeploymentsPanel deployments={project.deployments} publishing={publishing} onRedeploy={() => void handlePublishLive()} />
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

        {tab === "analytics" ? <AnalyticsPanel project={project} /> : null}

        {tab === "settings" ? (
          <DomainsSettingsPanel
            project={project}
            onUpdateMeta={(patch) => updateProject((p) => ({ ...p, ...patch }))}
            onCopyGithubSteps={() => void handleCopyGithubSteps()}
            copiedDeploy={copiedDeploy}
            onDeleteProject={() => {
              if (projects.length <= 1) {
                setStatusMsg("Keep at least 1 project in Build Studio.");
                return;
              }
              const next = projects.filter((p) => p.id !== project.id);
              setProjects(next);
              setActiveProjectId(next[0].id);
            }}
          />
        ) : null}

        {tab === "code" ? (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(200px, 240px) minmax(0, 1.1fr) minmax(0, 1fr)", gap: 14, alignItems: "stretch" }}>
            {/* Left Rail: GitHub Branches + Files + Commits */}
            <aside className="bs-card" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <div className="bs-kpi-label" style={{ marginBottom: 6 }}>Branch</div>
                <select
                  className="bs-input"
                  style={{ width: "100%" }}
                  value={project.activeBranch}
                  onChange={(e) => updateProject((p) => ({ ...p, activeBranch: e.target.value }))}
                >
                  {project.branches.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
                <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
                  <input className="bs-input" style={{ flex: 1, minWidth: 0 }} placeholder="new-branch" value={newBranchName} onChange={(e) => setNewBranchName(e.target.value)} />
                  <button type="button" className="bs-btn bs-btn-secondary" style={{ padding: "5px 9px" }} onClick={handleCreateBranch}>+</button>
                </div>
              </div>

              <div>
                <div className="bs-kpi-label" style={{ marginBottom: 6 }}>Files</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {project.files.map((f) => (
                    <div key={f.path} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <button
                        type="button"
                        onClick={() => setActiveFilePath(f.path)}
                        style={{
                          flex: 1,
                          textAlign: "left",
                          padding: "6px 8px",
                          borderRadius: 8,
                          border: "none",
                          background: activeFile?.path === f.path ? "#eff6ff" : "transparent",
                          color: activeFile?.path === f.path ? "#1d4ed8" : "#334155",
                          fontWeight: activeFile?.path === f.path ? 700 : 500,
                          fontSize: 12.5,
                          cursor: "pointer",
                        }}
                      >
                        {f.path}
                      </button>
                      {project.files.length > 1 ? (
                        <button type="button" onClick={() => handleDeleteFile(f.path)} style={{ border: "none", background: "none", color: "#94a3b8", cursor: "pointer" }}>×</button>
                      ) : null}
                    </div>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
                  <input className="bs-input" style={{ flex: 1, minWidth: 0 }} placeholder="App.tsx" value={newFileName} onChange={(e) => setNewFileName(e.target.value)} />
                  <button type="button" className="bs-btn bs-btn-secondary" style={{ padding: "5px 9px" }} onClick={handleAddFile}>+</button>
                </div>
              </div>

              <div>
                <div className="bs-kpi-label" style={{ marginBottom: 6 }}>Commit History</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 220, overflow: "auto" }}>
                  {project.commits.slice(0, 8).map((c) => (
                    <div key={c.id} style={{ padding: "7px 8px", borderRadius: 8, background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: 11.5 }}>
                      <div style={{ fontWeight: 700, color: "#0f172a" }}>{c.message}</div>
                      <div style={{ color: "#64748b", display: "flex", justifyContent: "space-between", marginTop: 2 }}>
                        <code>{c.sha}</code>
                        <button type="button" onClick={() => handleRestoreCommit(c)} style={{ border: "none", background: "none", color: "#2563eb", fontWeight: 700, cursor: "pointer", padding: 0 }}>
                          Restore
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </aside>

            {/* Center Pane: Natural Language / Real Code / Diff */}
            <section className="bs-card" style={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column", minHeight: 560 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "10px 12px", borderBottom: "1px solid #e2e8f0", background: "#f8fafc" }}>
                <div style={{ display: "inline-flex", background: "#e2e8f0", borderRadius: 999, padding: 2 }}>
                  {(["english", "code", "diff"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setEditorMode(m)}
                      style={{
                        padding: "4px 10px",
                        borderRadius: 999,
                        border: "none",
                        background: editorMode === m ? "#fff" : "transparent",
                        fontWeight: 700,
                        fontSize: 12,
                        cursor: "pointer",
                      }}
                    >
                      {m === "english" ? "English AI" : m === "code" ? activeFile?.path || "Code" : "Diff"}
                    </button>
                  ))}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button type="button" className="bs-btn bs-btn-secondary" style={{ padding: "4px 10px" }} onClick={() => setReadOnly((v) => !v)}>
                    {readOnly ? "🔒 Read-Only" : "✎ Editing"}
                  </button>
                  <button
                    type="button"
                    className="bs-btn bs-btn-secondary"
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
                    {copiedCode ? "✓ Copied" : "Copy"}
                  </button>
                </div>
              </div>

              {editorMode === "english" ? (
                <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: 12, gap: 10 }}>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <select className="bs-input" value={project.inputLang} onChange={(e) => updateProject((p) => ({ ...p, inputLang: e.target.value }))}>
                      {NATURAL_LANGUAGES.map((l) => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                    <select className="bs-input" value={project.targetLang} onChange={(e) => updateProject((p) => ({ ...p, targetLang: e.target.value }))}>
                      {CODE_LANGUAGES.map((l) => (
                        <option key={l.id} value={l.id}>{l.label}</option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    value={project.prompt}
                    onChange={(e) => updateProject((p) => ({ ...p, prompt: e.target.value }))}
                    placeholder="Describe your app in English, Hindi, Spanish, or any language..."
                    style={{ flex: 1, minHeight: 300, padding: 12, borderRadius: 10, border: "1px solid #cbd5e1", fontSize: 14, lineHeight: 1.6, fontFamily: "inherit", resize: "vertical" }}
                  />
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button type="button" className="bs-btn bs-btn-primary" disabled={compiling} onClick={() => void handleCompile()}>
                      {compiling ? "Compiling…" : "Compile with AI →"}
                    </button>
                  </div>
                </div>
              ) : editorMode === "diff" ? (
                <div style={{ flex: 1, overflow: "auto", background: "#0b1120", padding: 12, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12 }}>
                  {diffLines.map((line, i) => (
                    <div
                      key={i}
                      style={{
                        padding: "1px 8px",
                        background:
                          line.type === "add"
                            ? "rgba(16,185,129,0.18)"
                            : line.type === "del"
                              ? "rgba(239,68,68,0.18)"
                              : "transparent",
                        color:
                          line.type === "add"
                            ? "#6ee7b7"
                            : line.type === "del"
                              ? "#fca5a5"
                              : "#cbd5e1",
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
                  onChange={(e) => updateActiveFileContent(e.target.value)}
                  spellCheck={false}
                  style={{
                    flex: 1,
                    padding: 14,
                    border: "none",
                    background: readOnly ? "#1e293b" : "#0f172a",
                    color: "#e2e8f0",
                    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    resize: "none",
                    outline: "none",
                  }}
                />
              )}

              {/* Git Commit Bar */}
              <div style={{ display: "flex", gap: 8, padding: 10, borderTop: "1px solid #e2e8f0", background: "#f8fafc" }}>
                <input
                  className="bs-input"
                  style={{ flex: 1 }}
                  placeholder={`Commit message on ${project.activeBranch}...`}
                  value={commitMsg}
                  onChange={(e) => setCommitMsg(e.target.value)}
                />
                <button type="button" className="bs-btn bs-btn-primary" onClick={handleCommit}>
                  Commit
                </button>
              </div>
            </section>

            {/* Right Pane: Live Preview */}
            <section className="bs-card" style={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column", minHeight: 560 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", borderBottom: "1px solid #e2e8f0", background: "#f8fafc" }}>
                <span style={{ fontSize: 12, color: "#475569", fontWeight: 600 }}>{liveDomainPreview}</span>
                <div style={{ display: "inline-flex", background: "#e2e8f0", borderRadius: 999, padding: 2 }}>
                  {(["desktop", "mobile"] as const).map((v) => (
                    <button key={v} type="button" onClick={() => setViewport(v)} style={{ padding: "3px 9px", borderRadius: 999, border: "none", background: viewport === v ? "#fff" : "transparent", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                      {v === "desktop" ? "Desktop" : "Mobile"}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ flex: 1, background: isHtmlActive || project.targetLang === "html" ? "#f1f5f9" : "#0b1120", display: "flex", justifyContent: "center", padding: viewport === "mobile" ? 12 : 0 }}>
                {project.targetLang === "html" && htmlPreviewContent ? (
                  <iframe
                    title="Live Preview"
                    sandbox="allow-scripts allow-forms"
                    srcDoc={htmlPreviewContent}
                    style={{ width: viewport === "mobile" ? 360 : "100%", height: "100%", minHeight: 500, border: "none", background: "#fff", borderRadius: viewport === "mobile" ? 16 : 0 }}
                  />
                ) : (
                  <pre style={{ margin: 0, padding: 14, width: "100%", color: "#e2e8f0", fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12, lineHeight: 1.55, overflow: "auto", whiteSpace: "pre-wrap" }}>
                    {activeFile?.content || ""}
                  </pre>
                )}
              </div>
            </section>
          </div>
        ) : null}
      </main>
    </div>
  );
}
