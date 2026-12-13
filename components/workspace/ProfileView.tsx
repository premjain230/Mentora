"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthContext";
import { workspaceRequest } from "@/lib/workspace/client";
import { getStudyUrl } from "@/lib/workspace/host";
import {
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
} from "./UiPrimitives";

interface ProfilePayload {
  profile: {
    uid: string;
    displayName: string;
    email: string;
    headline: string;
    occupationRole: string;
    primaryGoal: string;
    bio: string;
    createdAt: string | null;
  };
  preferences: {
    theme: "light" | "dark";
    defaultWorkspace: string;
    aiResponseStyle: string;
    citationFormat: string;
  };
  counts: {
    researchProjects: number;
    planningProjects: number;
    workspaceChats: number;
    libraryResources: number;
  };
}

const SUGGESTED_ROLES = [
  "Researcher",
  "Professional",
  "Founder / Entrepreneur",
  "Student",
  "Independent Learner",
  "Creator / Writer",
  "Educator",
];

export function ProfileView() {
  const { user, isPro, loading: authLoading } = useAuth();
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [headline, setHeadline] = useState("");
  const [occupationRole, setOccupationRole] = useState("");
  const [primaryGoal, setPrimaryGoal] = useState("");
  const [bio, setBio] = useState("");

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [host, setHost] = useState("");

  useEffect(() => {
    setHost(window.location.host);
  }, []);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await workspaceRequest<ProfilePayload>("profile");
      setData(payload);
      setDisplayName(payload.profile.displayName || user?.displayName || "");
      setHeadline(payload.profile.headline || "");
      setOccupationRole(payload.profile.occupationRole || "");
      setPrimaryGoal(payload.profile.primaryGoal || "");
      setBio(payload.profile.bio || "");
    } catch (err: any) {
      setError(err?.message || "Unable to load profile.");
    } finally {
      setLoading(false);
    }
  }, [user?.displayName]);

  useEffect(() => {
    if (!authLoading && user) {
      loadProfile();
    } else if (!authLoading && !user) {
      setLoading(false);
    }
  }, [authLoading, user, loadProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const updated = await workspaceRequest<ProfilePayload>("profile", {
        method: "POST",
        body: {
          action: "update_profile",
          displayName: displayName.trim(),
          headline: headline.trim(),
          occupationRole: occupationRole.trim(),
          primaryGoal: primaryGoal.trim(),
          bio: bio.trim(),
        },
      });
      setData(updated);
      setNotice({ type: "ok", text: "Profile saved across your workspace." });
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Could not save profile." });
    } finally {
      setSaving(false);
    }
  };

  const resolvedName =
    displayName || data?.profile.displayName || user?.displayName || user?.email?.split("@")[0] || "Member";
  const initial = resolvedName.charAt(0).toUpperCase();

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[{ label: "Workspace", href: "/home" }, { label: "Profile" }]}
        actions={
          <>
            <Link href="/settings" className="ws-btn ws-btn-sm">
              Settings
            </Link>
            <a href={getStudyUrl("/profile", host)} className="ws-btn ws-btn-sm ws-btn-ghost">
              Study Profile ↗
            </a>
          </>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container ws-container--narrow">
          <div className="ws-page-head">
            <div>
              <h1 className="ws-h1">Your Workspace Profile</h1>
              <p className="ws-subtitle">
                Tailor how Learning Allied introduces context in Research, Planning, and Chat.
              </p>
            </div>
            <span className={`ws-pill ${isPro ? "ws-pill-accent" : ""}`}>
              {isPro ? "Pro Plan" : "Free Plan"}
            </span>
          </div>

          {error ? <ErrorBanner message={error} onRetry={loadProfile} /> : null}

          {loading ? (
            <LoadingBlock rows={4} />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              {/* Identity header */}
              <section
                className="ws-panel"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 16,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: "50%",
                      overflow: "hidden",
                      display: "grid",
                      placeItems: "center",
                      background: "var(--accent-soft)",
                      color: "var(--accent)",
                      fontWeight: 700,
                      fontSize: 20,
                      flexShrink: 0,
                      border: "1px solid var(--border)",
                    }}
                  >
                    {user?.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={resolvedName}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      initial
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 600,
                        color: "var(--text-primary)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {resolvedName}
                    </div>
                    <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                      {data?.profile.email || user?.email || "—"}
                    </div>
                    {occupationRole ? (
                      <div style={{ marginTop: 6 }}>
                        <span className="ws-pill">{occupationRole}</span>
                      </div>
                    ) : null}
                  </div>
                </div>

                {!isPro ? (
                  <Link href="/subscription" className="ws-btn ws-btn-accent ws-btn-sm">
                    Upgrade to Pro
                  </Link>
                ) : (
                  <span className="ws-pill ws-pill-ok">Active Pro Workspace</span>
                )}
              </section>

              {/* Workspace Activity Stats */}
              <section className="ws-grid-4">
                <Link href="/chat?mode=research" className="ws-panel-interactive">
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginBottom: 4 }}>
                    Research Projects
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: "var(--text-primary)" }}>
                    {data?.counts.researchProjects ?? 0}
                  </div>
                </Link>
                <Link href="/planning" className="ws-panel-interactive">
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginBottom: 4 }}>
                    Plans & Roadmaps
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: "var(--text-primary)" }}>
                    {data?.counts.planningProjects ?? 0}
                  </div>
                </Link>
                <Link href="/chat" className="ws-panel-interactive">
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginBottom: 4 }}>
                    General Chats
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: "var(--text-primary)" }}>
                    {data?.counts.workspaceChats ?? 0}
                  </div>
                </Link>
                <Link href="/library" className="ws-panel-interactive">
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginBottom: 4 }}>
                    Library Items
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: "var(--text-primary)" }}>
                    {data?.counts.libraryResources ?? 0}
                  </div>
                </Link>
              </section>

              {/* Editable Universal Profile Form */}
              <form onSubmit={handleSave} className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="ws-section-head" style={{ marginBottom: 4 }}>
                  <h2 className="ws-section-title">Identity & Context</h2>
                </div>

                {notice ? (
                  <div
                    role="status"
                    style={{
                      padding: "10px 12px",
                      borderRadius: 8,
                      fontSize: 13,
                      border: `1px solid ${notice.type === "ok" ? "rgba(34,197,94,0.35)" : "rgba(239,68,68,0.35)"}`,
                      background: notice.type === "ok" ? "rgba(34,197,94,0.08)" : "rgba(239,68,68,0.08)",
                      color: notice.type === "ok" ? "#22c55e" : "#ef4444",
                    }}
                  >
                    {notice.text}
                  </div>
                ) : null}

                <div className="ws-grid-2">
                  <div className="ws-field-group">
                    <label className="ws-label" htmlFor="prof-name">
                      Display name
                    </label>
                    <input
                      id="prof-name"
                      className="ws-input"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      maxLength={100}
                      placeholder="Your name"
                    />
                  </div>
                  <div className="ws-field-group">
                    <label className="ws-label" htmlFor="prof-headline">
                      Headline
                    </label>
                    <input
                      id="prof-headline"
                      className="ws-input"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      maxLength={160}
                      placeholder="e.g. Neuroscience Researcher • Strategy Lead"
                    />
                  </div>
                </div>

                <div className="ws-field-group">
                  <label className="ws-label" htmlFor="prof-role">
                    Role / Background
                  </label>
                  <input
                    id="prof-role"
                    className="ws-input"
                    value={occupationRole}
                    onChange={(e) => setOccupationRole(e.target.value)}
                    maxLength={100}
                    placeholder="e.g. Researcher, Product Builder, Entrepreneur, Student"
                  />
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                    {SUGGESTED_ROLES.map((role) => (
                      <button
                        key={role}
                        type="button"
                        className={`ws-btn ws-btn-sm ${occupationRole === role ? "ws-btn-primary" : ""}`}
                        onClick={() => setOccupationRole(role)}
                      >
                        {role}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ws-field-group">
                  <label className="ws-label" htmlFor="prof-goal">
                    Primary focus or current objective
                  </label>
                  <input
                    id="prof-goal"
                    className="ws-input"
                    value={primaryGoal}
                    onChange={(e) => setPrimaryGoal(e.target.value)}
                    maxLength={200}
                    placeholder="e.g. Synthesize literature on memory consolidation & build Q3 launch roadmap"
                  />
                </div>

                <div className="ws-field-group">
                  <label className="ws-label" htmlFor="prof-bio">
                    Background notes (optional)
                  </label>
                  <textarea
                    id="prof-bio"
                    className="ws-textarea"
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    maxLength={1000}
                    placeholder="Context about your domain, expertise, or preferred style of work..."
                  />
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                  <button type="submit" className="ws-btn ws-btn-primary" disabled={saving}>
                    {saving ? "Saving…" : "Save Profile"}
                  </button>
                </div>
              </form>

              {/* Separate Study Platform Academic Profile */}
              <section
                className="ws-panel"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div>
                  <h2 className="ws-section-title" style={{ marginBottom: 4 }}>
                    Learning Allied Study — Academic Profile
                  </h2>
                  <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
                    Preparing for JEE, NEET, CBSE, or international school curricula? Configure
                    your curriculum, grade, and study schedule inside Study.
                  </p>
                </div>
                <a href={getStudyUrl("/profile", host)} className="ws-btn">
                  Configure Study Profile ↗
                </a>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
