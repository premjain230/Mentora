"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthContext";
import { workspaceRequest } from "@/lib/workspace/client";
import { getStudyUrl } from "@/lib/workspace/host";
import {
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
} from "./UiPrimitives";
import { TagChipInput } from "./TagChipInput";
import {
  IconFlame,
  IconShield,
  IconTrophy,
  IconUsers,
} from "./SocialSvgs";

interface ProfilePayload {
  profile: {
    uid: string;
    username: string;
    displayName: string;
    email: string;
    photoURL: string;
    headline: string;
    occupationRole: string;
    primaryGoal: string;
    bio: string;
    learningInterests: string[];
    skills: string[];
    learningGoals: string[];
    subjects: string[];
    socialLinks?: {
      linkedin?: string;
      github?: string;
      instagram?: string;
      youtube?: string;
    };
    personalizationCompleted?: boolean;
    timezone: string;
    friendsCount: number;
    crucibleStats: {
      highestScore: number | null;
      completedCount: number;
      bestCategoryLabel: string | null;
    };
    streak: {
      currentStreak: number;
      longestStreak: number;
      lastQualifyingDate: string | null;
      todayCompleted: boolean;
      timezone: string;
    };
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
  "Student",
  "Researcher",
  "Software Engineer",
  "Founder / Entrepreneur",
  "Product Designer",
  "Independent Learner",
  "Educator",
];

const INTEREST_SUGGESTIONS = [
  "Artificial Intelligence",
  "System Design",
  "Algorithms",
  "Product Strategy",
  "Mathematics",
  "Economics",
  "Physics",
  "Writing",
];

const SKILL_SUGGESTIONS = [
  "Python",
  "TypeScript",
  "SQL",
  "Public Speaking",
  "Negotiation",
  "Data Analysis",
  "Research Synthesis",
];

export function ProfileView() {
  const { user, isPro, loading: authLoading } = useAuth();
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [username, setUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<"idle" | "checking" | "available" | "taken" | "invalid">("idle");
  const [displayName, setDisplayName] = useState("");
  const [photoURL, setPhotoURL] = useState("");
  const [headline, setHeadline] = useState("");
  const [occupationRole, setOccupationRole] = useState("");
  const [primaryGoal, setPrimaryGoal] = useState("");
  const [bio, setBio] = useState("");
  const [learningInterests, setLearningInterests] = useState<string[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [learningGoals, setLearningGoals] = useState<string[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [linkedin, setLinkedin] = useState("");
  const [github, setGithub] = useState("");
  const [instagram, setInstagram] = useState("");
  const [youtube, setYoutube] = useState("");

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [host, setHost] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setHost(window.location.host);
  }, []);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const payload = await workspaceRequest<ProfilePayload>(`profile?tz=${encodeURIComponent(tz)}`);
      setData(payload);
      setUsername(payload.profile.username || "");
      setDisplayName(payload.profile.displayName || user?.displayName || "");
      setPhotoURL(payload.profile.photoURL || user?.photoURL || "");
      setHeadline(payload.profile.headline || "");
      setOccupationRole(payload.profile.occupationRole || "");
      setPrimaryGoal(payload.profile.primaryGoal || "");
      setBio(payload.profile.bio || "");
      setLearningInterests(payload.profile.learningInterests || []);
      setSkills(payload.profile.skills || []);
      setLearningGoals(payload.profile.learningGoals || []);
      setSubjects(payload.profile.subjects || []);
      setLinkedin(payload.profile.socialLinks?.linkedin || "");
      setGithub(payload.profile.socialLinks?.github || "");
      setInstagram(payload.profile.socialLinks?.instagram || "");
      setYoutube(payload.profile.socialLinks?.youtube || "");
    } catch (err: any) {
      setError(err?.message || "Unable to load profile.");
    } finally {
      setLoading(false);
    }
  }, [user?.displayName, user?.photoURL]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadProfile();
    } else if (!authLoading && !user) {
      setLoading(false);
    }
  }, [authLoading, user, loadProfile]);

  useEffect(() => {
    const clean = username.trim().toLowerCase().replace(/^@+/, "");
    if (!clean || clean === (data?.profile.username || "").toLowerCase()) {
      setUsernameStatus("idle");
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(clean)) {
      setUsernameStatus("invalid");
      return;
    }
    setUsernameStatus("checking");
    const timer = setTimeout(async () => {
      try {
        const res = await workspaceRequest<{ available: boolean }>(
          `social?action=check_username&username=${encodeURIComponent(clean)}`
        );
        setUsernameStatus(res.available ? "available" : "taken");
      } catch {
        setUsernameStatus("idle");
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [username, data?.profile.username]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setNotice({ type: "err", text: "Please choose an image under 5 MB." });
      return;
    }
    setUploadingAvatar(true);
    setNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read image."));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error("Invalid image file."));
          img.onload = () => {
            const size = 192;
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext("2d");
            if (!ctx) return reject(new Error("Canvas unavailable."));
            const minSide = Math.min(img.width, img.height);
            const sx = (img.width - minSide) / 2;
            const sy = (img.height - minSide) / 2;
            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
            const encoded = canvas.toDataURL("image/jpeg", 0.82);
            if (encoded.length > 65000) {
              resolve(canvas.toDataURL("image/jpeg", 0.65));
            } else {
              resolve(encoded);
            }
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });
      setPhotoURL(dataUrl);
      setNotice({ type: "ok", text: "Profile photo ready. Click Save Profile to apply." });
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Could not process image." });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (usernameStatus === "taken" || usernameStatus === "invalid") {
      setNotice({ type: "err", text: "Please choose a valid, available username." });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const updated = await workspaceRequest<ProfilePayload>("profile", {
        method: "POST",
        body: {
          action: "update_profile",
          username: username.trim().toLowerCase().replace(/^@+/, ""),
          displayName: displayName.trim(),
          photoURL: photoURL.trim(),
          headline: headline.trim(),
          occupationRole: occupationRole.trim(),
          primaryGoal: primaryGoal.trim(),
          bio: bio.trim(),
          learningInterests,
          skills,
          learningGoals,
          subjects,
          socialLinks: {
            linkedin: linkedin.trim(),
            github: github.trim(),
            instagram: instagram.trim(),
            youtube: youtube.trim(),
          },
          timezone: tz,
        },
      });
      setData(updated);
      setNotice({ type: "ok", text: "Profile updated across Learning Allied." });
    } catch (err: any) {
      setNotice({ type: "err", text: err?.message || "Could not save profile." });
    } finally {
      setSaving(false);
    }
  };

  const resolvedName =
    displayName || data?.profile.displayName || user?.displayName || user?.email?.split("@")[0] || "Member";
  const initial = resolvedName.charAt(0).toUpperCase();
  const publicHandle = data?.profile.username || data?.profile.uid || "";

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[{ label: "Workspace", href: "/home" }, { label: "Profile" }]}
        actions={
          <>
            {publicHandle ? (
              <Link
                href={`/u/${encodeURIComponent(publicHandle)}`}
                className="ws-btn ws-btn-sm"
                aria-label="View Public Profile"
                title="View Public Profile"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span className="ws-btn-label">View Public Profile</span>
              </Link>
            ) : null}
            {publicHandle ? (
              <Link
                href={`/u/${encodeURIComponent(publicHandle)}/proof`}
                className="ws-btn ws-btn-sm ws-btn-primary"
                aria-label="Proof of Work Resume"
                title="Shareable Verified Proof-of-Work Resume"
              >
                <span className="ws-btn-label">Proof of Work</span>
              </Link>
            ) : null}
            <Link
              href="/welcome?edit=1"
              className="ws-btn ws-btn-sm ws-btn-ghost"
              aria-label="Personalize AI Onboarding"
              title="Personalize AI Onboarding"
            >
              <span className="ws-btn-label">AI Onboarding</span>
            </Link>
            <Link
              href="/settings"
              className="ws-btn ws-btn-sm ws-btn-ghost"
              aria-label="Privacy & Settings"
              title="Privacy & Settings"
            >
              <IconShield size={14} />
              <span className="ws-btn-label">Privacy &amp; Settings</span>
            </Link>
            <a
              href={getStudyUrl("/profile", host)}
              className="ws-btn ws-btn-sm ws-btn-ghost"
              aria-label="Study Profile"
              title="Study Profile"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 17 17 7M7 7h10v10" />
              </svg>
              <span className="ws-btn-label">Study Profile</span>
            </a>
          </>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container">
          {error ? <ErrorBanner message={error} onRetry={loadProfile} /> : null}

          {loading ? (
            <LoadingBlock rows={5} />
          ) : data ? (
            <div className="la-pub-profile">
              {/* Public-Facing Identity Banner */}
              <section className="ws-panel la-pub-hero-card">
                <div className="la-pub-banner" aria-hidden="true" />
                <div className="la-pub-hero-body">
                  <div className="la-pub-identity">
                    <div className="la-pub-avatar-wrap">
                      {photoURL ? (
                        <img src={photoURL} alt={resolvedName} className="la-pub-avatar-img" />
                      ) : (
                        <div className="la-pub-avatar-fallback">{initial}</div>
                      )}
                      <button
                        type="button"
                        className="la-avatar-upload-btn"
                        disabled={uploadingAvatar}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {uploadingAvatar ? "…" : "Change"}
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={handleAvatarUpload}
                      />
                    </div>
                    <div className="la-pub-meta">
                      <div className="la-pub-name-row">
                        <h1 className="la-pub-name">{resolvedName}</h1>
                        {data.profile.username ? (
                          <span className="la-pub-handle">@{data.profile.username}</span>
                        ) : (
                          <span className="la-pub-handle">Set a @username below</span>
                        )}
                        <span className={`ws-pill ${isPro ? "ws-pill-accent" : ""}`}>
                          {isPro ? "Pro" : "Free"}
                        </span>
                      </div>
                      <p className="la-pub-headline">
                        {headline || occupationRole || "Add a headline so friends know what you're learning."}
                      </p>
                    </div>
                  </div>

                  {/* Verified Stats Strip */}
                  <div className="la-pub-stats-row">
                    <Link href="/friends" className="la-pub-stat">
                      <span className="la-pub-stat-label">
                        <IconUsers size={13} /> Friends
                      </span>
                      <span className="la-pub-stat-val">{data.profile.friendsCount ?? 0}</span>
                    </Link>
                    <div className="la-pub-stat">
                      <span className="la-pub-stat-label">
                        <IconTrophy size={13} /> Best Live Practice
                      </span>
                      <span className="la-pub-stat-val">
                        {data.profile.crucibleStats?.highestScore !== null
                          ? `${data.profile.crucibleStats.highestScore}/100`
                          : "—"}
                      </span>
                    </div>
                    <div className="la-pub-stat">
                      <span className="la-pub-stat-label">
                        <IconFlame size={13} /> Streak
                      </span>
                      <span className="la-pub-stat-val">{data.profile.streak?.currentStreak ?? 0}d</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Edit Form */}
              <form className="ws-panel la-profile-edit-card" onSubmit={handleSave}>
                <div className="la-card-head" style={{ marginBottom: 14 }}>
                  <div>
                    <h2 className="la-card-title">Edit Learning Identity</h2>
                    <p className="la-card-caption">
                      Your username, interests, skills, and goals power friend discovery and collaboration.
                    </p>
                  </div>
                </div>

                <div className="la-split-2">
                  <div className="ws-field">
                    <label className="ws-label" htmlFor="profName">Display Name</label>
                    <input
                      id="profName"
                      type="text"
                      className="ws-input"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your name"
                      maxLength={100}
                    />
                  </div>

                  <div className="ws-field">
                    <label className="ws-label" htmlFor="profUsername">
                      Username <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>(unique handle)</span>
                    </label>
                    <div style={{ position: "relative" }}>
                      <input
                        id="profUsername"
                        type="text"
                        className="ws-input"
                        value={username}
                        onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                        placeholder="e.g. prem_jain"
                        maxLength={24}
                      />
                    </div>
                    {usernameStatus === "checking" ? (
                      <span className="la-field-hint">Checking availability…</span>
                    ) : usernameStatus === "available" ? (
                      <span className="la-field-hint is-ok">@{username} is available</span>
                    ) : usernameStatus === "taken" ? (
                      <span className="la-field-hint is-err">@{username} is already taken</span>
                    ) : usernameStatus === "invalid" ? (
                      <span className="la-field-hint is-err">Use 3–24 lowercase letters, numbers, or underscores</span>
                    ) : null}
                  </div>
                </div>

                <div className="la-split-2">
                  <div className="ws-field">
                    <label className="ws-label" htmlFor="profHeadline">Headline</label>
                    <input
                      id="profHeadline"
                      type="text"
                      className="ws-input"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder="e.g. CS Undergrad · Building AI & Distributed Systems"
                      maxLength={160}
                    />
                  </div>

                  <div className="ws-field">
                    <label className="ws-label" htmlFor="profRole">Role</label>
                    <input
                      id="profRole"
                      type="text"
                      list="la-role-suggestions"
                      className="ws-input"
                      value={occupationRole}
                      onChange={(e) => setOccupationRole(e.target.value)}
                      placeholder="Student, Researcher, Engineer…"
                      maxLength={100}
                    />
                    <datalist id="la-role-suggestions">
                      {SUGGESTED_ROLES.map((r) => (
                        <option key={r} value={r} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div className="ws-field">
                  <label className="ws-label" htmlFor="profBio">Bio</label>
                  <textarea
                    id="profBio"
                    className="ws-textarea"
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Share what you're studying, practicing, or hoping to build with peers."
                    maxLength={1000}
                  />
                </div>

                <div className="la-split-2">
                  <TagChipInput
                    label="Learning Interests"
                    placeholder="Add interest and press Enter…"
                    values={learningInterests}
                    onChange={setLearningInterests}
                    suggestions={INTEREST_SUGGESTIONS}
                  />
                  <TagChipInput
                    label="Skills Being Developed"
                    placeholder="Add skill and press Enter…"
                    values={skills}
                    onChange={setSkills}
                    suggestions={SKILL_SUGGESTIONS}
                  />
                </div>

                <div className="la-split-2">
                  <TagChipInput
                    label="Learning Goals"
                    placeholder="e.g. Crack FAANG system design…"
                    values={learningGoals}
                    onChange={setLearningGoals}
                    maxItems={8}
                  />
                  <TagChipInput
                    label="Subjects / Topics"
                    placeholder="e.g. Linear Algebra, Macroeconomics…"
                    values={subjects}
                    onChange={setSubjects}
                    maxItems={10}
                  />
                </div>

                <div style={{ marginTop: 4 }}>
                  <div className="ws-label" style={{ marginBottom: 10 }}>
                    Social &amp; Creator Profiles <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>(helps Chat &amp; Jarvis personalize your responses)</span>
                  </div>
                  <div className="la-split-2">
                    <div className="ws-field">
                      <label className="ws-label" htmlFor="profLinkedin">LinkedIn</label>
                      <input
                        id="profLinkedin"
                        type="text"
                        className="ws-input"
                        value={linkedin}
                        onChange={(e) => setLinkedin(e.target.value)}
                        placeholder="https://linkedin.com/in/username"
                        maxLength={180}
                      />
                    </div>
                    <div className="ws-field">
                      <label className="ws-label" htmlFor="profGithub">GitHub</label>
                      <input
                        id="profGithub"
                        type="text"
                        className="ws-input"
                        value={github}
                        onChange={(e) => setGithub(e.target.value)}
                        placeholder="https://github.com/username or @handle"
                        maxLength={180}
                      />
                    </div>
                    <div className="ws-field">
                      <label className="ws-label" htmlFor="profInstagram">Instagram</label>
                      <input
                        id="profInstagram"
                        type="text"
                        className="ws-input"
                        value={instagram}
                        onChange={(e) => setInstagram(e.target.value)}
                        placeholder="https://instagram.com/username or @handle"
                        maxLength={180}
                      />
                    </div>
                    <div className="ws-field">
                      <label className="ws-label" htmlFor="profYoutube">YouTube</label>
                      <input
                        id="profYoutube"
                        type="text"
                        className="ws-input"
                        value={youtube}
                        onChange={(e) => setYoutube(e.target.value)}
                        placeholder="https://youtube.com/@channel"
                        maxLength={180}
                      />
                    </div>
                  </div>
                </div>

                {notice ? (
                  <div className={`la-notice ${notice.type === "ok" ? "is-ok" : "is-err"}`}>
                    {notice.text}
                  </div>
                ) : null}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginTop: 8 }}>
                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    Best Live Practice Score ({data.profile.crucibleStats?.highestScore ?? "—"}) is verified from completed sessions and cannot be edited manually.
                  </span>
                  <button type="submit" className="ws-btn ws-btn-primary" disabled={saving}>
                    {saving ? "Saving…" : "Save Profile"}
                  </button>
                </div>
              </form>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
