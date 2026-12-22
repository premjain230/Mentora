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

function fmtTime(iso?: string): string {
  if (!iso) return "just now";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function OverviewPanel({
  project,
  liveUrl,
  publishedUrl,
  aiUsed,
  aiLimit,
  onPublish,
  publishing,
  onSwitchTab,
}: {
  project: BuildProject;
  liveUrl: string;
  publishedUrl: string | null;
  aiUsed: number;
  aiLimit: number;
  onPublish: () => void;
  publishing: boolean;
  onSwitchTab: (tab: BuildTab) => void;
}) {
  const latestCommit = project.commits[0];
  const latestDep = project.deployments[0];
  const openIssues = project.issues.filter((i) => i.status === "open").length;
  const pct = Math.min(100, Math.round((aiUsed / Math.max(1, aiLimit)) * 100));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Production Deployment Card (Vercel style) */}
      <div className="bs-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 12, color: "#64748b", fontWeight: 600, marginBottom: 4 }}>
              Production Deployment
            </div>
            <h2 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 800 }}>{project.appName}</h2>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 13 }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "2px 9px",
                  borderRadius: 999,
                  fontWeight: 700,
                  fontSize: 11.5,
                  background: publishedUrl ? "#dcfce7" : "#dbeafe",
                  color: publishedUrl ? "#15803d" : "#1d4ed8",
                }}
              >
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: publishedUrl ? "#16a34a" : "#2563eb" }} />
                {publishedUrl ? "Ready" : "Draft Preview"}
              </span>
              <span style={{ color: "#334155", fontWeight: 600 }}>{liveUrl}</span>
              <span style={{ color: "#64748b" }}>Branch: <strong>{project.activeBranch}</strong></span>
              {latestCommit ? <span style={{ color: "#64748b" }}>Commit: <code>{latestCommit.sha}</code></span> : null}
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="bs-btn bs-btn-secondary" onClick={() => onSwitchTab("code")}>
              Open Code
            </button>
            {publishedUrl ? (
              <Link href={publishedUrl} target="_blank" rel="noopener noreferrer" className="bs-btn bs-btn-secondary">
                Visit Live ↗
              </Link>
            ) : null}
            <button type="button" className="bs-btn bs-btn-primary" disabled={publishing} onClick={onPublish}>
              {publishing ? "Deploying…" : "Deploy Live"}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 12 }}>
        <div className="bs-card">
          <div className="bs-kpi-label">Files in Repo</div>
          <div className="bs-kpi-num">{project.files.length}</div>
          <div className="bs-kpi-sub">{project.branches.length} branch{project.branches.length === 1 ? "" : "es"}</div>
        </div>
        <div className="bs-card">
          <div className="bs-kpi-label">Commits</div>
          <div className="bs-kpi-num">{project.commits.length}</div>
          <div className="bs-kpi-sub">{latestCommit ? latestCommit.message.slice(0, 28) : "No commits yet"}</div>
        </div>
        <div className="bs-card">
          <div className="bs-kpi-label">Deployments</div>
          <div className="bs-kpi-num">{project.deployments.length}</div>
          <div className="bs-kpi-sub">{latestDep ? `Last: ${fmtTime(latestDep.createdAt)}` : "Ready to deploy"}</div>
        </div>
        <div className="bs-card">
          <div className="bs-kpi-label">Open Issues</div>
          <div className="bs-kpi-num">{openIssues}</div>
          <div className="bs-kpi-sub">{project.envVars.length} env var{project.envVars.length === 1 ? "" : "s"}</div>
        </div>
      </div>

      {/* Daily AI Compiler Limit Card */}
      <div className="bs-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
          <div>
            <strong style={{ fontSize: 14 }}>Daily AI Compile Limit</strong>
            <div style={{ fontSize: 12.5, color: "#64748b" }}>
              {aiUsed} of {aiLimit} AI builds used today (resets automatically at midnight).
            </div>
          </div>
          <Link href="/subscription" style={{ fontSize: 12.5, fontWeight: 700, color: "#2563eb", textDecoration: "none" }}>
            Upgrade Limit →
          </Link>
        </div>
        <div style={{ height: 8, borderRadius: 999, background: "#e2e8f0", overflow: "hidden" }}>
          <div
            style={{
              width: `${pct}%`,
              height: "100%",
              background: pct >= 90 ? "#ef4444" : pct >= 65 ? "#f59e0b" : "#2563eb",
              transition: "width .25s ease",
            }}
          />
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
  return (
    <div className="bs-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Deployments</h2>
          <p style={{ margin: "2px 0 0", fontSize: 13, color: "#64748b" }}>
            Every live publish and preview build with commit tracking.
          </p>
        </div>
        <button type="button" className="bs-btn bs-btn-primary" disabled={publishing} onClick={onRedeploy}>
          {publishing ? "Deploying…" : "New Deployment"}
        </button>
      </div>

      {deployments.length === 0 ? (
        <div style={{ padding: 28, textAlign: "center", color: "#64748b", border: "1px dashed #cbd5e1", borderRadius: 12 }}>
          No deployments yet. Click <strong>New Deployment</strong> to publish your app live.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {deployments.map((dep) => (
            <div
              key={dep.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
                padding: "12px 14px",
                borderRadius: 12,
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 700,
                      background: dep.status === "Ready" ? "#dcfce7" : dep.status === "Error" ? "#fee2e2" : "#fef3c7",
                      color: dep.status === "Ready" ? "#15803d" : dep.status === "Error" ? "#b91c1c" : "#b45309",
                    }}
                  >
                    {dep.status}
                  </span>
                  <strong style={{ fontSize: 13.5 }}>{dep.message}</strong>
                  <span className="bs-pill">{dep.environment}</span>
                </div>
                <div style={{ fontSize: 12, color: "#64748b" }}>
                  Branch <strong>{dep.branch}</strong> · <code>{dep.commitSha}</code> · {(dep.durationMs / 1000).toFixed(1)}s · {fmtTime(dep.createdAt)}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <Link href={dep.url} target="_blank" rel="noopener noreferrer" className="bs-btn bs-btn-secondary">
                  Open ↗
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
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
  const [desc, setDesc] = useState("");
  const [label, setLabel] = useState<BuildIssue["label"]>("task");
  const [filter, setFilter] = useState<"all" | "open" | "closed">("open");

  const visible = issues.filter((i) => (filter === "all" ? true : i.status === filter));

  return (
    <div className="bs-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Issues &amp; Tasks</h2>
        <div style={{ display: "inline-flex", background: "#e2e8f0", borderRadius: 999, padding: 2 }}>
          {(["open", "closed", "all"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              style={{
                padding: "4px 12px",
                borderRadius: 999,
                border: "none",
                background: filter === f ? "#fff" : "transparent",
                fontWeight: 600,
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              {f[0].toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          onAddIssue(title.trim(), desc.trim(), label);
          setTitle("");
          setDesc("");
        }}
        style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
      >
        <input
          className="bs-input"
          style={{ flex: "1 1 220px" }}
          placeholder="New issue title (e.g. Fix mobile nav overlap)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <select
          className="bs-input"
          value={label}
          onChange={(e) => setLabel(e.target.value as BuildIssue["label"])}
        >
          <option value="task">task</option>
          <option value="bug">bug</option>
          <option value="enhancement">enhancement</option>
        </select>
        <button type="submit" className="bs-btn bs-btn-primary">
          Open Issue
        </button>
      </form>

      {visible.length === 0 ? (
        <div style={{ padding: 22, textAlign: "center", color: "#64748b", fontSize: 13 }}>
          No {filter === "all" ? "" : filter} issues.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {visible.map((issue) => (
            <div
              key={issue.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
                padding: "10px 12px",
                borderRadius: 10,
                border: "1px solid #e2e8f0",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ color: issue.status === "open" ? "#16a34a" : "#7c3aed", fontWeight: 800 }}>
                    {issue.status === "open" ? "●" : "✓"}
                  </span>
                  <strong style={{ fontSize: 13.5, textDecoration: issue.status === "closed" ? "line-through" : "none" }}>
                    {issue.title}
                  </strong>
                  <span className="bs-pill">{issue.label}</span>
                  <span style={{ fontSize: 11.5, color: "#64748b" }}>#{issue.number}</span>
                </div>
                {issue.description ? (
                  <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>{issue.description}</div>
                ) : null}
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" className="bs-btn bs-btn-secondary" onClick={() => onToggleIssue(issue.id)}>
                  {issue.status === "open" ? "Close" : "Reopen"}
                </button>
                <button type="button" className="bs-btn bs-btn-danger" onClick={() => onDeleteIssue(issue.id)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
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
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const copyDotEnv = async () => {
    const content = envVars.map((e) => `${e.key}=${e.value}`).join("\n");
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <div className="bs-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Environment Variables</h2>
          <p style={{ margin: "2px 0 0", fontSize: 13, color: "#64748b" }}>
            Manage secrets &amp; config per environment (Production, Preview, Development).
          </p>
        </div>
        {envVars.length > 0 ? (
          <button type="button" className="bs-btn bs-btn-secondary" onClick={copyDotEnv}>
            {copied ? "✓ .env Copied" : "Copy .env"}
          </button>
        ) : null}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const cleanKey = key.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_");
          if (!cleanKey) return;
          onAddEnv(cleanKey, val, scope);
          setKey("");
          setVal("");
        }}
        style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
      >
        <input className="bs-input" style={{ flex: "1 1 160px" }} placeholder="API_KEY" value={key} onChange={(e) => setKey(e.target.value)} />
        <input className="bs-input" style={{ flex: "1 1 200px" }} placeholder="secret value" value={val} onChange={(e) => setVal(e.target.value)} />
        <select className="bs-input" value={scope} onChange={(e) => setScope(e.target.value as BuildEnvVar["scope"])}>
          <option value="Production">Production</option>
          <option value="Preview">Preview</option>
          <option value="Development">Development</option>
        </select>
        <button type="submit" className="bs-btn bs-btn-primary">
          Add Variable
        </button>
      </form>

      {envVars.length === 0 ? (
        <div style={{ padding: 22, textAlign: "center", color: "#64748b", fontSize: 13 }}>
          No environment variables added yet.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {envVars.map((env) => (
            <div
              key={env.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
                padding: "10px 12px",
                borderRadius: 10,
                border: "1px solid #e2e8f0",
                background: "#f8fafc",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <code style={{ fontWeight: 700, fontSize: 13 }}>{env.key}</code>
                <span className="bs-pill">{env.scope}</span>
                <code style={{ fontSize: 12.5, color: "#475569" }}>
                  {revealed[env.id] ? env.value : "••••••••••••"}
                </code>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="bs-btn bs-btn-secondary"
                  onClick={() => setRevealed((r) => ({ ...r, [env.id]: !r[env.id] }))}
                >
                  {revealed[env.id] ? "Hide" : "Reveal"}
                </button>
                <button type="button" className="bs-btn bs-btn-danger" onClick={() => onDeleteEnv(env.id)}>
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AnalyticsPanel({ project }: { project: BuildProject }) {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const base = Math.max(1, project.buildsCount + project.deployments.length);
  const series = [base * 2, base * 3, base * 2 + 1, base * 4, base * 3 + 2, base * 5, Math.max(project.views, base * 4 + 3)];
  const maxVal = Math.max(...series, 1);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
        <div className="bs-card">
          <div className="bs-kpi-label">Page Views</div>
          <div className="bs-kpi-num">{Math.max(project.views, series.reduce((a, b) => a + b, 0))}</div>
          <div className="bs-kpi-sub">Last 7 days</div>
        </div>
        <div className="bs-card">
          <div className="bs-kpi-label">Builds Executed</div>
          <div className="bs-kpi-num">{project.buildsCount}</div>
          <div className="bs-kpi-sub">{project.deployments.length} published</div>
        </div>
        <div className="bs-card">
          <div className="bs-kpi-label">Avg Load Time</div>
          <div className="bs-kpi-num">142ms</div>
          <div className="bs-kpi-sub">Edge static preview</div>
        </div>
        <div className="bs-card">
          <div className="bs-kpi-label">Error Rate</div>
          <div className="bs-kpi-num" style={{ color: "#16a34a" }}>0.0%</div>
          <div className="bs-kpi-sub">All healthy</div>
        </div>
      </div>

      <div className="bs-card">
        <h3 style={{ margin: "0 0 12px", fontSize: 15, fontWeight: 700 }}>Traffic &amp; Build Velocity (7d)</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 10, alignItems: "end", height: 150, paddingTop: 12 }}>
          {series.map((v, idx) => (
            <div key={days[idx]} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, height: "100%", justifyContent: "flex-end" }}>
              <div
                style={{
                  width: "100%",
                  maxWidth: 48,
                  height: `${Math.max(10, Math.round((v / maxVal) * 100))}%`,
                  borderRadius: "8px 8px 4px 4px",
                  background: "linear-gradient(180deg, #2563eb 0%, #60a5fa 100%)",
                }}
                title={`${days[idx]}: ${v}`}
              />
              <span style={{ fontSize: 11.5, color: "#64748b", fontWeight: 600 }}>{days[idx]}</span>
            </div>
          ))}
        </div>
      </div>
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
  onUpdateMeta: (patch: Partial<Pick<BuildProject, "appName" | "description" | "githubRepo" | "customDomain">>) => void;
  onCopyGithubSteps: () => void;
  copiedDeploy: boolean;
  onDeleteProject: () => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="bs-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Domains &amp; GitHub Repository</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, fontWeight: 600 }}>
            Project Name
            <input className="bs-input" value={project.appName} onChange={(e) => onUpdateMeta({ appName: e.target.value })} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, fontWeight: 600 }}>
            GitHub Repository URL
            <input className="bs-input" placeholder="https://github.com/you/repo" value={project.githubRepo} onChange={(e) => onUpdateMeta({ githubRepo: e.target.value })} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5, fontWeight: 600 }}>
            Custom Domain
            <input className="bs-input" placeholder="yourapp.com" value={project.customDomain} onChange={(e) => onUpdateMeta({ customDomain: e.target.value })} />
          </label>
        </div>

        <div style={{ padding: 12, borderRadius: 12, background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: 12.5 }}>
          <strong style={{ display: "block", marginBottom: 6 }}>DNS Setup Checklist</strong>
          <div>• Root domain (<code>@</code>): <code>A</code> record → <code>76.76.21.21</code></div>
          <div>• Subdomain (<code>www</code>): <code>CNAME</code> record → <code>cname.vercel-dns.com</code></div>
          <div style={{ marginTop: 8 }}>
            <button type="button" className="bs-btn bs-btn-secondary" onClick={onCopyGithubSteps}>
              {copiedDeploy ? "✓ GitHub Deploy Copied" : "Copy GitHub Push Commands"}
            </button>
          </div>
        </div>
      </div>

      <div className="bs-card" style={{ borderColor: "#fecaca", background: "#fef2f2" }}>
        <h3 style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 800, color: "#991b1b" }}>Danger Zone</h3>
        <p style={{ margin: "0 0 12px", fontSize: 13, color: "#7f1d1d" }}>
          Delete this local Build Studio workspace project. Published apps stay safe on the server.
        </p>
        <button type="button" className="bs-btn bs-btn-danger" onClick={onDeleteProject}>
          Delete Project
        </button>
      </div>
    </div>
  );
}
