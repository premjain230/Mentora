"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { sendPasswordResetEmail } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { useAuth } from "@/components/AuthContext";
import { initFirebase } from "@/lib/firebase";
import { workspaceRequest } from "@/lib/workspace/client";
import { getStudyUrl } from "@/lib/workspace/host";
import {
  ConfirmDialog,
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
} from "./UiPrimitives";

interface MemoryItem {
  id: string;
  text: string;
  t?: number;
}

interface ProfileSettingsPayload {
  profile: {
    uid: string;
    displayName: string;
    email: string;
    occupationRole: string;
    privacy?: {
      profileVisibility: "public" | "friends" | "private";
      showFriendsCount: boolean;
      showHighestScore: boolean;
      showAchievements: boolean;
      showActivity: boolean;
      allowFriendRequests: boolean;
    };
    emailPreferences?: {
      friendRequests: boolean;
      newMessages: boolean;
      sharedSpace: boolean;
      projectActivity: boolean;
      streakLost: boolean;
      workspaceInvites: boolean;
      productUpdates: boolean;
      disableNonEssential: boolean;
      digestFrequency: "10m" | "1h" | "daily";
    };
  };
  preferences: {
    theme: "light" | "dark";
    defaultWorkspace:
      | "dashboard"
      | "crucible"
      | "mental-model"
      | "planning"
      | "chat"
      | "library"
      | "study";
    aiResponseStyle: "balanced" | "concise" | "detailed";
    citationFormat: "inline" | "apa" | "mla";
  };
}

export function SettingsView() {
  const { user, isPro, loading: authLoading, signOut } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [defaultWorkspace, setDefaultWorkspace] =
    useState<ProfileSettingsPayload["preferences"]["defaultWorkspace"]>("dashboard");
  const [aiResponseStyle, setAiResponseStyle] =
    useState<ProfileSettingsPayload["preferences"]["aiResponseStyle"]>("balanced");
  const [citationFormat, setCitationFormat] =
    useState<ProfileSettingsPayload["preferences"]["citationFormat"]>("inline");
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Privacy & Email Notifications
  const [privacy, setPrivacy] = useState({
    profileVisibility: "public" as "public" | "friends" | "private",
    showFriendsCount: true,
    showHighestScore: true,
    showAchievements: true,
    showActivity: true,
    allowFriendRequests: true,
  });
  const [emailPrefs, setEmailPrefs] = useState({
    friendRequests: true,
    newMessages: true,
    sharedSpace: true,
    projectActivity: true,
    streakLost: true,
    workspaceInvites: true,
    productUpdates: true,
    disableNonEssential: false,
    digestFrequency: "10m" as "10m" | "1h" | "daily",
  });
  const [savingSocial, setSavingSocial] = useState(false);

  // Shared AI memory (compatible with users/{uid}/learning/memory)
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [memoryInput, setMemoryInput] = useState("");
  const [memoryBusy, setMemoryBusy] = useState(false);

  // Support request
  const [supportSubject, setSupportSubject] = useState("");
  const [supportMessage, setSupportMessage] = useState("");
  const [supportBusy, setSupportBusy] = useState(false);

  // Password reset & sign out
  const [resetBusy, setResetBusy] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);

  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [host, setHost] = useState("");

  useEffect(() => {
    setHost(window.location.host);
  }, []);

  const applyThemeDom = (nextTheme: "light" | "dark") => {
    try {
      document.documentElement.classList.toggle("light-mode", nextTheme === "light");
      localStorage.setItem("learning-allied-theme", nextTheme);
      localStorage.setItem("aquila-theme", nextTheme);
      localStorage.setItem("mentora-theme", nextTheme);
    } catch {}
  };

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let localTheme: "light" | "dark" | null = null;
      try {
        const stored = localStorage.getItem("learning-allied-theme");
        if (stored === "light" || stored === "dark") localTheme = stored;
      } catch {}

      const payload = await workspaceRequest<ProfileSettingsPayload>("profile");
      const effectiveTheme = localTheme || payload.preferences.theme || "dark";
      setTheme(effectiveTheme);
      setDefaultWorkspace(payload.preferences.defaultWorkspace || "dashboard");
      setAiResponseStyle(payload.preferences.aiResponseStyle || "balanced");
      setCitationFormat(payload.preferences.citationFormat || "inline");
      if (payload.profile?.privacy) setPrivacy(payload.profile.privacy);
      if (payload.profile?.emailPreferences) setEmailPrefs(payload.profile.emailPreferences);
      applyThemeDom(effectiveTheme);

      if (user) {
        const { db } = await initFirebase();
        if (db) {
          const memSnap = await getDoc(doc(db, "users", user.uid, "learning", "memory")).catch(
            () => null
          );
          if (memSnap?.exists()) {
            const mData = memSnap.data();
            const rawList = Array.isArray(mData.items)
              ? mData.items
              : Array.isArray(mData.memories)
              ? mData.memories
              : [];
            setMemories(
              rawList
                .filter((item: any) => item && typeof item.text === "string")
                .map((item: any, idx: number) => ({
                  id: String(item.id || `memory-${idx}-${item.t || 0}`),
                  text: item.text,
                  t: typeof item.t === "number" ? item.t : undefined,
                }))
            );
          }
        }
      }
    } catch (err: any) {
      setError(err?.message || "Unable to load settings.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && user) {
      loadSettings();
    } else if (!authLoading && !user) {
      setLoading(false);
    }
  }, [authLoading, user, loadSettings]);

  const showToast = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
  };

  const handleThemeSelect = async (nextTheme: "light" | "dark") => {
    setTheme(nextTheme);
    applyThemeDom(nextTheme);
    try {
      await workspaceRequest("profile", {
        method: "POST",
        body: { action: "update_preferences", theme: nextTheme },
      });
      showToast("ok", `Switched to ${nextTheme} mode.`);
    } catch (err: any) {
      showToast("err", err?.message || "Theme changed locally; cloud sync failed.");
    }
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    try {
      await workspaceRequest("profile", {
        method: "POST",
        body: {
          action: "update_preferences",
          theme,
          defaultWorkspace,
          aiResponseStyle,
          citationFormat,
        },
      });
      showToast("ok", "Workspace preferences saved.");
    } catch (err: any) {
      showToast("err", err?.message || "Could not save preferences.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const persistMemories = async (next: MemoryItem[]) => {
    if (!user) return;
    const { db } = await initFirebase();
    if (!db) throw new Error("Firestore not available");
    await setDoc(
      doc(db, "users", user.uid, "learning", "memory"),
      { items: next, updatedAt: serverTimestamp() },
      { merge: true }
    );
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = memoryInput.trim();
    if (!value || memoryBusy) return;
    setMemoryBusy(true);
    const entry: MemoryItem = {
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text: value.slice(0, 2000),
      t: Date.now(),
    };
    const next = [entry, ...memories].slice(0, 50);
    try {
      await persistMemories(next);
      setMemories(next);
      setMemoryInput("");
      showToast("ok", "Saved to AI memory.");
    } catch {
      showToast("err", "Couldn't save memory item.");
    } finally {
      setMemoryBusy(false);
    }
  };

  const handleRemoveMemory = async (id: string) => {
    if (memoryBusy) return;
    setMemoryBusy(true);
    const next = memories.filter((item) => item.id !== id);
    try {
      await persistMemories(next);
      setMemories(next);
      showToast("ok", "Memory removed.");
    } catch {
      showToast("err", "Couldn't remove memory item.");
    } finally {
      setMemoryBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!user?.email || resetBusy) return;
    setResetBusy(true);
    try {
      const { auth } = await initFirebase();
      if (!auth) throw new Error("Auth unavailable");
      await sendPasswordResetEmail(auth, user.email);
      showToast("ok", `Password reset email sent to ${user.email}.`);
    } catch (err: any) {
      showToast("err", err?.message || "Failed to send password reset email.");
    } finally {
      setResetBusy(false);
    }
  };

  const handleSendSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || supportBusy) return;
    const message = supportMessage.trim();
    if (!message) {
      showToast("err", "Please enter a message before sending.");
      return;
    }
    setSupportBusy(true);
    try {
      const { db } = await initFirebase();
      if (!db) throw new Error("Firestore unavailable");
      await addDoc(collection(db, "support_requests"), {
        uid: user.uid,
        email: user.email || "",
        displayName: user.displayName || "",
        subject: supportSubject.trim().slice(0, 100) || "Workspace Support",
        message: message.slice(0, 1000),
        createdAt: serverTimestamp(),
        status: "open",
      });
      setSupportSubject("");
      setSupportMessage("");
      showToast("ok", "Your support message has been sent.");
    } catch {
      showToast("err", "Failed to send support message. Please try again.");
    } finally {
      setSupportBusy(false);
    }
  };

  const openFeedback = () => {
    window.dispatchEvent(
      new CustomEvent("open-feedback-modal", {
        detail: { category: "general", page: "/settings" },
      })
    );
  };

  const confirmLogout = async () => {
    setLogoutBusy(true);
    try {
      await signOut();
    } finally {
      setLogoutBusy(false);
      setLogoutOpen(false);
    }
  };

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[{ label: "Workspace", href: "/home" }, { label: "Settings" }]}
        actions={
          <Link href="/profile" className="ws-btn ws-btn-sm">
            Edit Profile
          </Link>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container ws-container--narrow">
          <div className="ws-page-head">
            <div>
              <h1 className="ws-h1">Workspace Settings</h1>
              <p className="ws-subtitle">
                Manage appearance, AI behavior, saved memory, account security, and support.
              </p>
            </div>
          </div>

          {toast ? (
            <div
              role="status"
              style={{
                marginBottom: 16,
                padding: "10px 14px",
                borderRadius: 8,
                fontSize: 13,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                border: `1px solid ${toast.type === "ok" ? "rgba(34,197,94,0.35)" : "rgba(239,68,68,0.35)"}`,
                background: toast.type === "ok" ? "rgba(34,197,94,0.08)" : "rgba(239,68,68,0.08)",
                color: toast.type === "ok" ? "#22c55e" : "#ef4444",
              }}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                className="ws-btn ws-btn-sm ws-btn-ghost"
                onClick={() => setToast(null)}
              >
                Dismiss
              </button>
            </div>
          ) : null}

          {error ? <ErrorBanner message={error} onRetry={loadSettings} /> : null}

          {loading ? (
            <LoadingBlock rows={4} />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              {/* Social Privacy & Email Notifications */}
              <section className="ws-panel">
                <div className="ws-section-head">
                  <h2 className="ws-section-title">Social Privacy &amp; Notifications</h2>
                  <span className="ws-pill">{privacy.profileVisibility}</span>
                </div>
                <div className="la-split-2" style={{ marginTop: 8 }}>
                  <div>
                    <div className="ws-field">
                      <label className="ws-label" htmlFor="privVis">Profile Visibility</label>
                      <select
                        id="privVis"
                        className="ws-select"
                        value={privacy.profileVisibility}
                        onChange={(e) =>
                          setPrivacy({ ...privacy, profileVisibility: e.target.value as any })
                        }
                      >
                        <option value="public">Public (discoverable by learners)</option>
                        <option value="friends">Friends only</option>
                        <option value="private">Private (hidden)</option>
                      </select>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10, fontSize: 13 }}>
                      <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <input
                          type="checkbox"
                          checked={privacy.allowFriendRequests}
                          onChange={(e) => setPrivacy({ ...privacy, allowFriendRequests: e.target.checked })}
                        />
                        <span>Allow incoming friend requests</span>
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <input
                          type="checkbox"
                          checked={privacy.showFriendsCount}
                          onChange={(e) => setPrivacy({ ...privacy, showFriendsCount: e.target.checked })}
                        />
                        <span>Show friends count on public profile</span>
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <input
                          type="checkbox"
                          checked={privacy.showHighestScore}
                          onChange={(e) => setPrivacy({ ...privacy, showHighestScore: e.target.checked })}
                        />
                        <span>Show verified Live Practice best score</span>
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <input
                          type="checkbox"
                          checked={privacy.showAchievements}
                          onChange={(e) => setPrivacy({ ...privacy, showAchievements: e.target.checked })}
                        />
                        <span>Show learning achievements &amp; streak</span>
                      </label>
                    </div>
                  </div>

                  <div>
                    <div className="ws-label" style={{ marginBottom: 4 }}>Smart Email Notifications</div>
                    <p style={{ margin: "0 0 10px", fontSize: 12, color: "var(--text-muted)" }}>
                      Social emails use a 10-minute recipient cooldown and combine multiple updates into one digest. In-app notifications always stay real-time.
                    </p>
                    <div className="ws-field" style={{ marginBottom: 10 }}>
                      <label className="ws-label" htmlFor="digestFreq">Email Digest Frequency</label>
                      <select
                        id="digestFreq"
                        className="ws-select"
                        value={emailPrefs.digestFrequency}
                        onChange={(e) =>
                          setEmailPrefs({ ...emailPrefs, digestFrequency: e.target.value as any })
                        }
                      >
                        <option value="10m">Smart 10-minute cooldown (Recommended)</option>
                        <option value="1h">Hourly digest</option>
                        <option value="daily">Daily digest</option>
                      </select>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
                      <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <input
                          type="checkbox"
                          checked={emailPrefs.newMessages}
                          disabled={emailPrefs.disableNonEssential}
                          onChange={(e) => setEmailPrefs({ ...emailPrefs, newMessages: e.target.checked })}
                        />
                        <span>Direct messages</span>
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <input
                          type="checkbox"
                          checked={emailPrefs.friendRequests}
                          disabled={emailPrefs.disableNonEssential}
                          onChange={(e) => setEmailPrefs({ ...emailPrefs, friendRequests: e.target.checked })}
                        />
                        <span>Friend requests &amp; acceptances</span>
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <input
                          type="checkbox"
                          checked={emailPrefs.sharedSpace}
                          disabled={emailPrefs.disableNonEssential}
                          onChange={(e) => setEmailPrefs({ ...emailPrefs, sharedSpace: e.target.checked })}
                        />
                        <span>Shared Space invitations &amp; activity</span>
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <input
                          type="checkbox"
                          checked={emailPrefs.projectActivity}
                          disabled={emailPrefs.disableNonEssential}
                          onChange={(e) => setEmailPrefs({ ...emailPrefs, projectActivity: e.target.checked })}
                        />
                        <span>Project collaboration &amp; comments</span>
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <input
                          type="checkbox"
                          checked={emailPrefs.streakLost}
                          disabled={emailPrefs.disableNonEssential}
                          onChange={(e) => setEmailPrefs({ ...emailPrefs, streakLost: e.target.checked })}
                        />
                        <span>Streak ended alerts</span>
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 8, borderTop: "1px solid var(--border)" }}>
                        <input
                          type="checkbox"
                          checked={emailPrefs.disableNonEssential}
                          onChange={(e) => setEmailPrefs({ ...emailPrefs, disableNonEssential: e.target.checked })}
                        />
                        <span>Disable all non-essential emails (keep security &amp; account alerts)</span>
                      </label>
                    </div>

                    <div
                      style={{
                        marginTop: 14,
                        padding: "12px 14px",
                        borderRadius: 10,
                        border: "1px solid var(--border)",
                        background: "var(--bg-input)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>
                          Personal Continuity Plan Reminders
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                          {emailPrefs.disableNonEssential
                            ? "Paused while non-essential emails are disabled above."
                            : "Configured per plan (48h+ inactivity, quiet hours, max 2/week)."}
                        </div>
                      </div>
                      <Link href="/plan?manageReminders=1" className="ws-btn ws-btn-sm">
                        Manage in My Plans
                      </Link>
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
                  <button
                    type="button"
                    className="ws-btn ws-btn-primary ws-btn-sm"
                    disabled={savingSocial}
                    onClick={async () => {
                      setSavingSocial(true);
                      try {
                        await workspaceRequest("profile", {
                          method: "POST",
                          body: { action: "update_privacy", privacy },
                        });
                        await workspaceRequest("profile", {
                          method: "POST",
                          body: { action: "update_email_preferences", emailPreferences: emailPrefs },
                        });
                        setToast({ type: "ok", text: "Privacy & email preferences saved." });
                      } catch (err: any) {
                        setToast({ type: "err", text: err?.message || "Could not save preferences." });
                      } finally {
                        setSavingSocial(false);
                      }
                    }}
                  >
                    {savingSocial ? "Saving…" : "Save Privacy & Notifications"}
                  </button>
                </div>
              </section>

              {/* 1. Appearance (Dark & Light Theme) */}
              <section className="ws-panel">
                <div className="ws-section-head">
                  <h2 className="ws-section-title">Appearance</h2>
                  <span className="ws-pill">{theme === "light" ? "Light mode" : "Dark mode"}</span>
                </div>
                <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)" }}>
                  Choose the color theme applied across Dashboard, Live Practice, Mental Model Builder, Chat, and Library.
                </p>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    aria-pressed={theme === "dark"}
                    className={`ws-btn ${theme === "dark" ? "ws-btn-primary" : ""}`}
                    onClick={() => handleThemeSelect("dark")}
                  >
                    Dark theme
                  </button>
                  <button
                    type="button"
                    aria-pressed={theme === "light"}
                    className={`ws-btn ${theme === "light" ? "ws-btn-primary" : ""}`}
                    onClick={() => handleThemeSelect("light")}
                  >
                    Light theme
                  </button>
                </div>
              </section>

              {/* 2. Workspace & AI Preferences */}
              <section className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="ws-section-head" style={{ marginBottom: 0 }}>
                  <h2 className="ws-section-title">Workspace & AI Preferences</h2>
                </div>
                <div className="ws-grid-3">
                  <div className="ws-field-group">
                    <label className="ws-label" htmlFor="pref-default-ws">
                      Default landing section
                    </label>
                    <select
                      id="pref-default-ws"
                      className="ws-select"
                      value={defaultWorkspace}
                      onChange={(e) =>
                        setDefaultWorkspace(
                          e.target.value as ProfileSettingsPayload["preferences"]["defaultWorkspace"]
                        )
                      }
                    >
                      <option value="dashboard">Dashboard</option>
                      <option value="crucible">Live Practice</option>
                      <option value="mental-model">Mental Model Builder</option>
                      <option value="chat">AI Chat &amp; Deep Research</option>
                      <option value="planning">Planning</option>
                      <option value="library">Knowledge Library</option>
                      <option value="study">Learning Allied Study</option>
                    </select>
                  </div>

                  <div className="ws-field-group">
                    <label className="ws-label" htmlFor="pref-style">
                      AI response style
                    </label>
                    <select
                      id="pref-style"
                      className="ws-select"
                      value={aiResponseStyle}
                      onChange={(e) =>
                        setAiResponseStyle(
                          e.target.value as ProfileSettingsPayload["preferences"]["aiResponseStyle"]
                        )
                      }
                    >
                      <option value="balanced">Balanced</option>
                      <option value="concise">Concise & direct</option>
                      <option value="detailed">Detailed & thorough</option>
                    </select>
                  </div>

                  <div className="ws-field-group">
                    <label className="ws-label" htmlFor="pref-cite">
                      Citation formatting
                    </label>
                    <select
                      id="pref-cite"
                      className="ws-select"
                      value={citationFormat}
                      onChange={(e) =>
                        setCitationFormat(
                          e.target.value as ProfileSettingsPayload["preferences"]["citationFormat"]
                        )
                      }
                    >
                      <option value="inline">Inline links</option>
                      <option value="apa">APA style</option>
                      <option value="mla">MLA style</option>
                    </select>
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    className="ws-btn ws-btn-primary"
                    disabled={savingPrefs}
                    onClick={handleSavePreferences}
                  >
                    {savingPrefs ? "Saving…" : "Save Preferences"}
                  </button>
                </div>
              </section>

              {/* 3. Custom AI Memory */}
              <section className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="ws-section-head" style={{ marginBottom: 0 }}>
                  <h2 className="ws-section-title">Saved AI Memory</h2>
                  <span className="ws-pill">{memories.length} items</span>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
                  Add persistent preferences or facts you want AI assistants to keep in mind.
                </p>

                <form onSubmit={handleAddMemory} style={{ display: "flex", gap: 8 }}>
                  <input
                    className="ws-input"
                    value={memoryInput}
                    onChange={(e) => setMemoryInput(e.target.value)}
                    placeholder="e.g. Prefer primary peer-reviewed studies and executive bullet summaries"
                    maxLength={2000}
                  />
                  <button
                    type="submit"
                    className="ws-btn ws-btn-primary"
                    disabled={memoryBusy || !memoryInput.trim()}
                  >
                    Add
                  </button>
                </form>

                {memories.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-muted)" }}>
                    No custom memory items saved yet.
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {memories.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                          padding: "10px 12px",
                          borderRadius: 8,
                          border: "1px solid var(--border)",
                          background: "var(--bg-elevated)",
                        }}
                      >
                        <span style={{ fontSize: 13, color: "var(--text-primary)", lineHeight: 1.45 }}>
                          {item.text}
                        </span>
                        <button
                          type="button"
                          className="ws-btn ws-btn-sm ws-btn-ghost"
                          disabled={memoryBusy}
                          onClick={() => handleRemoveMemory(item.id)}
                        >
                          Forget
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 4. Account, Plan & Security */}
              <section className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="ws-section-head" style={{ marginBottom: 0 }}>
                  <h2 className="ws-section-title">Account & Security</h2>
                  <span className={`ws-pill ${isPro ? "ws-pill-accent" : ""}`}>
                    {isPro ? "Pro" : "Free"}
                  </span>
                </div>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--text-primary)" }}>
                      {user?.email || "—"}
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                      Signed in account •{" "}
                      <a href={getStudyUrl("/home", host)} style={{ color: "var(--accent)" }}>
                        Open Learning Allied Study ↗
                      </a>
                    </div>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {!isPro ? (
                      <Link href="/subscription" className="ws-btn ws-btn-accent ws-btn-sm">
                        Upgrade to Pro
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      className="ws-btn ws-btn-sm"
                      disabled={resetBusy || !user?.email}
                      onClick={handlePasswordReset}
                    >
                      {resetBusy ? "Sending…" : "Send password reset email"}
                    </button>
                    <button
                      type="button"
                      className="ws-btn ws-btn-sm ws-btn-danger"
                      onClick={() => setLogoutOpen(true)}
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              </section>

              {/* 5. Support & Product Feedback */}
              <section className="ws-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="ws-section-head" style={{ marginBottom: 0 }}>
                  <h2 className="ws-section-title">Help & Feedback</h2>
                  <button type="button" className="ws-btn ws-btn-sm" onClick={openFeedback}>
                    Share Product Feedback
                  </button>
                </div>
                <form onSubmit={handleSendSupport} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <input
                    className="ws-input"
                    value={supportSubject}
                    onChange={(e) => setSupportSubject(e.target.value)}
                    placeholder="Subject (e.g. Question about Research sources)"
                    maxLength={100}
                  />
                  <textarea
                    className="ws-textarea"
                    rows={3}
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="Describe how we can help..."
                    maxLength={1000}
                  />
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button type="submit" className="ws-btn" disabled={supportBusy}>
                      {supportBusy ? "Sending…" : "Send Support Message"}
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={logoutOpen}
        title="Sign out of Learning Allied?"
        description="Your projects, plans, notes, and library files stay safely saved in your workspace."
        confirmLabel="Sign out"
        busy={logoutBusy}
        onCancel={() => setLogoutOpen(false)}
        onConfirm={confirmLogout}
      />
    </div>
  );
}
