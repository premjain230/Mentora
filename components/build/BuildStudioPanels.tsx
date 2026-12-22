"use client";

import React, { useState } from "react";
import Link from "next/link";
import type {
  BuildDeployment,
  BuildEnvVar,
  BuildIssue,
  BuildProject,
  BuildTab,
} from "./build-types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function fmtTime(iso?: string): string {
  if (!iso) return "just now";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

function fmtRel(iso?: string): string {
  if (!iso) return "just now";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "just now";
  if (typeof window === "undefined") {
    return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  }
  const ms = Date.now() - d.getTime();
  if (ms < 60_000) return "just now";
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

export function OverviewPanel({
  project,
  liveUrl,
  publishedUrl,
  creditsUsd,
  projectCount,
  maxProjects,
  onPublish,
  publishing,
  onSwitchTab,
}: {
  project: BuildProject;
  liveUrl: string;
  publishedUrl: string | null;
  creditsUsd: number | null;
  projectCount: number;
  maxProjects: number;
  onPublish: () => void;
  publishing: boolean;
  onSwitchTab: (tab: BuildTab) => void;
}) {
  const latestCommit = project.commits[0];
  const latestDep = project.deployments[0];
  const openIssues = project.issues.filter((i) => i.status === "open").length;
  const htmlCode = project.files.find((f) => f.path.endsWith(".html"))?.content || "";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Production Deployment Card — exact Vercel Overview layout */}
      <div className="vc-card">
        <div className="vc-card-head">
          <span style={{ fontSize: 13.5, fontWeight: 600 }}>Production Deployment</span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="vc-btn vc-btn-ghost" onClick={() => onSwitchTab("code")}>
              Edit Code
            </button>
            <button type="button" className="vc-btn vc-btn-ghost" onClick={() => onSwitchTab("deployments")}>
              History
            </button>
            {publishedUrl ? (
              <Link href={publishedUrl} target="_blank" rel="noopener noreferrer" className="vc-btn vc-btn-white">
                Visit
              </Link>
            ) : (
              <button type="button" className="vc-btn vc-btn-white" disabled={publishing} onClick={onPublish}>
                {publishing ? "Deploying…" : "Deploy"}
              </button>
            )}
          </div>
        </div>

        <div className="vc-overview-grid">
          {/* Live Thumbnail Preview */}
          <div className="vc-preview-thumb">
            {htmlCode ? (
              <iframe
                title={`${project.appName} preview`}
                sandbox="allow-scripts"
                srcDoc={htmlCode}
                style={{ width: "200%", height: "200%", border: "none", transform: "scale(0.5)", transformOrigin: "0 0", pointerEvents: "none", background: "#fff" }}
              />
            ) : (
              <div style={{ display: "grid", placeItems: "center", height: "100%", color: "#71717a", fontSize: 12 }}>
                No HTML preview yet
              </div>
            )}
          </div>

          {/* Right Metadata */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 13 }}>
            <div>
              <div className="vc-meta-label">Deployment</div>
              <div style={{ fontWeight: 600, color: "#ededed", wordBreak: "break-all" }}>{liveUrl}</div>
            </div>

            <div>
              <div className="vc-meta-label">Domain</div>
              <div style={{ color: "#ededed" }}>
                {project.customDomain.trim() || `learningallied.world/apps/${project.slug}`}
              </div>
            </div>

            <div style={{ display: "flex", gap: 28, flexWrap: "wrap" }}>
              <div>
                <div className="vc-meta-label">Status</div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: publishedUrl ? "#10b981" : "#3b82f6" }} />
                  {publishedUrl ? "Ready" : "Draft"}
                </div>
              </div>
              <div>
                <div className="vc-meta-label">Created</div>
                <div style={{ color: "#d4d4d8" }}>
                  {latestDep ? fmtRel(latestDep.createdAt) : "Not deployed yet"}
                </div>
              </div>
            </div>

            <div>
              <div className="vc-meta-label">Source</div>
              <div style={{ color: "#d4d4d8", fontSize: 12.5 }}>
                <span style={{ color: "#a1a1aa" }}>Branch:</span> {project.activeBranch}
                {latestCommit ? (
                  <>
                    {" · "}
                    <code style={{ color: "#ededed" }}>{latestCommit.sha}</code>{" "}
                    <span style={{ color: "#a1a1aa" }}>{latestCommit.message}</span>
                  </>
                ) : null}
              </div>
              {project.githubRepo ? (
                <div style={{ fontSize: 12, color: "#71717a", marginTop: 2 }}>GitHub: {project.githubRepo}</div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Real-Only Stats Grid (Zero Fake Data) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
        <div className="vc-card vc-pad">
          <div className="vc-meta-label">Repository</div>
          <div className="vc-stat">{project.files.length} files</div>
          <div className="vc-sub">
            {project.commits.length} commit{project.commits.length === 1 ? "" : "s"} · {project.branches.length} branch{project.branches.length === 1 ? "" : "es"}
          </div>
        </div>
        <div className="vc-card vc-pad">
          <div className="vc-meta-label">Deployments</div>
          <div className="vc-stat">{project.deployments.length}</div>
          <div className="vc-sub">
            {project.buildsCount} build{project.buildsCount === 1 ? "" : "s"} · {openIssues} open issue{openIssues === 1 ? "" : "s"}
          </div>
        </div>
        <div className="vc-card vc-pad">
          <div className="vc-meta-label">Projects Limit</div>
          <div className="vc-stat">
            {projectCount} / {maxProjects}
          </div>
          <div className="vc-sub">Maximum {maxProjects} projects per account</div>
        </div>
        <div className="vc-card vc-pad">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="vc-meta-label">AI Credits (Shared)</span>
            <Link href="/usage" style={{ fontSize: 11.5, color: "#a1a1aa", textDecoration: "none" }}>
              Usage →
            </Link>
          </div>
          <div className="vc-stat">
            {creditsUsd !== null ? `$${creditsUsd.toFixed(2)}` : "—"}
          </div>
          <div className="vc-sub">Uses your main account credit balance</div>
        </div>
      </div>
    </div>
  );
}

export function DeploymentsPanel({
  deployments,
  onRedeploy,
  publishing,
}: {
  deployments: BuildDeployment[];
  onRedeploy: () => void;
  publishing: boolean;
}) {
  const [envFilter, setEnvFilter] = useState<"all" | "Production" | "Preview">("all");
  const filtered = deployments.filter((d) => (envFilter === "all" ? true : d.environment === envFilter));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <h1 className="vc-page-title">Deployments</h1>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select className="vc-input" value={envFilter} onChange={(e) => setEnvFilter(e.target.value as any)}>
            <option value="all">Environment: All</option>
            <option value="Production">Production</option>
            <option value="Preview">Preview</option>
          </select>
          <button type="button" className="vc-btn vc-btn-white" disabled={publishing} onClick={onRedeploy}>
            {publishing ? "Deploying…" : "New Deployment"}
          </button>
        </div>
      </div>

      <div className="vc-list">
        {filtered.length === 0 ? (
          <div className="vc-empty">No deployments recorded yet. Publish your app live to create your first deployment.</div>
        ) : (
          filtered.map((dep) => (
            <div key={dep.id} className="vc-row">
              <div style={{ flex: "1 1 260px", minWidth: 0, fontWeight: 500, fontSize: 13.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {dep.message}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, width: 120, fontSize: 12.5 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: dep.status === "Ready" ? "#10b981" : dep.status === "Error" ? "#ef4444" : "#f59e0b" }} />
                <span>{dep.status}</span>
                <span style={{ color: "#71717a" }}>{(dep.durationMs / 1000).toFixed(1)}s</span>
              </div>
              <span className={dep.environment === "Production" ? "vc-badge-blue" : "vc-badge"}>{dep.environment}</span>
              <code style={{ fontSize: 12, color: "#a1a1aa", width: 70 }}>{dep.commitSha}</code>
              <span style={{ fontSize: 12, color: "#a1a1aa", width: 70 }}>{dep.branch}</span>
              <span style={{ fontSize: 12, color: "#71717a", width: 72, textAlign: "right" }}>{fmtRel(dep.createdAt)}</span>
              <Link href={dep.url} target="_blank" rel="noopener noreferrer" className="vc-btn vc-btn-ghost" style={{ padding: "4px 10px" }}>
                Visit ↗
              </Link>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function EnvVarsPanel({
  envVars,
  onAddEnv,
  onDeleteEnv,
}: {
  envVars: BuildEnvVar[];
  onAddEnv: (key: string, value: string, scope: BuildEnvVar["scope"]) => void;
  onDeleteEnv: (id: string) => void;
}) {
  const [key, setKey] = useState("");
  const [val, setVal] = useState("");
  const [scope, setScope] = useState<BuildEnvVar["scope"]>("Production");
  const [search, setSearch] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | BuildEnvVar["scope"]>("all");
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const visible = envVars.filter((e) => {
    if (scopeFilter !== "all" && e.scope !== scopeFilter) return false;
    if (search.trim() && !e.key.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  const copyDotEnv = async () => {
    try {
      await navigator.clipboard.writeText(envVars.map((e) => `${e.key}=${e.value}`).join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 className="vc-page-title">Environment Variables</h1>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "#71717a" }}>
            Store API keys, tokens, and config securely for this project.
          </p>
        </div>
        {envVars.length > 0 ? (
          <button type="button" className="vc-btn vc-btn-ghost" onClick={copyDotEnv}>
            {copied ? "✓ Copied .env" : "Copy .env"}
          </button>
        ) : null}
      </div>

      {/* Add Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const cleanKey = key.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_");
          if (!cleanKey) return;
          onAddEnv(cleanKey, val, scope);
          setKey("");
          setVal("");
        }}
        className="vc-card vc-pad"
        style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
      >
        <input className="vc-input" style={{ flex: "1 1 180px" }} placeholder="VARIABLE_NAME" value={key} onChange={(e) => setKey(e.target.value)} />
        <input className="vc-input" style={{ flex: "1 1 220px" }} placeholder="Value" value={val} onChange={(e) => setVal(e.target.value)} />
        <select className="vc-input" value={scope} onChange={(e) => setScope(e.target.value as BuildEnvVar["scope"])}>
          <option value="Production">Production</option>
          <option value="Preview">Preview</option>
          <option value="Development">Development</option>
        </select>
        <button type="submit" className="vc-btn vc-btn-white">
          Add Environment Variable
        </button>
      </form>

      {/* Search & Filter Bar matching Vercel */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input className="vc-input" style={{ flex: "1 1 240px" }} placeholder="Search variables..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="vc-input" value={scopeFilter} onChange={(e) => setScopeFilter(e.target.value as any)}>
          <option value="all">All Environments</option>
          <option value="Production">Production</option>
          <option value="Preview">Preview</option>
          <option value="Development">Development</option>
        </select>
      </div>

      {/* Variable Rows */}
      <div className="vc-list">
        {visible.length === 0 ? (
          <div className="vc-empty">No environment variables configured yet.</div>
        ) : (
          visible.map((env) => (
            <div key={env.id} className="vc-row">
              <div style={{ display: "flex", alignItems: "center", gap: 10, flex: "1 1 240px" }}>
                <span style={{ color: "#71717a", fontSize: 13 }}>🔒</span>
                <code style={{ fontWeight: 600, fontSize: 13, color: "#ededed" }}>{env.key}</code>
              </div>
              <code style={{ fontSize: 12, color: "#71717a", flex: "1 1 160px" }}>
                {revealed[env.id] ? env.value : "••••••••••••"}
              </code>
              <span style={{ fontSize: 12.5, color: "#a1a1aa", width: 120 }}>{env.scope}</span>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" className="vc-btn vc-btn-ghost" style={{ padding: "4px 10px" }} onClick={() => setRevealed((r) => ({ ...r, [env.id]: !r[env.id] }))}>
                  {revealed[env.id] ? "Hide" : "Show"}
                </button>
                <button type="button" className="vc-btn vc-btn-danger" style={{ padding: "4px 10px" }} onClick={() => onDeleteEnv(env.id)}>
                  Remove
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function IssuesPanel({
  issues,
  onAddIssue,
  onToggleIssue,
  onDeleteIssue,
}: {
  issues: BuildIssue[];
  onAddIssue: (title: string, description: string, label: BuildIssue["label"]) => void;
  onToggleIssue: (id: string) => void;
  onDeleteIssue: (id: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [label, setLabel] = useState<BuildIssue["label"]>("task");
  const [filter, setFilter] = useState<"open" | "closed" | "all">("open");
  const visible = issues.filter((i) => (filter === "all" ? true : i.status === filter));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <h1 className="vc-page-title">Issues</h1>
        <select className="vc-input" value={filter} onChange={(e) => setFilter(e.target.value as any)}>
          <option value="open">Open</option>
          <option value="closed">Closed</option>
          <option value="all">All</option>
        </select>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          onAddIssue(title.trim(), "", label);
          setTitle("");
        }}
        className="vc-card vc-pad"
        style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
      >
        <input className="vc-input" style={{ flex: "1 1 240px" }} placeholder="New issue title..." value={title} onChange={(e) => setTitle(e.target.value)} />
        <select className="vc-input" value={label} onChange={(e) => setLabel(e.target.value as any)}>
          <option value="task">task</option>
          <option value="bug">bug</option>
          <option value="enhancement">enhancement</option>
        </select>
        <button type="submit" className="vc-btn vc-btn-white">Open Issue</button>
      </form>

      <div className="vc-list">
        {visible.length === 0 ? (
          <div className="vc-empty">No {filter === "all" ? "" : filter} issues.</div>
        ) : (
          visible.map((issue) => (
            <div key={issue.id} className="vc-row">
              <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1 }}>
                <span style={{ color: issue.status === "open" ? "#10b981" : "#a855f7", fontWeight: 800 }}>
                  {issue.status === "open" ? "●" : "✓"}
                </span>
                <span style={{ fontWeight: 500, fontSize: 13.5, textDecoration: issue.status === "closed" ? "line-through" : "none" }}>
                  {issue.title}
                </span>
                <span className="vc-badge">{issue.label}</span>
                <span style={{ fontSize: 12, color: "#71717a" }}>#{issue.number} · {fmtTime(issue.createdAt)}</span>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" className="vc-btn vc-btn-ghost" style={{ padding: "4px 10px" }} onClick={() => onToggleIssue(issue.id)}>
                  {issue.status === "open" ? "Close" : "Reopen"}
                </button>
                <button type="button" className="vc-btn vc-btn-danger" style={{ padding: "4px 10px" }} onClick={() => onDeleteIssue(issue.id)}>
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function AnalyticsPanel({ project }: { project: BuildProject }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <h1 className="vc-page-title">Analytics</h1>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: "#71717a" }}>
          Real, verified project metrics only — no estimated or simulated traffic.
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
        <div className="vc-card vc-pad">
          <div className="vc-meta-label">Recorded Deployments</div>
          <div className="vc-stat">{project.deployments.length}</div>
          <div className="vc-sub">Real publishes to /apps/{project.slug}</div>
        </div>
        <div className="vc-card vc-pad">
          <div className="vc-meta-label">Builds Run</div>
          <div className="vc-stat">{project.buildsCount}</div>
          <div className="vc-sub">Real compiles executed in studio</div>
        </div>
        <div className="vc-card vc-pad">
          <div className="vc-meta-label">Commits Saved</div>
          <div className="vc-stat">{project.commits.length}</div>
          <div className="vc-sub">Across {project.branches.length} branch{project.branches.length === 1 ? "" : "es"}</div>
        </div>
        <div className="vc-card vc-pad">
          <div className="vc-meta-label">Tracked Views</div>
          <div className="vc-stat">{project.views}</div>
          <div className="vc-sub">Recorded in this workspace</div>
        </div>
      </div>

      {project.deployments.length === 0 ? (
        <div className="vc-card vc-empty">
          No live deployment analytics yet. Publish your app live to start tracking real deployment history and duration.
        </div>
      ) : (
        <div className="vc-card vc-pad">
          <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 10 }}>Recent Real Build Durations</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {project.deployments.slice(0, 6).map((d) => (
              <div key={d.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "#a1a1aa", borderBottom: "1px solid #1a1a1a", paddingBottom: 6 }}>
                <span><code>{d.commitSha}</code> · {d.branch}</span>
                <span style={{ color: "#ededed", fontWeight: 600 }}>{(d.durationMs / 1000).toFixed(2)}s</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function DomainsSettingsPanel({
  project,
  onUpdateMeta,
  onCopyGithubSteps,
  copiedDeploy,
  onDeleteProject,
}: {
  project: BuildProject;
  onUpdateMeta: (
    patch: Partial<
      Pick<
        BuildProject,
        "appName" | "description" | "githubRepo" | "customDomain" | "searchable" | "isPublic" | "seoDescription"
      >
    >
  ) => void;
  onCopyGithubSteps: () => void;
  copiedDeploy: boolean;
  onDeleteProject: () => void;
}) {
  const handleDownloadProject = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.slug || project.appName}.project.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h1 className="vc-page-title">Domains &amp; Settings</h1>

      <div className="vc-card vc-pad" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, color: "#a1a1aa" }}>
            Project Name
            <input className="vc-input" value={project.appName} onChange={(e) => onUpdateMeta({ appName: e.target.value })} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, color: "#a1a1aa" }}>
            GitHub Repository URL
            <input className="vc-input" placeholder="https://github.com/you/repo" value={project.githubRepo} onChange={(e) => onUpdateMeta({ githubRepo: e.target.value })} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, color: "#a1a1aa" }}>
            Custom Domain
            <input className="vc-input" placeholder="yourapp.com" value={project.customDomain} onChange={(e) => onUpdateMeta({ customDomain: e.target.value })} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, color: "#a1a1aa" }}>
            SEO Search Description
            <input className="vc-input" placeholder="Shown on Google & search engines" value={project.seoDescription || ""} onChange={(e) => onUpdateMeta({ seoDescription: e.target.value })} />
          </label>
        </div>

        {/* Search Indexing & Access Controls */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: 12, borderRadius: 10, background: "#050505", border: "1px solid #222", fontSize: 13 }}>
          <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, cursor: "pointer" }}>
            <div>
              <strong style={{ color: "#ededed", display: "block" }}>Allow Search Engines (SEO Indexing)</strong>
              <span style={{ fontSize: 12, color: "#71717a" }}>
                On by default — your published site automatically transfers to search engines unless you turn this off.
              </span>
            </div>
            <input
              type="checkbox"
              checked={project.searchable !== false}
              onChange={(e) => onUpdateMeta({ searchable: e.target.checked })}
            />
          </label>
          <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, cursor: "pointer", borderTop: "1px solid #1a1a1a", paddingTop: 10 }}>
            <div>
              <strong style={{ color: "#ededed", display: "block" }}>Public Website Access</strong>
              <span style={{ fontSize: 12, color: "#71717a" }}>
                Turn off to hide this published app from visitors.
              </span>
            </div>
            <input
              type="checkbox"
              checked={project.isPublic !== false}
              onChange={(e) => onUpdateMeta({ isPublic: e.target.checked })}
            />
          </label>
        </div>

        <div style={{ padding: 12, borderRadius: 10, background: "#050505", border: "1px solid #222", fontSize: 12.5, color: "#a1a1aa" }}>
          <strong style={{ color: "#ededed", display: "block", marginBottom: 6 }}>DNS Configuration &amp; Full Export</strong>
          <div>• Root (<code>@</code>): <code>A</code> → <code>76.76.21.21</code></div>
          <div>• Subdomain (<code>www</code>): <code>CNAME</code> → <code>cname.vercel-dns.com</code></div>
          <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="vc-btn vc-btn-ghost" onClick={onCopyGithubSteps}>
              {copiedDeploy ? "✓ Copied Git Push Commands" : "Copy GitHub Push Commands"}
            </button>
            <button type="button" className="vc-btn vc-btn-ghost" onClick={handleDownloadProject}>
              Export Full Project (.json)
            </button>
          </div>
        </div>
      </div>

      <div className="vc-card vc-pad" style={{ borderColor: "#450a0a", background: "#120404" }}>
        <h3 style={{ margin: "0 0 6px", fontSize: 14.5, fontWeight: 700, color: "#fca5a5" }}>Danger Zone</h3>
        <p style={{ margin: "0 0 12px", fontSize: 13, color: "#a1a1aa" }}>
          Delete this project from Build Studio to free up a slot (limit: 4 projects).
        </p>
        <button type="button" className="vc-btn vc-btn-danger" onClick={onDeleteProject}>
          Delete Project
        </button>
      </div>
    </div>
  );
}
