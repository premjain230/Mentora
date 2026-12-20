"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthContext";
import { WorkspaceTopbar } from "./UiPrimitives";

type PluginCategory = "google" | "developer" | "builtin";

interface PluginItem {
  id: string;
  name: string;
  description: string;
  category: PluginCategory;
  installed: boolean;
  builtIn?: boolean;
  statusText?: string;
  provider?: "google" | "github";
  googleServices?: Array<"profile" | "drive_file" | "gmail_send" | "gmail_read">;
}

function PluginIcon({ id }: { id: string }) {
  const wrapStyle: React.CSSProperties = {
    width: 36,
    height: 36,
    borderRadius: 10,
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    border: "1px solid var(--border)",
    background: "var(--bg-elevated, var(--bg-card))",
  };

  switch (id) {
    case "google-drive":
      return (
        <div style={wrapStyle} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M8.5 3h7l5.5 9.5-3.5 6H6.5L3 12.5 8.5 3z" stroke="#3b82f6" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M3 12.5h18M8.5 3l7 15.5" stroke="#10b981" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </div>
      );
    case "gmail":
      return (
        <div style={wrapStyle} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="m3 7 9 6 9-6" />
          </svg>
        </div>
      );
    case "google-calendar":
      return (
        <div style={wrapStyle} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
        </div>
      );
    case "google-docs":
      return (
        <div style={wrapStyle} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="8" y1="13" x2="16" y2="13" />
            <line x1="8" y1="17" x2="13" y2="17" />
          </svg>
        </div>
      );
    case "github":
      return (
        <div style={wrapStyle} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style={{ color: "var(--text-primary)" }}>
            <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
          </svg>
        </div>
      );
    case "web-research":
      return (
        <div style={wrapStyle} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18" />
          </svg>
        </div>
      );
    case "agent-team":
      return (
        <div style={wrapStyle} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        </div>
      );
    case "plans-sync":
      return (
        <div style={wrapStyle} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
        </div>
      );
    default:
      return (
        <div style={wrapStyle} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#818cf8" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="22" />
          </svg>
        </div>
      );
  }
}

export function PluginsView() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<"marketplace" | "installed">("marketplace");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [googleStatus, setGoogleStatus] = useState<{
    connected: boolean;
    email?: string;
    services: { profile: boolean; drive_file: boolean; gmail_send: boolean; gmail_read?: boolean };
  }>({
    connected: false,
    services: { profile: false, drive_file: false, gmail_send: false, gmail_read: false },
  });

  const [githubStatus, setGithubStatus] = useState<{
    connected: boolean;
    oauthConfigured: boolean;
    username: string;
  }>({
    connected: false,
    oauthConfigured: false,
    username: "",
  });

  const [githubModalOpen, setGithubModalOpen] = useState(false);
  const [githubToken, setGithubToken] = useState("");

  const loadStatuses = useCallback(async () => {
    if (!user) return;
    try {
      const idToken = await user.getIdToken();
      const [gRes, ghRes] = await Promise.all([
        fetch("/api/integrations/google/status", {
          headers: { Authorization: `Bearer ${idToken}` },
        }).catch(() => null),
        fetch("/api/integrations/github/status", {
          headers: { Authorization: `Bearer ${idToken}` },
        }).catch(() => null),
      ]);

      if (gRes && gRes.ok) {
        const g = await gRes.json();
        setGoogleStatus({
          connected: Boolean(g.connected),
          email: g.email || "",
          services: {
            profile: Boolean(g.services?.profile),
            drive_file: Boolean(g.services?.drive_file),
            gmail_send: Boolean(g.services?.gmail_send),
            gmail_read: Boolean(g.services?.gmail_read),
          },
        });
      }
      if (ghRes && ghRes.ok) {
        const gh = await ghRes.json();
        setGithubStatus({
          connected: Boolean(gh.connected),
          oauthConfigured: Boolean(gh.oauthConfigured),
          username: gh.username || "",
        });
      }
    } catch {}
  }, [user]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadStatuses();
    }
  }, [authLoading, user, loadStatuses]);

  const plugins: PluginItem[] = useMemo(
    () => [
      {
        id: "google-docs",
        name: "Google Docs",
        description: "Read, draft, and reference authorized docs from Jarvis.",
        category: "google",
        installed: googleStatus.connected && googleStatus.services.drive_file,
        statusText: googleStatus.services.drive_file ? googleStatus.email || "Connected" : undefined,
        provider: "google",
        googleServices: ["drive_file"],
      },
      {
        id: "google-drive",
        name: "Google Drive",
        description: "Search, upload, and organize files in your Drive.",
        category: "google",
        installed: googleStatus.connected && googleStatus.services.drive_file,
        statusText: googleStatus.services.drive_file ? googleStatus.email || "Connected" : undefined,
        provider: "google",
        googleServices: ["drive_file"],
      },
      {
        id: "gmail",
        name: "Gmail",
        description: "Read inbox messages and send authorized emails.",
        category: "google",
        installed:
          googleStatus.connected &&
          (Boolean(googleStatus.services.gmail_read) || googleStatus.services.gmail_send),
        statusText:
          googleStatus.services.gmail_read || googleStatus.services.gmail_send
            ? googleStatus.email || "Connected"
            : undefined,
        provider: "google",
        googleServices: ["gmail_read", "gmail_send"],
      },
      {
        id: "google-calendar",
        name: "Google Calendar",
        description: "Check availability and manage upcoming schedule events.",
        category: "google",
        installed: googleStatus.connected && googleStatus.services.profile,
        statusText: googleStatus.connected ? googleStatus.email || "Connected" : undefined,
        provider: "google",
        googleServices: ["profile"],
      },
      {
        id: "github",
        name: "GitHub Repositories",
        description: "Inspect repos, read code, create branches, commit & open PRs.",
        category: "developer",
        installed: githubStatus.connected,
        statusText: githubStatus.connected ? `@${githubStatus.username}` : undefined,
        provider: "github",
      },
      {
        id: "web-research",
        name: "Web Research",
        description: "Real-time source-backed web lookup and synthesis.",
        category: "builtin",
        installed: true,
        builtIn: true,
        statusText: "Active",
      },
      {
        id: "agent-team",
        name: "AI Agent Team",
        description: "Coordinate specialist sub-agents for complex multi-step tasks.",
        category: "builtin",
        installed: true,
        builtIn: true,
        statusText: "Active",
      },
      {
        id: "plans-sync",
        name: "Plans & Continuity",
        description: "Track milestones, goals, and daily momentum with Jarvis.",
        category: "builtin",
        installed: true,
        builtIn: true,
        statusText: "Active",
      },
      {
        id: "live-voice",
        name: "Natural Voice",
        description: "Low-latency conversational voice with natural tone.",
        category: "builtin",
        installed: true,
        builtIn: true,
        statusText: "Active",
      },
    ],
    [googleStatus, githubStatus]
  );

  const filteredPlugins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plugins.filter((p) => {
      if (tab === "installed" && !p.installed) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [plugins, tab, search]);

  const sections: Array<{ key: PluginCategory; title: string; subtitle: string }> = [
    {
      key: "google",
      title: "Google Workspace",
      subtitle: "Work with Docs, Drive, Gmail, and Calendar directly from Jarvis.",
    },
    {
      key: "developer",
      title: "Developer & Coding",
      subtitle: "Connect your repositories so Jarvis can read and ship code.",
    },
    {
      key: "builtin",
      title: "Learning Allied Core",
      subtitle: "Built-in capabilities active across Chat and Jarvis.",
    },
  ];

  const handleInstall = async (item: PluginItem) => {
    if (!user || busyId) return;
    if (item.provider === "github") {
      if (githubStatus.oauthConfigured) {
        setBusyId(item.id);
        try {
          const idToken = await user.getIdToken();
          const resp = await fetch("/api/integrations/github/connect", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${idToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ mode: "oauth" }),
          });
          const data = await resp.json().catch(() => ({}));
          if (resp.ok && data?.authUrl) {
            window.location.assign(data.authUrl);
            return;
          }
        } catch {}
        setBusyId(null);
      }
      setGithubModalOpen(true);
      return;
    }

    if (item.provider === "google") {
      setBusyId(item.id);
      setNotice(null);
      try {
        const idToken = await user.getIdToken();
        const resp = await fetch("/api/integrations/google/connect", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${idToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ services: item.googleServices || ["profile"] }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data?.authUrl) {
          throw new Error(data?.error || "Could not start Google connection.");
        }
        window.location.assign(data.authUrl);
      } catch (err: any) {
        setNotice({ type: "err", text: err?.message || "Could not connect plugin." });
        setBusyId(null);
      }
    }
  };

  const handleDisconnect = async (item: PluginItem) => {
    if (!user || busyId) return;
    setMenuOpenId(null);
    setBusyId(item.id);
    setNotice(null);
    try {
      const idToken = await user.getIdToken();
      const endpoint =
        item.provider === "github"
          ? "/api/integrations/github/disconnect"
          : "/api/integrations/google/disconnect";
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!resp.ok) throw new Error("Failed to disconnect.");
      await loadStatuses();
      setNotice({ type: "ok", text: `${item.name} disconnected.` });
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Could not disconnect." });
    } finally {
      setBusyId(null);
    }
  };

  const handleConnectGithubToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !githubToken.trim() || busyId) return;
    setBusyId("github");
    setNotice(null);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch("/api/integrations/github/connect", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${idToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ token: githubToken.trim() }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data?.error || "Invalid GitHub token.");
      setGithubToken("");
      setGithubModalOpen(false);
      await loadStatuses();
      setNotice({ type: "ok", text: `Connected GitHub as @${data.username}.` });
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Could not connect GitHub." });
    } finally {
      setBusyId(null);
    }
  };

  const installedCount = plugins.filter((p) => p.installed).length;

  return (
    <div className="ws-shell" style={{ minHeight: "100vh" }}>
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Workspace", href: "/home" },
          { label: "Plugins" },
        ]}
        actions={
          <Link href="/chat?mode=jarvis" className="ws-btn ws-btn-sm">
            Back to Jarvis
          </Link>
        }
      />

      <div style={{ flex: 1, overflowY: "auto", padding: "28px 20px 56px" }}>
        <div style={{ maxWidth: 940, margin: "0 auto", display: "flex", flexDirection: "column", gap: 22 }}>
          {/* Header Row: Title + Segmented Toggle */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "var(--text-primary)", letterSpacing: "-0.02em" }}>
              Plugins &amp; Integrations
            </h1>

            <div
              role="tablist"
              aria-label="Filter plugins"
              style={{
                display: "inline-flex",
                padding: 3,
                borderRadius: 10,
                border: "1px solid var(--border)",
                background: "var(--bg-card)",
                gap: 2,
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "marketplace"}
                onClick={() => setTab("marketplace")}
                style={{
                  padding: "5px 14px",
                  borderRadius: 7,
                  border: "none",
                  fontSize: 12.5,
                  fontWeight: 500,
                  cursor: "pointer",
                  background: tab === "marketplace" ? "var(--bg-elevated, rgba(255,255,255,0.1))" : "transparent",
                  color: tab === "marketplace" ? "var(--text-primary)" : "var(--text-muted)",
                }}
              >
                Marketplace
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "installed"}
                onClick={() => setTab("installed")}
                style={{
                  padding: "5px 14px",
                  borderRadius: 7,
                  border: "none",
                  fontSize: 12.5,
                  fontWeight: 500,
                  cursor: "pointer",
                  background: tab === "installed" ? "var(--bg-elevated, rgba(255,255,255,0.1))" : "transparent",
                  color: tab === "installed" ? "var(--text-primary)" : "var(--text-muted)",
                }}
              >
                Installed ({installedCount})
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div style={{ position: "relative" }}>
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{
                position: "absolute",
                left: 13,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)",
                pointerEvents: "none",
              }}
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              className="ws-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search plugins & integrations..."
              aria-label="Search plugins and integrations"
              style={{ paddingLeft: 36, height: 40 }}
            />
          </div>

          {notice && (
            <div
              role="status"
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                fontSize: 13,
                border: `1px solid ${notice.type === "ok" ? "rgba(16,185,129,0.4)" : "rgba(239,68,68,0.4)"}`,
                background: notice.type === "ok" ? "rgba(16,185,129,0.1)" : "rgba(239,68,68,0.1)",
                color: "var(--text-primary)",
              }}
            >
              {notice.text}
            </div>
          )}

          {/* Categorized 2-Column Grid Sections */}
          {sections.map((sec) => {
            const items = filteredPlugins.filter((p) => p.category === sec.key);
            if (items.length === 0) return null;
            return (
              <section key={sec.key} style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 6 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "var(--text-primary)" }}>
                    {sec.title}
                  </h2>
                  <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "var(--text-muted)" }}>
                    {sec.subtitle}
                  </p>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
                    gap: "12px 28px",
                  }}
                >
                  {items.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        padding: "10px 10px",
                        borderRadius: 12,
                        position: "relative",
                        transition: "background 0.14s ease",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
                        <PluginIcon id={item.id} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text-primary)" }}>
                              {item.name}
                            </span>
                            {item.installed && item.statusText && (
                              <span
                                style={{
                                  fontSize: 11,
                                  color: "#10b981",
                                  fontWeight: 500,
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                }}
                              >
                                · {item.statusText}
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: 12.5,
                              color: "var(--text-muted)",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              marginTop: 2,
                            }}
                          >
                            {item.description}
                          </div>
                        </div>
                      </div>

                      {item.builtIn ? (
                        <span
                          title="Built-in and active"
                          style={{
                            width: 28,
                            height: 28,
                            display: "grid",
                            placeItems: "center",
                            color: "var(--text-muted)",
                            flexShrink: 0,
                          }}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                      ) : item.installed ? (
                        <div style={{ position: "relative", flexShrink: 0 }}>
                          <button
                            type="button"
                            className="ws-btn ws-btn-ghost ws-btn-sm"
                            aria-label={`Manage ${item.name}`}
                            onClick={() => setMenuOpenId((prev) => (prev === item.id ? null : item.id))}
                            style={{ width: 30, height: 30, padding: 0, justifyContent: "center" }}
                          >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                              <circle cx="12" cy="5" r="1.8" />
                              <circle cx="12" cy="12" r="1.8" />
                              <circle cx="12" cy="19" r="1.8" />
                            </svg>
                          </button>
                          {menuOpenId === item.id && (
                            <div
                              style={{
                                position: "absolute",
                                right: 0,
                                top: "calc(100% + 4px)",
                                minWidth: 140,
                                padding: 4,
                                borderRadius: 10,
                                border: "1px solid var(--border-strong, var(--border))",
                                background: "var(--bg-elevated, var(--bg-card))",
                                boxShadow: "0 12px 30px rgba(0,0,0,0.28)",
                                zIndex: 30,
                              }}
                            >
                              <button
                                type="button"
                                className="ws-btn ws-btn-ghost ws-btn-sm"
                                style={{ width: "100%", justifyContent: "flex-start", color: "#ef4444" }}
                                onClick={() => void handleDisconnect(item)}
                              >
                                Disconnect
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="ws-btn ws-btn-ghost ws-btn-sm"
                          disabled={busyId === item.id}
                          aria-label={`Connect ${item.name}`}
                          title={`Connect ${item.name}`}
                          onClick={() => void handleInstall(item)}
                          style={{ width: 30, height: 30, padding: 0, justifyContent: "center", flexShrink: 0 }}
                        >
                          {busyId === item.id ? "…" : (
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true">
                              <path d="M12 5v14M5 12h14" />
                            </svg>
                          )}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {/* GitHub Token Modal */}
      {githubModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Connect GitHub"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            background: "rgba(0,0,0,0.6)",
            display: "grid",
            placeItems: "center",
            padding: 16,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setGithubModalOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleConnectGithubToken(e)}
            className="ws-panel"
            style={{ width: "100%", maxWidth: 420, display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <strong style={{ fontSize: 15, color: "var(--text-primary)" }}>Connect GitHub</strong>
              <button
                type="button"
                className="ws-btn ws-btn-ghost ws-btn-sm"
                onClick={() => setGithubModalOpen(false)}
              >
                ×
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-muted)", lineHeight: 1.5 }}>
              Paste a GitHub Personal Access Token with <code>repo</code> scope so Jarvis can inspect and code in your repositories.
            </p>
            <input
              type="password"
              className="ws-input"
              value={githubToken}
              onChange={(e) => setGithubToken(e.target.value)}
              placeholder="ghp_... or github_pat_..."
              autoComplete="off"
              autoFocus
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button
                type="button"
                className="ws-btn ws-btn-ghost ws-btn-sm"
                onClick={() => setGithubModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="ws-btn ws-btn-primary ws-btn-sm"
                disabled={busyId === "github" || !githubToken.trim()}
              >
                {busyId === "github" ? "Connecting…" : "Connect GitHub"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
