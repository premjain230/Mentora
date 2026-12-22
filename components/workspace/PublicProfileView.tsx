"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { workspaceRequest } from "@/lib/workspace/client";
import {
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
} from "./UiPrimitives";
import {
  IconBan,
  IconCheck,
  IconEdit,
  IconFlame,
  IconFlag,
  IconMessageCircle,
  IconShield,
  IconTrophy,
  IconUserCheck,
  IconUserPlus,
  IconUsers,
  IconX,
} from "./SocialSvgs";

export interface PublicProfileData {
  uid: string;
  username: string | null;
  displayName: string;
  photoURL: string | null;
  headline?: string;
  occupationRole?: string;
  primaryGoal?: string;
  bio?: string;
  learningInterests?: string[];
  skills?: string[];
  learningGoals?: string[];
  subjects?: string[];
  friendsCount?: number | null;
  highestScore?: number | null;
  bestCategoryLabel?: string | null;
  completedSimulationsCount?: number | null;
  currentStreak?: number | null;
  longestStreak?: number | null;
  completedLessonsCount?: number | null;
  masteredConceptsCount?: number | null;
  achievements?: Array<{ id: string; title: string; detail: string }>;
  relationship: "self" | "friends" | "outgoing_request" | "incoming_request" | "none";
  pendingRequestId?: string | null;
  allowFriendRequests?: boolean;
  isPrivate?: boolean;
  isFriendsOnly?: boolean;
  createdAt?: string | null;
}

export function PublicProfileView({ identifier }: { identifier: string }) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<PublicProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"overview" | "achievements" | "about">("overview");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Inappropriate behavior");
  const [reportDetails, setReportDetails] = useState("");

  const load = useCallback(async () => {
    if (!identifier) return;
    setLoading(true);
    setError(null);
    try {
      const clean = decodeURIComponent(identifier).trim();
      const qs =
        clean.length > 24 || clean.includes("-")
          ? `action=public_profile&uid=${encodeURIComponent(clean)}`
          : `action=public_profile&username=${encodeURIComponent(clean)}`;
      const res = await workspaceRequest<{ profile: PublicProfileData }>(`social?${qs}`);
      setProfile(res.profile);
    } catch (err: any) {
      setError(err?.message || "Could not load this profile.");
    } finally {
      setLoading(false);
    }
  }, [identifier]);

  useEffect(() => {
    if (!authLoading && user) void load();
    else if (!authLoading && !user) setLoading(false);
  }, [authLoading, user, load]);

  const handleFriendAction = async (action: string, extra: Record<string, any> = {}) => {
    if (!profile) return;
    setBusy(true);
    setNotice(null);
    try {
      await workspaceRequest("social", {
        method: "POST",
        body: { action, ...extra },
      });
      await load();
    } catch (err: any) {
      setNotice(err?.message || "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleMessage = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      const res = await workspaceRequest<{ conversation: { id: string } }>("messages", {
        method: "POST",
        body: { action: "open_conversation", friendUid: profile.uid },
      });
      router.push(`/messages?c=${encodeURIComponent(res.conversation.id)}`);
    } catch (err: any) {
      setNotice(err?.message || "Could not open conversation.");
      setBusy(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    try {
      await workspaceRequest("social", {
        method: "POST",
        body: {
          action: "report_user",
          targetUid: profile.uid,
          reason: reportReason,
          details: reportDetails,
        },
      });
      setReportOpen(false);
      setReportDetails("");
      setNotice("Report submitted. Thank you for keeping Learning Allied safe.");
    } catch (err: any) {
      setNotice(err?.message || "Could not submit report.");
    } finally {
      setBusy(false);
    }
  };

  const initial = (profile?.displayName || "L").charAt(0).toUpperCase();

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[
          { label: "Friends", href: "/friends" },
          { label: profile?.username ? `@${profile.username}` : profile?.displayName || "Profile" },
        ]}
        actions={
          profile?.relationship === "self" ? (
            <Link
              href="/profile"
              className="ws-btn ws-btn-sm ws-btn-primary"
              aria-label="Edit Profile"
              title="Edit Profile"
            >
              <IconEdit size={14} />
              <span className="ws-btn-label">Edit Profile</span>
            </Link>
          ) : (
            <Link href="/friends" className="ws-btn ws-btn-sm" aria-label="Back to Friends" title="Back to Friends">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
              <span className="ws-btn-label">Back to Friends</span>
            </Link>
          )
        }
      />

      <div className="ws-scroll">
        <div className="ws-container">
          {error ? <ErrorBanner message={error} onRetry={load} /> : null}
          {notice ? (
            <div className="ws-panel" style={{ padding: "10px 14px", marginBottom: 14, fontSize: 13 }}>
              {notice}
            </div>
          ) : null}

          {loading ? (
            <LoadingBlock rows={5} />
          ) : profile ? (
            <div className="la-pub-profile">
              {/* Hero Banner + Identity Header */}
              <section className="ws-panel la-pub-hero-card">
                <div className="la-pub-banner" aria-hidden="true" />
                <div className="la-pub-hero-body">
                  <div className="la-pub-identity">
                    <div className="la-pub-avatar-wrap">
                      {profile.photoURL ? (
                        <img
                          src={profile.photoURL}
                          alt={profile.displayName}
                          className="la-pub-avatar-img"
                        />
                      ) : (
                        <div className="la-pub-avatar-fallback">{initial}</div>
                      )}
                    </div>
                    <div className="la-pub-meta">
                      <div className="la-pub-name-row">
                        <h1 className="la-pub-name">{profile.displayName}</h1>
                        {profile.username ? (
                          <span className="la-pub-handle">@{profile.username}</span>
                        ) : null}
                      </div>
                      {profile.headline ? (
                        <p className="la-pub-headline">{profile.headline}</p>
                      ) : profile.occupationRole ? (
                        <p className="la-pub-headline">{profile.occupationRole}</p>
                      ) : null}

                      {/* Action Buttons */}
                      <div className="la-pub-actions">
                        {profile.username ? (
                          <Link
                            href={`/u/${encodeURIComponent(profile.username)}/proof`}
                            className="ws-btn ws-btn-sm"
                          >
                            <span>Proof of Work ↗</span>
                          </Link>
                        ) : null}
                        {profile.relationship === "self" ? (
                          <Link href="/profile" className="ws-btn ws-btn-primary ws-btn-sm">
                            <IconEdit size={14} />
                            <span>Edit Profile</span>
                          </Link>
                        ) : profile.relationship === "friends" ? (
                          <>
                            <button
                              type="button"
                              className="ws-btn ws-btn-primary ws-btn-sm"
                              disabled={busy}
                              onClick={handleMessage}
                            >
                              <IconMessageCircle size={14} />
                              <span>Message</span>
                            </button>
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm"
                              disabled={busy}
                              onClick={() => handleFriendAction("remove_friend", { friendUid: profile.uid })}
                            >
                              <IconUserCheck size={14} />
                              <span>Friends</span>
                            </button>
                          </>
                        ) : profile.relationship === "outgoing_request" ? (
                          <button
                            type="button"
                            className="ws-btn ws-btn-sm"
                            disabled={busy}
                            onClick={() =>
                              handleFriendAction("cancel_request", { requestId: profile.pendingRequestId })
                            }
                          >
                            <IconX size={14} />
                            <span>Cancel Request</span>
                          </button>
                        ) : profile.relationship === "incoming_request" ? (
                          <>
                            <button
                              type="button"
                              className="ws-btn ws-btn-primary ws-btn-sm"
                              disabled={busy}
                              onClick={() =>
                                handleFriendAction("accept_request", { requestId: profile.pendingRequestId })
                              }
                            >
                              <IconCheck size={14} />
                              <span>Accept Friend</span>
                            </button>
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm"
                              disabled={busy}
                              onClick={() =>
                                handleFriendAction("reject_request", { requestId: profile.pendingRequestId })
                              }
                            >
                              <span>Decline</span>
                            </button>
                          </>
                        ) : profile.allowFriendRequests !== false ? (
                          <button
                            type="button"
                            className="ws-btn ws-btn-primary ws-btn-sm"
                            disabled={busy}
                            onClick={() => handleFriendAction("send_request", { toUid: profile.uid })}
                          >
                            <IconUserPlus size={14} />
                            <span>Add Friend</span>
                          </button>
                        ) : null}

                        {profile.relationship !== "self" ? (
                          <>
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm ws-btn-ghost"
                              title="Report user"
                              onClick={() => setReportOpen((v) => !v)}
                            >
                              <IconFlag size={14} />
                            </button>
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm ws-btn-ghost"
                              title="Block user"
                              disabled={busy}
                              onClick={() => handleFriendAction("block_user", { targetUid: profile.uid })}
                            >
                              <IconBan size={14} />
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Verified Right-Side Badges & Metrics Cluster (matching reference) */}
                  {!profile.isPrivate && !profile.isFriendsOnly ? (
                    <div className="la-pub-right-cluster">
                      <div className="la-pub-seals" aria-label="Verified learning badges">
                        <span className="la-pub-seal is-score" title="Best Live Practice Score">
                          {profile.highestScore ?? "—"}
                        </span>
                        <span className="la-pub-seal is-streak" title="Current Learning Streak">
                          {profile.currentStreak ?? 0}d
                        </span>
                        <span className="la-pub-seal is-lessons" title="Completed Skill Lessons">
                          {profile.completedLessonsCount ?? 0}
                        </span>
                      </div>
                      <div className="la-pub-stats-row">
                        {profile.friendsCount !== null && profile.friendsCount !== undefined ? (
                          <div className="la-pub-stat">
                            <span className="la-pub-stat-label">
                              <IconUsers size={13} /> Friends
                            </span>
                            <span className="la-pub-stat-val">{profile.friendsCount}</span>
                          </div>
                        ) : null}
                        <div className="la-pub-stat">
                          <span className="la-pub-stat-label">
                            <IconTrophy size={13} /> Best Score
                          </span>
                          <span className="la-pub-stat-val">
                            {profile.highestScore !== null && profile.highestScore !== undefined
                              ? `${profile.highestScore}`
                              : "—"}
                          </span>
                        </div>
                        <div className="la-pub-stat">
                          <span className="la-pub-stat-label">
                            <IconFlame size={13} /> Streak
                          </span>
                          <span className="la-pub-stat-val">{profile.currentStreak ?? 0}d</span>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </section>

              {reportOpen ? (
                <form className="ws-panel la-pub-report-box" onSubmit={handleReportSubmit}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ fontSize: 13.5 }}>Report {profile.displayName}</strong>
                    <button type="button" className="ws-btn ws-btn-sm ws-btn-ghost" onClick={() => setReportOpen(false)}>
                      <IconX size={14} />
                    </button>
                  </div>
                  <select
                    className="ws-select"
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                  >
                    <option value="Inappropriate behavior">Inappropriate behavior</option>
                    <option value="Spam or unwanted contact">Spam or unwanted contact</option>
                    <option value="Harassment or bullying">Harassment or bullying</option>
                    <option value="Impersonation">Impersonation</option>
                  </select>
                  <textarea
                    className="ws-textarea"
                    rows={2}
                    placeholder="Optional details..."
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                  />
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                    <button type="submit" className="ws-btn ws-btn-sm ws-btn-primary" disabled={busy}>
                      Submit Report
                    </button>
                  </div>
                </form>
              ) : null}

              {profile.isPrivate || profile.isFriendsOnly ? (
                <div className="ws-panel" style={{ padding: 32, textAlign: "center" }}>
                  <IconShield size={24} />
                  <h2 style={{ margin: "10px 0 6px", fontSize: 16 }}>
                    {profile.isPrivate ? "This profile is private" : "Friends-only profile"}
                  </h2>
                  <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)" }}>
                    {profile.isPrivate
                      ? "This learner keeps their profile details private."
                      : "Connect as friends to view their learning interests, achievements, and Live Practice scores."}
                  </p>
                </div>
              ) : (
                <>
                  {/* Tabs */}
                  <div className="la-pub-tabs" role="tablist">
                    {(
                      [
                        { id: "overview", label: "Overview" },
                        { id: "achievements", label: `Achievements (${profile.achievements?.length || 0})` },
                        { id: "about", label: "About" },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={tab === t.id}
                        className={`la-pub-tab ${tab === t.id ? "is-active" : ""}`}
                        onClick={() => setTab(t.id)}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {tab === "overview" ? (
                    <div className="la-pub-grid la-pub-grid-3">
                      {/* Verified Live Practice Card */}
                      <section className="ws-panel la-pub-card">
                        <div className="la-pub-card-head">
                          <IconTrophy size={16} />
                          <h3>Verified Live Practice</h3>
                        </div>
                        {profile.highestScore !== null && profile.highestScore !== undefined ? (
                          <div className="la-pub-score-box">
                            <div className="la-score-ring">{profile.highestScore}</div>
                            <div>
                              <div className="la-pub-score-title">
                                Personal Best · {profile.bestCategoryLabel || "Live Practice"}
                              </div>
                              <div className="la-pub-score-sub">
                                {profile.completedSimulationsCount || 1} verified completed session
                                {(profile.completedSimulationsCount || 1) === 1 ? "" : "s"}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <p className="la-pub-muted">
                            No completed Live Practice sessions yet.
                          </p>
                        )}
                      </section>

                      {/* Learning Goals Card */}
                      <section className="ws-panel la-pub-card">
                        <div className="la-pub-card-head">
                          <h3>Learning Goals</h3>
                        </div>
                        {profile.learningGoals?.length || profile.primaryGoal ? (
                          <ul className="la-pub-goal-list">
                            {profile.primaryGoal ? <li>{profile.primaryGoal}</li> : null}
                            {(profile.learningGoals || []).map((g) => (
                              <li key={g}>{g}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="la-pub-muted">No learning goals listed yet.</p>
                        )}
                      </section>

                      {/* Interests & Skills */}
                      <section className="ws-panel la-pub-card la-pub-card-span">
                        <div className="la-pub-card-head">
                          <h3>Interests &amp; Skills</h3>
                        </div>
                        {profile.learningInterests?.length || profile.skills?.length || profile.subjects?.length ? (
                          <div className="la-pub-tags-wrap">
                            {(profile.learningInterests || []).map((tag) => (
                              <span key={`int-${tag}`} className="la-tag-chip is-readonly">
                                {tag}
                              </span>
                            ))}
                            {(profile.skills || []).map((tag) => (
                              <span key={`sk-${tag}`} className="la-tag-chip is-readonly is-skill">
                                {tag}
                              </span>
                            ))}
                            {(profile.subjects || []).map((tag) => (
                              <span key={`sub-${tag}`} className="la-tag-chip is-readonly">
                                {tag}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="la-pub-muted">No interests or skills added yet.</p>
                        )}
                      </section>
                    </div>
                  ) : null}

                  {tab === "achievements" ? (
                    profile.achievements?.length ? (
                      <div className="la-pub-grid">
                        {profile.achievements.map((a) => (
                          <div key={a.id} className="ws-panel la-pub-card">
                            <div className="la-pub-card-head">
                              <IconTrophy size={15} />
                              <h3>{a.title}</h3>
                            </div>
                            <p className="la-pub-muted" style={{ marginTop: 6 }}>{a.detail}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <EmptyState
                        title="No verified achievements yet"
                        description="Achievements appear automatically from completed Live Practice sessions, Skill Lab lessons, and learning streaks."
                      />
                    )
                  ) : null}

                  {tab === "about" ? (
                    <section className="ws-panel la-pub-card">
                      <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>About {profile.displayName}</h3>
                      <p style={{ margin: "0 0 16px", fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                        {profile.bio || "No bio provided yet."}
                      </p>
                      <div className="la-pub-about-grid">
                        <div>
                          <span className="la-pub-about-label">Role</span>
                          <span>{profile.occupationRole || "Learner"}</span>
                        </div>
                        <div>
                          <span className="la-pub-about-label">Longest Streak</span>
                          <span>{profile.longestStreak ?? 0} days</span>
                        </div>
                        <div>
                          <span className="la-pub-about-label">Skills Completed</span>
                          <span>{profile.completedLessonsCount ?? 0} lessons</span>
                        </div>
                      </div>
                    </section>
                  ) : null}
                </>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
