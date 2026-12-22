"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import {
  isOnboardingCompleted,
  persistWelcomeCompleted,
  setLocalOnboardingCompleted,
} from "@/lib/auth-flow";
import { workspaceRequest } from "@/lib/workspace/client";
import "@/css/onboarding-dona.css";

interface ProfileResponse {
  profile: {
    displayName?: string;
    username?: string;
    skills?: string[];
    learningInterests?: string[];
    learningGoals?: string[];
    socialLinks?: {
      linkedin?: string;
      github?: string;
      instagram?: string;
      youtube?: string;
    };
  };
}

const SKILL_PRESETS = [
  "Python",
  "TypeScript",
  "AI & ML",
  "System Design",
  "UI/UX Design",
  "Data Analysis",
  "Public Speaking",
  "Writing",
];

const INTEREST_PRESETS = [
  "Artificial Intelligence",
  "Startups & Product",
  "Software Engineering",
  "Mathematics",
  "Content Creation",
  "Finance & Markets",
  "Research Synthesis",
  "Productivity",
];

const GOAL_PRESETS = [
  "Ship an AI product",
  "Master system design",
  "Grow my creator channel",
  "Land a top engineering role",
  "Build daily learning habits",
  "Automate my workflow",
];

export default function WelcomeOnboardingPage() {
  const router = useRouter();
  const { user, userData, loading: authLoading, patchUserData } = useAuth();

  const [step, setStep] = useState(0);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Step 1: Identity
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [initialUsername, setInitialUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState<
    "idle" | "checking" | "available" | "taken" | "invalid"
  >("idle");

  // Step 2: Skills Being Developed & Learning Interests
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState("");
  const [learningInterests, setLearningInterests] = useState<string[]>([]);
  const [interestInput, setInterestInput] = useState("");

  // Step 3: Learning Goals
  const [learningGoals, setLearningGoals] = useState<string[]>([]);
  const [goalInput, setGoalInput] = useState("");

  // Step 4: Social & Creator Profiles
  const [linkedin, setLinkedin] = useState("");
  const [github, setGithub] = useState("");
  const [instagram, setInstagram] = useState("");
  const [youtube, setYoutube] = useState("");

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!user.emailVerified) {
      router.replace("/verify-email");
      return;
    }

    const isEditMode =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("edit") === "1";

    if (!isEditMode && isOnboardingCompleted(user.uid, userData)) {
      router.replace("/home");
      // Hard navigation fallback in case SPA transition stalls.
      const navTimer = window.setTimeout(() => {
        if (window.location.pathname === "/welcome") {
          window.location.replace("/home");
        }
      }, 1500);
      return () => window.clearTimeout(navTimer);
    }

    // Pre-fill immediately from AuthContext so the user never stares at a loading screen.
    setDisplayName((prev) => prev || userData?.displayName || user.displayName || "");
    setLoadingProfile(false);
  }, [authLoading, user, userData, router]);

  // Hydrate full profile from server once per signed-in user (never cancelled by userData updates).
  const loadedForUidRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (authLoading || !user || !user.emailVerified) return;
    if (loadedForUidRef.current === user.uid) return;
    loadedForUidRef.current = user.uid;

    let cancelled = false;
    workspaceRequest<ProfileResponse>("profile")
      .then((res) => {
        if (cancelled) return;
        const p = res.profile || {};
        if (p.displayName) setDisplayName(p.displayName);
        if (p.username) {
          setUsername(p.username);
          setInitialUsername(p.username);
        }
        if (Array.isArray(p.skills) && p.skills.length) setSkills(p.skills);
        if (Array.isArray(p.learningInterests) && p.learningInterests.length) {
          setLearningInterests(p.learningInterests);
        }
        if (Array.isArray(p.learningGoals) && p.learningGoals.length) {
          setLearningGoals(p.learningGoals);
        }
        if (p.socialLinks?.linkedin) setLinkedin(p.socialLinks.linkedin);
        if (p.socialLinks?.github) setGithub(p.socialLinks.github);
        if (p.socialLinks?.instagram) setInstagram(p.socialLinks.instagram);
        if (p.socialLinks?.youtube) setYoutube(p.socialLinks.youtube);
      })
      .catch(() => {
        /* Safe to ignore: form is already usable from AuthContext data */
      })
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  useEffect(() => {
    const clean = username.trim().toLowerCase().replace(/^@+/, "");
    if (!clean || clean === initialUsername.toLowerCase()) {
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
    }, 300);
    return () => clearTimeout(timer);
  }, [username, initialUsername]);

  const toggleItem = (
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    item: string,
    max: number
  ) => {
    setErrorMsg("");
    if (list.includes(item)) {
      setList(list.filter((x) => x !== item));
      return;
    }
    if (list.length >= max) {
      setErrorMsg(`You can select up to ${max} items here.`);
      return;
    }
    setList([...list, item]);
  };

  const addCustomItem = (
    value: string,
    clear: () => void,
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    max: number
  ) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (list.some((x) => x.toLowerCase() === trimmed.toLowerCase())) {
      clear();
      return;
    }
    if (list.length >= max) {
      setErrorMsg(`You can add up to ${max} items here.`);
      return;
    }
    setList([...list, trimmed]);
    clear();
    setErrorMsg("");
  };

  const handleNext = () => {
    setErrorMsg("");
    if (step === 0) {
      if (!displayName.trim()) {
        setErrorMsg("Please enter your display name.");
        return;
      }
      if (usernameStatus === "taken" || usernameStatus === "invalid") {
        setErrorMsg("Please choose a valid, available username.");
        return;
      }
    }
    setStep((s) => Math.min(3, s + 1));
  };

  const handleFinish = async () => {
    if (!user) {
      router.replace("/login");
      return;
    }
    if (usernameStatus === "taken" || usernameStatus === "invalid") {
      setStep(0);
      setErrorMsg("Please choose a valid, available username.");
      return;
    }
    setSaving(true);
    setErrorMsg("");
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const profilePayload = {
      displayName: displayName.trim() || user.displayName || "Member",
      skills,
      learningInterests,
      learningGoals,
      socialLinks: {
        linkedin: linkedin.trim(),
        github: github.trim(),
        instagram: instagram.trim(),
        youtube: youtube.trim(),
      },
      personalizationCompleted: true,
      timezone: tz,
    };
    try {
      await workspaceRequest("profile", {
        method: "POST",
        body: {
          action: "update_profile",
          username: username.trim().toLowerCase().replace(/^@+/, ""),
          ...profilePayload,
        },
      });
    } catch (err: any) {
      // Only stop on explicit username validation/conflict errors.
      if (err?.status === 400 || err?.status === 409) {
        setStep(0);
        setErrorMsg(err?.message || "Please choose a valid, available username.");
        setSaving(false);
        return;
      }
      // Fallback: persist completion directly to Firestore so users never get stuck on /welcome.
      try {
        await persistWelcomeCompleted(user, profilePayload);
      } catch (fbErr: any) {
        console.warn("Fallback welcome persistence failed:", fbErr);
      }
    }
    setLocalOnboardingCompleted(user.uid);
    patchUserData({ personalizationCompleted: true });
    router.replace("/home");
    setSaving(false);
  };

  const handleSkip = async () => {
    if (!user) {
      router.replace("/login");
      return;
    }
    setSaving(true);
    setErrorMsg("");
    try {
      await persistWelcomeCompleted(user);
    } catch (err) {
      console.warn("Could not persist skip flag to Firestore:", err);
      // Best-effort server write as secondary fallback.
      await workspaceRequest("profile", {
        method: "POST",
        body: {
          action: "update_profile",
          personalizationCompleted: true,
        },
      }).catch(() => {});
    }
    setLocalOnboardingCompleted(user.uid);
    patchUserData({ personalizationCompleted: true });
    router.replace("/home");
    setSaving(false);
  };

  if (authLoading || loadingProfile) {
    return (
      <div className="dona-ob-root">
        <div className="dona-ob-card" style={{ padding: 48, alignItems: "center", textAlign: "center" }}>
          <div style={{ fontSize: 14, color: "#6b7280", fontWeight: 500 }}>
            Loading your profile…
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="dona-ob-root">
      <div className="dona-ob-card" role="region" aria-label="Personalization Onboarding">
        {/* Pastel Mesh Header (Dona style) */}
        <div className={`dona-ob-hero is-step-${step}`}>
          {step === 0 && (
            <div className="dona-ob-squircle" aria-hidden="true">
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="4" width="16" height="16" rx="5" />
              </svg>
            </div>
          )}

          {step === 1 && (
            <div className="dona-ob-keycaps" aria-hidden="true">
              <div className="dona-ob-keycap">⌘</div>
              <div className="dona-ob-keycap">AI</div>
            </div>
          )}

          {step === 2 && (
            <div className="dona-ob-minicard" aria-hidden="true">
              <div className="dona-ob-minicard-row">
                <span>🎯 Focus</span>
                <span style={{ color: "#9ca3af" }}>{skills.length || 3}</span>
              </div>
              <div className="dona-ob-minicard-row is-highlight">
                <span>✨ Learning Goals</span>
                <span>{learningGoals.length || 2}</span>
              </div>
              <div className="dona-ob-minicard-row">
                <span>🧭 Interests</span>
                <span style={{ color: "#9ca3af" }}>{learningInterests.length || 4}</span>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="dona-ob-squircle" aria-hidden="true" style={{ color: "#0084ff" }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
          )}
        </div>

        {/* Card Body */}
        <div className="dona-ob-body">
          {step === 0 && (
            <>
              <h1 className="dona-ob-title">Welcome to Learning Allied</h1>
              <p className="dona-ob-desc">
                Personalize your profile so Chat and Jarvis understand who you are from the very first message.
              </p>

              <div className="dona-ob-fields">
                <div className="dona-ob-field">
                  <label className="dona-ob-label" htmlFor="obDisplayName">
                    Display Name
                  </label>
                  <input
                    id="obDisplayName"
                    type="text"
                    className="dona-ob-input"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Prem Jain"
                    maxLength={80}
                  />
                </div>

                <div className="dona-ob-field">
                  <label className="dona-ob-label" htmlFor="obUsername">
                    <span>Username</span>
                    <span className="dona-ob-label-hint">optional handle</span>
                  </label>
                  <input
                    id="obUsername"
                    type="text"
                    className="dona-ob-input"
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))
                    }
                    placeholder="e.g. prem_jain"
                    maxLength={24}
                  />
                  {usernameStatus === "checking" && (
                    <span className="dona-ob-status" style={{ color: "#6b7280" }}>
                      Checking availability…
                    </span>
                  )}
                  {usernameStatus === "available" && (
                    <span className="dona-ob-status is-ok">@{username} is available</span>
                  )}
                  {usernameStatus === "taken" && (
                    <span className="dona-ob-status is-err">@{username} is already taken</span>
                  )}
                  {usernameStatus === "invalid" && (
                    <span className="dona-ob-status is-err">
                      Use 3–24 lowercase letters, numbers, or underscores.
                    </span>
                  )}
                </div>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <h1 className="dona-ob-title">Skills &amp; Interests</h1>
              <p className="dona-ob-desc">
                Select or add what you are building and exploring so AI tailors examples and depth to you.
              </p>

              <div className="dona-ob-fields">
                <div className="dona-ob-field">
                  <label className="dona-ob-label">
                    <span>Skills Being Developed</span>
                    <span className="dona-ob-label-hint">{skills.length}/15</span>
                  </label>
                  <div className="dona-ob-chips">
                    {Array.from(new Set([...SKILL_PRESETS, ...skills])).map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`dona-ob-chip ${skills.includes(s) ? "is-selected" : ""}`}
                        onClick={() => toggleItem(skills, setSkills, s, 15)}
                      >
                        {skills.includes(s) ? "✓ " : "+ "}
                        {s}
                      </button>
                    ))}
                  </div>
                  <div className="dona-ob-custom-row">
                    <input
                      type="text"
                      className="dona-ob-input"
                      value={skillInput}
                      onChange={(e) => setSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addCustomItem(skillInput, () => setSkillInput(""), skills, setSkills, 15);
                        }
                      }}
                      placeholder="Add custom skill…"
                      maxLength={48}
                    />
                    <button
                      type="button"
                      className="dona-ob-add-btn"
                      onClick={() =>
                        addCustomItem(skillInput, () => setSkillInput(""), skills, setSkills, 15)
                      }
                    >
                      Add
                    </button>
                  </div>
                </div>

                <div className="dona-ob-field">
                  <label className="dona-ob-label">
                    <span>Learning Interests</span>
                    <span className="dona-ob-label-hint">{learningInterests.length}/15</span>
                  </label>
                  <div className="dona-ob-chips">
                    {Array.from(new Set([...INTEREST_PRESETS, ...learningInterests])).map((item) => (
                      <button
                        key={item}
                        type="button"
                        className={`dona-ob-chip ${learningInterests.includes(item) ? "is-selected" : ""}`}
                        onClick={() => toggleItem(learningInterests, setLearningInterests, item, 15)}
                      >
                        {learningInterests.includes(item) ? "✓ " : "+ "}
                        {item}
                      </button>
                    ))}
                  </div>
                  <div className="dona-ob-custom-row">
                    <input
                      type="text"
                      className="dona-ob-input"
                      value={interestInput}
                      onChange={(e) => setInterestInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addCustomItem(
                            interestInput,
                            () => setInterestInput(""),
                            learningInterests,
                            setLearningInterests,
                            15
                          );
                        }
                      }}
                      placeholder="Add custom interest…"
                      maxLength={48}
                    />
                    <button
                      type="button"
                      className="dona-ob-add-btn"
                      onClick={() =>
                        addCustomItem(
                          interestInput,
                          () => setInterestInput(""),
                          learningInterests,
                          setLearningInterests,
                          15
                        )
                      }
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h1 className="dona-ob-title">Your Learning Goals</h1>
              <p className="dona-ob-desc">
                Share what you want to accomplish next. Your goals are saved to your profile for personalized guidance.
              </p>

              <div className="dona-ob-fields">
                <div className="dona-ob-field">
                  <label className="dona-ob-label">
                    <span>Learning Goals</span>
                    <span className="dona-ob-label-hint">{learningGoals.length}/10</span>
                  </label>
                  <div className="dona-ob-chips">
                    {Array.from(new Set([...GOAL_PRESETS, ...learningGoals])).map((g) => (
                      <button
                        key={g}
                        type="button"
                        className={`dona-ob-chip ${learningGoals.includes(g) ? "is-selected" : ""}`}
                        onClick={() => toggleItem(learningGoals, setLearningGoals, g, 10)}
                      >
                        {learningGoals.includes(g) ? "✓ " : "+ "}
                        {g}
                      </button>
                    ))}
                  </div>
                  <div className="dona-ob-custom-row">
                    <input
                      type="text"
                      className="dona-ob-input"
                      value={goalInput}
                      onChange={(e) => setGoalInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addCustomItem(
                            goalInput,
                            () => setGoalInput(""),
                            learningGoals,
                            setLearningGoals,
                            10
                          );
                        }
                      }}
                      placeholder="Type a personal goal and press Add…"
                      maxLength={100}
                    />
                    <button
                      type="button"
                      className="dona-ob-add-btn"
                      onClick={() =>
                        addCustomItem(
                          goalInput,
                          () => setGoalInput(""),
                          learningGoals,
                          setLearningGoals,
                          10
                        )
                      }
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h1 className="dona-ob-title">Connect Your World</h1>
              <p className="dona-ob-desc">
                Add your LinkedIn, GitHub, Instagram, or YouTube so AI understands your work, projects, and style.
              </p>

              <div className="dona-ob-fields">
                <div className="dona-ob-social-grid">
                  <div className="dona-ob-field">
                    <label className="dona-ob-label" htmlFor="obLinkedin">
                      LinkedIn
                    </label>
                    <input
                      id="obLinkedin"
                      type="text"
                      className="dona-ob-input"
                      value={linkedin}
                      onChange={(e) => setLinkedin(e.target.value)}
                      placeholder="linkedin.com/in/you"
                      maxLength={180}
                    />
                  </div>
                  <div className="dona-ob-field">
                    <label className="dona-ob-label" htmlFor="obGithub">
                      GitHub
                    </label>
                    <input
                      id="obGithub"
                      type="text"
                      className="dona-ob-input"
                      value={github}
                      onChange={(e) => setGithub(e.target.value)}
                      placeholder="github.com/you or @you"
                      maxLength={180}
                    />
                  </div>
                  <div className="dona-ob-field">
                    <label className="dona-ob-label" htmlFor="obInstagram">
                      Instagram
                    </label>
                    <input
                      id="obInstagram"
                      type="text"
                      className="dona-ob-input"
                      value={instagram}
                      onChange={(e) => setInstagram(e.target.value)}
                      placeholder="@yourhandle"
                      maxLength={180}
                    />
                  </div>
                  <div className="dona-ob-field">
                    <label className="dona-ob-label" htmlFor="obYoutube">
                      YouTube
                    </label>
                    <input
                      id="obYoutube"
                      type="text"
                      className="dona-ob-input"
                      value={youtube}
                      onChange={(e) => setYoutube(e.target.value)}
                      placeholder="youtube.com/@channel"
                      maxLength={180}
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="dona-ob-status is-err"
              style={{ marginBottom: 14, fontWeight: 500 }}
            >
              {errorMsg}
            </div>
          )}

          <div className="dona-ob-actions">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {step < 3 ? (
                <button type="button" className="dona-ob-cta" onClick={handleNext}>
                  Continue
                </button>
              ) : (
                <button
                  type="button"
                  className="dona-ob-cta"
                  disabled={saving}
                  onClick={() => void handleFinish()}
                >
                  {saving ? "Saving…" : "Finish & Personalize"}
                </button>
              )}

              {step > 0 && (
                <button
                  type="button"
                  className="dona-ob-secondary"
                  onClick={() => {
                    setErrorMsg("");
                    setStep((s) => Math.max(0, s - 1));
                  }}
                >
                  Back
                </button>
              )}
            </div>

            <button
              type="button"
              className="dona-ob-secondary"
              disabled={saving}
              onClick={() => void handleSkip()}
            >
              Skip
            </button>
          </div>

          <div className="dona-ob-dots" role="tablist" aria-label="Onboarding steps">
            {[0, 1, 2, 3].map((idx) => (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={step === idx}
                aria-label={`Step ${idx + 1}`}
                className={`dona-ob-dot ${step === idx ? "is-active" : ""}`}
                onClick={() => {
                  setErrorMsg("");
                  setStep(idx);
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
