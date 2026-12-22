"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthContext";
import { streamWorkspaceChat } from "@/lib/workspace/client";

interface SavedApp {
  id: string;
  appName: string;
  slug: string;
  languageInput: string;
  githubRepo: string;
  customDomain: string;
  code: string;
  updatedAt: string;
}

const DEFAULT_ENGLISH = `Create a clean, modern portfolio landing page for an AI designer named Maya.
Include:
- A bold headline and short bio
- 3 featured project cards with hover lift
- A working dark/light theme toggle button
- A simple contact form that shows a thank-you message when submitted`;

function slugify(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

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

  const cardsHtml = (bullets.length ? bullets : ["Fast, responsive layout", "Built with plain English", "Ready to export & deploy"])
    .map(
      (item, i) => `
      <div class="card">
        <span class="badge">0${i + 1}</span>
        <h3>${item.replace(/[<>]/g, "")}</h3>
        <p>Generated live inside Learning Allied Build Studio. Edit freely in English or real HTML/CSS/JS.</p>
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

const STORAGE_KEY = "la_build_studio_apps_v1";

const NATURAL_LANGUAGES = [
  "Auto-Detect (Any Language)",
  "English",
  "Hindi (हिन्दी)",
  "Spanish (Español)",
  "French (Français)",
  "German (Deutsch)",
  "Portuguese (Português)",
  "Arabic (العربية)",
  "Japanese (日本語)",
  "Korean (한국어)",
  "Chinese (中文)",
  "Russian (Русский)",
  "Italian (Italiano)",
];

const CODE_LANGUAGES = [
  { id: "html", label: "HTML / CSS / JS (Live Web)", ext: "html" },
  { id: "typescript", label: "TypeScript / React (TSX)", ext: "tsx" },
  { id: "python", label: "Python", ext: "py" },
  { id: "javascript", label: "JavaScript (Node.js)", ext: "js" },
  { id: "sql", label: "SQL", ext: "sql" },
  { id: "java", label: "Java", ext: "java" },
  { id: "cpp", label: "C++", ext: "cpp" },
  { id: "go", label: "Go", ext: "go" },
  { id: "rust", label: "Rust", ext: "rs" },
  { id: "php", label: "PHP", ext: "php" },
];

export function BuildStudioView() {
  const { user, userData } = useAuth();
  const [appName, setAppName] = useState("maya-portfolio");
  const [englishPrompt, setEnglishPrompt] = useState(DEFAULT_ENGLISH);
  const [inputLang, setInputLang] = useState("Auto-Detect (Any Language)");
  const [targetLang, setTargetLang] = useState("html");
  const [githubRepo, setGithubRepo] = useState("");
  const [customDomain, setCustomDomain] = useState("");
  const [editorMode, setEditorMode] = useState<"english" | "code">("english");
  const [code, setCode] = useState(() => compileLocalFallback(DEFAULT_ENGLISH, "Maya Portfolio"));
  const [compiling, setCompiling] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [savedApps, setSavedApps] = useState<SavedApp[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedDeploy, setCopiedDeploy] = useState(false);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setSavedApps(parsed);
      }
    } catch {}
    const params = new URLSearchParams(window.location.search);
    const p = params.get("prompt");
    if (p) {
      setEnglishPrompt(p);
      setCode(compileLocalFallback(p, appName));
    }
    const repo = params.get("repo");
    if (repo) setGithubRepo(repo);
  }, []);

  const userHandle = useMemo(() => {
    const raw =
      (userData as any)?.username ||
      user?.displayName ||
      (user?.email ? user.email.split("@")[0] : "") ||
      "builder";
    return slugify(raw) || "builder";
  }, [user, userData]);

  const appSlug = useMemo(() => {
    const namePart = slugify(appName) || "my-app";
    return `${userHandle}-${namePart}`;
  }, [userHandle, appName]);

  const liveDomainPreview = customDomain.trim()
    ? customDomain.trim().replace(/^https?:\/\//i, "")
    : `learningallied.world/${appSlug}`;

  const handleCompile = async () => {
    const prompt = englishPrompt.trim();
    if (!prompt || compiling) return;
    setCompiling(true);
    setStatusMsg("Compiling natural language into real HTML/CSS/JS…");

    try {
      if (user) {
        let out = "";
        const selectedTarget = CODE_LANGUAGES.find((l) => l.id === targetLang) || CODE_LANGUAGES[0];
        const compilerPrompt =
          targetLang === "html"
            ? `You are the Learning Allied Build Studio compiler. Input language: ${inputLang}. Understand the user's specification in ANY human language and convert it into ONE complete, self-contained, modern, responsive, interactive HTML file with inline <style> and <script>. Output ONLY a single \`\`\`html code block and nothing else.\n\nApp Name: ${appName}\nGitHub Repo (optional): ${githubRepo || "none"}\nCustom Domain (optional): ${customDomain || liveDomainPreview}\n\nSpecification:\n${prompt}`
            : `You are the Learning Allied Build Studio multi-language compiler. Input language: ${inputLang}. Understand the user's specification in ANY human language and output clean, production-ready, well-commented ${selectedTarget.label} code. Output ONLY a single \`\`\`${selectedTarget.id} code block and nothing else.\n\nProject Name: ${appName}\nGitHub Repo (optional): ${githubRepo || "none"}\n\nSpecification:\n${prompt}`;
        await streamWorkspaceChat(
          {
            question: compilerPrompt,
            mode: "general",
            useWebSearch: false,
          },
          {
            onDelta: (chunk) => {
              out += chunk;
            },
          }
        );
        if (targetLang === "html") {
          const extracted = extractHtmlFromResponse(out);
          if (extracted) {
            setCode(extracted);
            setStatusMsg("✓ Compiled with AI! Preview updated live.");
            setCompiling(false);
            return;
          }
        } else {
          const match = out.match(/```[a-zA-Z0-9+#-]*\s*([\s\S]*?)```/);
          const extractedCode = match?.[1]?.trim() || out.trim();
          if (extractedCode) {
            setCode(extractedCode);
            setEditorMode("code");
            setStatusMsg(`✓ Compiled to ${selectedTarget.label}! Switched to code view.`);
            setCompiling(false);
            return;
          }
        }
      }
      // Instant local preview fallback for signed-out visitors or non-HTML AI replies
      setCode(compileLocalFallback(prompt, appName || "My App"));
      setStatusMsg(
        user
          ? "Preview compiled locally. Sign in or refine your prompt for full AI generation."
          : "Live demo compiled! Sign in for unlimited custom AI app generation."
      );
    } catch {
      setCode(compileLocalFallback(prompt, appName || "My App"));
      setStatusMsg("Compiled locally (offline preview mode).");
    } finally {
      setCompiling(false);
    }
  };

  const handlePublishLive = async () => {
    if (!user) {
      setStatusMsg("Sign in to publish your app live to learningallied.world/apps/...");
      return;
    }
    setPublishing(true);
    setStatusMsg("Publishing live…");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/build/publish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          appName: appName.trim() || "My App",
          slug: appSlug,
          ownerHandle: userHandle,
          code,
          githubRepo: githubRepo.trim(),
          customDomain: customDomain.trim(),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Could not publish app.");
      const url = String(json.url || `/apps/${appSlug}`);
      setPublishedUrl(url);
      handleSaveApp();
      setStatusMsg(`🚀 Live at ${window.location.origin}${url}`);
    } catch (err: any) {
      setStatusMsg(err?.message || "Publish failed. Please try again.");
    } finally {
      setPublishing(false);
    }
  };

  const handleSaveApp = () => {
    const entry: SavedApp = {
      id: appSlug,
      appName: appName.trim() || "My App",
      slug: appSlug,
      languageInput: englishPrompt,
      githubRepo: githubRepo.trim(),
      customDomain: customDomain.trim(),
      code,
      updatedAt: new Date().toISOString(),
    };
    const next = [entry, ...savedApps.filter((a) => a.slug !== entry.slug)].slice(0, 12);
    setSavedApps(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
    setStatusMsg(`✓ Saved "${entry.appName}" — preview URL: ${liveDomainPreview}`);
  };

  const handleDownloadHtml = () => {
    const selectedTarget = CODE_LANGUAGES.find((l) => l.id === targetLang) || CODE_LANGUAGES[0];
    const ext = targetLang === "html" ? "html" : selectedTarget.ext;
    const mime = targetLang === "html" ? "text/html;charset=utf-8" : "text/plain;charset=utf-8";
    const blob = new Blob([code], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${appSlug}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {}
  };

  const handleCopyGithubSteps = async () => {
    const repo = githubRepo.trim() || `https://github.com/${userHandle}/${slugify(appName) || "my-app"}.git`;
    const steps = [
      `# Deploy ${appName || appSlug} to GitHub${customDomain.trim() ? ` & ${customDomain.trim()}` : ""}`,
      `mkdir ${slugify(appName) || "my-app"} && cd ${slugify(appName) || "my-app"}`,
      `# Save downloaded ${appSlug}.html as index.html`,
      `git init`,
      `git add index.html`,
      `git commit -m "Built with Learning Allied Build Studio"`,
      `git branch -M main`,
      `git remote add origin ${repo}`,
      `git push -u origin main`,
      customDomain.trim() ? `# Add CNAME file containing: ${customDomain.trim()}` : `# Enable GitHub Pages or connect Vercel/Cloudflare`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(steps);
      setCopiedDeploy(true);
      setTimeout(() => setCopiedDeploy(false), 2000);
    } catch {}
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "linear-gradient(180deg, #dff0ff 0%, #f7fbff 22%, #ffffff 100%)",
        color: "#0f172a",
        fontFamily: "var(--font-main, system-ui, -apple-system, sans-serif)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Top Studio Header */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          padding: "12px 20px",
          borderBottom: "1px solid rgba(15,23,42,0.08)",
          background: "rgba(255,255,255,0.82)",
          backdropFilter: "blur(12px)",
          position: "sticky",
          top: 0,
          zIndex: 20,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              color: "#0f172a",
              textDecoration: "none",
              fontWeight: 800,
              fontSize: 15,
            }}
          >
            <img src="/learningallied-black.svg" alt="" width={24} height={24} />
            <span>Build Studio</span>
          </Link>
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 600,
              padding: "3px 10px",
              borderRadius: 999,
              background: "#eff6ff",
              color: "#2563eb",
              border: "1px solid #bfdbfe",
            }}
          >
            {liveDomainPreview}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Link
            href="/chat"
            style={{
              padding: "6px 12px",
              borderRadius: 999,
              border: "1px solid #cbd5e1",
              background: "#fff",
              color: "#0f172a",
              fontSize: 12.5,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            AI Chat
          </Link>
          <Link
            href="/jarvis"
            style={{
              padding: "6px 12px",
              borderRadius: 999,
              border: "1px solid #cbd5e1",
              background: "#fff",
              color: "#0f172a",
              fontSize: 12.5,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Jarvis
          </Link>
          <button
            type="button"
            onClick={handleSaveApp}
            style={{
              padding: "6px 14px",
              borderRadius: 999,
              border: "1px solid #cbd5e1",
              background: "#fff",
              color: "#0f172a",
              fontSize: 12.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Save App
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={() => void handlePublishLive()}
            style={{
              padding: "6px 14px",
              borderRadius: 999,
              border: "none",
              background: "#2563eb",
              color: "#fff",
              fontSize: 12.5,
              fontWeight: 700,
              cursor: publishing ? "wait" : "pointer",
            }}
          >
            {publishing ? "Publishing…" : "Publish Live"}
          </button>
          {publishedUrl ? (
            <Link
              href={publishedUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: "6px 12px",
                borderRadius: 999,
                border: "1px solid #86efac",
                background: "#f0fdf4",
                color: "#15803d",
                fontSize: 12,
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              Open Live ↗
            </Link>
          ) : null}
          <button
            type="button"
            onClick={handleDownloadHtml}
            style={{
              padding: "6px 14px",
              borderRadius: 999,
              border: "none",
              background: "#0f172a",
              color: "#fff",
              fontSize: 12.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Export HTML
          </button>
        </div>
      </header>

      {/* Project Config Strip */}
      <div
        style={{
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          alignItems: "center",
          padding: "10px 20px",
          borderBottom: "1px solid rgba(15,23,42,0.06)",
          background: "rgba(255,255,255,0.65)",
          fontSize: 12.5,
        }}
      >
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ color: "#475569", fontWeight: 600 }}>App:</span>
          <input
            type="text"
            value={appName}
            onChange={(e) => setAppName(e.target.value)}
            placeholder="my-app"
            style={{
              padding: "5px 10px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: 12.5,
              width: 150,
            }}
          />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ color: "#475569", fontWeight: 600 }}>Write in:</span>
          <select
            aria-label="Natural input language"
            value={inputLang}
            onChange={(e) => setInputLang(e.target.value)}
            style={{
              padding: "5px 8px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: 12,
              background: "#fff",
            }}
          >
            {NATURAL_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ color: "#475569", fontWeight: 600 }}>Compile to:</span>
          <select
            aria-label="Target programming language"
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            style={{
              padding: "5px 8px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: 12,
              background: "#fff",
            }}
          >
            {CODE_LANGUAGES.map((lang) => (
              <option key={lang.id} value={lang.id}>
                {lang.label}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ color: "#475569", fontWeight: 600 }}>GitHub:</span>
          <input
            type="text"
            value={githubRepo}
            onChange={(e) => setGithubRepo(e.target.value)}
            placeholder="github.com/you/repo (optional)"
            style={{
              padding: "5px 10px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: 12.5,
              width: 220,
            }}
          />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ color: "#475569", fontWeight: 600 }}>Domain:</span>
          <input
            type="text"
            value={customDomain}
            onChange={(e) => setCustomDomain(e.target.value)}
            placeholder="yourapp.com (optional)"
            style={{
              padding: "5px 10px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: 12.5,
              width: 170,
            }}
          />
        </label>
        <button
          type="button"
          onClick={handleCopyGithubSteps}
          style={{
            padding: "5px 12px",
            borderRadius: 8,
            border: "1px solid #bfdbfe",
            background: "#eff6ff",
            color: "#1d4ed8",
            fontWeight: 600,
            fontSize: 12,
            cursor: "pointer",
          }}
        >
          {copiedDeploy ? "✓ GitHub Deploy Copied" : "Copy GitHub Deploy"}
        </button>

        {savedApps.length > 0 ? (
          <select
            aria-label="Load saved app"
            defaultValue=""
            onChange={(e) => {
              const found = savedApps.find((a) => a.slug === e.target.value);
              if (found) {
                setAppName(found.appName);
                setEnglishPrompt(found.languageInput);
                setGithubRepo(found.githubRepo);
                setCustomDomain(found.customDomain);
                setCode(found.code);
              }
            }}
            style={{
              padding: "5px 10px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: 12,
              background: "#fff",
            }}
          >
            <option value="">Saved apps ({savedApps.length})</option>
            {savedApps.map((a) => (
              <option key={a.slug} value={a.slug}>
                {a.appName}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {/* Main Split Workspace */}
      <div
        style={{
          flex: 1,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
          gap: 16,
          padding: 16,
          minHeight: 0,
        }}
      >
        {/* Left Pane: Natural Language OR Real Code */}
        <section
          style={{
            background: "#fff",
            border: "1px solid #e2e8f0",
            borderRadius: 18,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            boxShadow: "0 14px 34px rgba(15,23,42,0.06)",
            minHeight: 540,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "10px 14px",
              borderBottom: "1px solid #e2e8f0",
              background: "#f8fafc",
            }}
          >
            <div style={{ display: "inline-flex", background: "#e2e8f0", borderRadius: 999, padding: 3 }}>
              <button
                type="button"
                onClick={() => setEditorMode("english")}
                style={{
                  padding: "5px 12px",
                  borderRadius: 999,
                  border: "none",
                  background: editorMode === "english" ? "#fff" : "transparent",
                  fontWeight: 700,
                  fontSize: 12,
                  color: "#0f172a",
                  cursor: "pointer",
                }}
              >
                English / Any Language
              </button>
              <button
                type="button"
                onClick={() => setEditorMode("code")}
                style={{
                  padding: "5px 12px",
                  borderRadius: 999,
                  border: "none",
                  background: editorMode === "code" ? "#fff" : "transparent",
                  fontWeight: 700,
                  fontSize: 12,
                  color: "#0f172a",
                  cursor: "pointer",
                }}
              >
                Real HTML/CSS/JS
              </button>
            </div>

            {editorMode === "code" ? (
              <button
                type="button"
                onClick={handleCopyCode}
                style={{
                  padding: "5px 10px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {copiedCode ? "✓ Copied" : "Copy Code"}
              </button>
            ) : null}
          </div>

          {editorMode === "english" ? (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: 14, gap: 12 }}>
              <div style={{ fontSize: 13, color: "#475569" }}>
                Describe what you want to build in plain English, Hindi, Spanish, French — any language. We compile it into real, editable code.
              </div>
              <textarea
                value={englishPrompt}
                onChange={(e) => setEnglishPrompt(e.target.value)}
                placeholder="Write your app or website in plain English..."
                style={{
                  flex: 1,
                  minHeight: 320,
                  padding: 14,
                  borderRadius: 12,
                  border: "1px solid #cbd5e1",
                  fontSize: 14.5,
                  lineHeight: 1.65,
                  resize: "vertical",
                  fontFamily: "inherit",
                  color: "#0f172a",
                  outline: "none",
                }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontSize: 12, color: "#64748b" }}>
                  {statusMsg || (user ? "Connected to Learning Allied AI compiler." : "Guest mode — live local compiler ready.")}
                </span>
                <button
                  type="button"
                  disabled={compiling}
                  onClick={() => void handleCompile()}
                  style={{
                    padding: "10px 22px",
                    borderRadius: 999,
                    border: "none",
                    background: "#2563eb",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: 14,
                    cursor: compiling ? "wait" : "pointer",
                    boxShadow: "0 10px 24px rgba(37,99,235,0.28)",
                  }}
                >
                  {compiling ? "Compiling…" : "Compile to Live App →"}
                </button>
              </div>
            </div>
          ) : (
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              style={{
                flex: 1,
                padding: 14,
                border: "none",
                background: "#0f172a",
                color: "#e2e8f0",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                fontSize: 12.5,
                lineHeight: 1.55,
                resize: "none",
                outline: "none",
              }}
            />
          )}
        </section>

        {/* Right Pane: Live Browser Preview */}
        <section
          style={{
            background: "#fff",
            border: "1px solid #e2e8f0",
            borderRadius: 18,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            boxShadow: "0 14px 34px rgba(15,23,42,0.06)",
            minHeight: 540,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              padding: "10px 14px",
              borderBottom: "1px solid #e2e8f0",
              background: "#f8fafc",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#ef4444" }} />
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#f59e0b" }} />
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#10b981" }} />
              <span
                style={{
                  marginLeft: 8,
                  fontSize: 12,
                  color: "#475569",
                  background: "#fff",
                  border: "1px solid #e2e8f0",
                  padding: "3px 10px",
                  borderRadius: 999,
                }}
              >
                {liveDomainPreview}
              </span>
            </div>
            <div style={{ display: "inline-flex", background: "#e2e8f0", borderRadius: 999, padding: 2 }}>
              <button
                type="button"
                onClick={() => setViewport("desktop")}
                style={{
                  padding: "3px 10px",
                  borderRadius: 999,
                  border: "none",
                  background: viewport === "desktop" ? "#fff" : "transparent",
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setViewport("mobile")}
                style={{
                  padding: "3px 10px",
                  borderRadius: 999,
                  border: "none",
                  background: viewport === "mobile" ? "#fff" : "transparent",
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Mobile
              </button>
            </div>
          </div>

          <div
            style={{
              flex: 1,
              background: targetLang === "html" ? "#f1f5f9" : "#0b1120",
              display: "flex",
              justifyContent: "center",
              padding: viewport === "mobile" && targetLang === "html" ? 16 : 0,
            }}
          >
            {targetLang === "html" ? (
              <iframe
                title="Live App Preview"
                sandbox="allow-scripts allow-forms"
                srcDoc={code}
                style={{
                  width: viewport === "mobile" ? 390 : "100%",
                  height: "100%",
                  minHeight: 490,
                  border: viewport === "mobile" ? "1px solid #cbd5e1" : "none",
                  borderRadius: viewport === "mobile" ? 20 : 0,
                  background: "#fff",
                }}
              />
            ) : (
              <pre
                style={{
                  margin: 0,
                  padding: 18,
                  width: "100%",
                  minHeight: 490,
                  overflow: "auto",
                  color: "#e2e8f0",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  fontSize: 12.5,
                  lineHeight: 1.6,
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                }}
              >
                {code}
              </pre>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
