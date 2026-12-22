"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthContext";
import { workspaceRequest } from "@/lib/workspace/client";
import {
  EmptyState,
  ErrorBanner,
  LoadingBlock,
  WorkspaceTopbar,
  formatRelativeDate,
} from "./UiPrimitives";
import {
  IconCheck,
  IconFolderPlus,
  IconMessageCircle,
  IconSearch,
  IconSparkles,
  IconUserPlus,
  IconUsers,
  IconX,
} from "./SocialSvgs";

interface UserSummary {
  uid: string;
  username: string | null;
  displayName: string;
  photoURL: string | null;
  headline?: string;
  occupationRole?: string;
  learningInterests?: string[];
  skills?: string[];
  reason?: string;
  matchReason?: string;
  relationship?: string;
  isOnline?: boolean;
  presenceStatus?: "online" | "offline" | "hidden" | "unavailable";
  lastActiveAt?: string | null;
}

interface IncomingReq {
  id: string;
  fromUid: string;
  fromUser: UserSummary;
  createdAt: string | null;
}

interface OutgoingReq {
  id: string;
  toUid: string;
  toUser: UserSummary;
  createdAt: string | null;
}

interface SocialOverview {
  friends: UserSummary[];
  incomingRequests: IncomingReq[];
  outgoingRequests: OutgoingReq[];
  suggestedFriends: UserSummary[];
}

type FriendsTab = "friends" | "requests" | "sent" | "suggested";

export function FriendsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const initialTab = (searchParams?.get("tab") as FriendsTab) || "friends";
  const [tab, setTab] = useState<FriendsTab>(
    ["friends", "requests", "sent", "suggested"].includes(initialTab) ? initialTab : "friends"
  );
  const [data, setData] = useState<SocialOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  // Exact + related learner search
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [exactMatch, setExactMatch] = useState<UserSummary | null>(null);
  const [relatedUsers, setRelatedUsers] = useState<UserSummary[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Quick filter for My Friends
  const [friendFilter, setFriendFilter] = useState("");
  const [swapTeach, setSwapTeach] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return window.localStorage.getItem("la_swap_teach") || "";
    } catch {
      return "";
    }
  });
  const [swapLearn, setSwapLearn] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return window.localStorage.getItem("la_swap_learn") || "";
    } catch {
      return "";
    }
  });
  const [swapCopied, setSwapCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await workspaceRequest<SocialOverview>("social?action=overview");
      setData(res);
    } catch (err: any) {
      setError(err?.message || "Could not load friends.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      void load();
      void workspaceRequest("social", {
        method: "POST",
        body: { action: "mark_notifications_read" },
      }).catch(() => {});
    } else if (!authLoading && !user) {
      setLoading(false);
    }
  }, [authLoading, user, load]);

  const runSearch = useCallback(async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) {
      setExactMatch(null);
      setRelatedUsers([]);
      setHasSearched(false);
      setSearchError(null);
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const res = await workspaceRequest<{ exactMatch: UserSummary | null; relatedUsers: UserSummary[] }>(
        `social?action=search_users&q=${encodeURIComponent(q)}`
      );
      setExactMatch(res.exactMatch || null);
      setRelatedUsers(res.relatedUsers || []);
      setHasSearched(true);
    } catch (err: any) {
      setSearchError(err?.message || "Search failed.");
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    if (!searchQuery.trim()) {
      setExactMatch(null);
      setRelatedUsers([]);
      setHasSearched(false);
      return;
    }
    const timer = setTimeout(() => {
      void runSearch(searchQuery);
    }, 260);
    return () => clearTimeout(timer);
  }, [searchQuery, user, runSearch]);

  const handleExactSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearch(searchQuery);
  };

  const runAction = async (id: string, action: string, body: Record<string, any>) => {
    setBusyId(id);
    setNotice(null);
    try {
      await workspaceRequest("social", { method: "POST", body: { action, ...body } });
      await load();
      if (action === "send_request") {
        if (exactMatch?.uid === id) setExactMatch({ ...exactMatch, relationship: "outgoing_request" });
        setRelatedUsers((prev) =>
          prev.map((u) => (u.uid === id ? { ...u, relationship: "outgoing_request" } : u))
        );
      }
    } catch (err: any) {
      setNotice(err?.message || "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  const openChatWith = async (friendUid: string) => {
    setBusyId(friendUid);
    try {
      const res = await workspaceRequest<{ conversation: { id: string } }>("messages", {
        method: "POST",
        body: { action: "open_conversation", friendUid },
      });
      router.push(`/messages?c=${encodeURIComponent(res.conversation.id)}`);
    } catch (err: any) {
      setNotice(err?.message || "Could not open chat.");
      setBusyId(null);
    }
  };

  const handleInviteFriend = async () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://www.learningallied.world";
    const inviteUrl = `${origin}/signup${user?.uid ? `?ref=${encodeURIComponent(user.uid)}` : ""}`;
    const shareText = `Study with me on Learning Allied — we can share AI chats, voice call, and run Live Practice simulations together: ${inviteUrl}`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "Join me on Learning Allied",
          text: "Study with me on Learning Allied — AI Chat, Voice Tutor, and Live Practice!",
          url: inviteUrl,
        });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setNotice("Invite link copied! Paste it in WhatsApp, Discord, or Instagram to invite a friend.");
    } catch {
      setNotice(`Share this link with a friend: ${inviteUrl}`);
    }
  };

  const filteredFriends = (data?.friends || []).filter((f) => {
    if (!friendFilter.trim()) return true;
    const q = friendFilter.toLowerCase();
    return (
      f.displayName.toLowerCase().includes(q) ||
      (f.username || "").toLowerCase().includes(q) ||
      (f.headline || "").toLowerCase().includes(q)
    );
  });

  const visibleSuggested = (data?.suggestedFriends || []).filter(
    (s) => !dismissedIds.has(s.uid)
  );

  const renderAvatar = (u: UserSummary, sizeClass = "") => {
    if (u.photoURL) {
      return <img src={u.photoURL} alt={u.displayName} className={`ig-people-avatar ${sizeClass}`} />;
    }
    return (
      <div className={`ig-people-avatar-fallback ${sizeClass}`}>
        {(u.displayName || "L").charAt(0).toUpperCase()}
      </div>
    );
  };

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[{ label: "Workspace", href: "/home" }, { label: "Friends" }]}
        actions={
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              onClick={handleInviteFriend}
              aria-label="Invite Friend"
              title="Invite Friend"
            >
              <IconUserPlus size={14} />
              <span className="ws-btn-label">Invite Friend</span>
            </button>
            <Link
              href="/messages"
              className="ws-btn ws-btn-sm"
              aria-label="Messages"
              title="Messages"
            >
              <IconMessageCircle size={14} />
              <span className="ws-btn-label">Messages</span>
            </Link>
            <Link
              href="/collab"
              className="ws-btn ws-btn-sm ws-btn-primary"
              aria-label="Shared Spaces"
              title="Shared Spaces"
            >
              <IconFolderPlus size={14} />
              <span className="ws-btn-label">Shared Spaces</span>
            </Link>
          </div>
        }
      />

      <div className="ws-scroll">
        <div className="ig-people-container">
          {/* Peer Skill Swap Matcher */}
          <div
            className="ws-panel"
            style={{
              padding: "12px 14px",
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", flex: 1, minWidth: 240 }}>
              <span className="ws-pill ws-pill-accent">Skill Swap</span>
              <input
                type="text"
                className="ws-input"
                style={{ width: 150, padding: "5px 9px", fontSize: 12.5 }}
                placeholder="I can teach..."
                value={swapTeach}
                onChange={(e) => {
                  setSwapTeach(e.target.value);
                  try {
                    window.localStorage.setItem("la_swap_teach", e.target.value);
                  } catch {}
                }}
              />
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>⇄</span>
              <input
                type="text"
                className="ws-input"
                style={{ width: 150, padding: "5px 9px", fontSize: 12.5 }}
                placeholder="Want to learn..."
                value={swapLearn}
                onChange={(e) => {
                  setSwapLearn(e.target.value);
                  try {
                    window.localStorage.setItem("la_swap_learn", e.target.value);
                  } catch {}
                }}
              />
              {swapLearn.trim() && data?.friends?.length ? (
                <span style={{ fontSize: 12, color: "#34d399", fontWeight: 600 }}>
                  {(() => {
                    const q = swapLearn.trim().toLowerCase();
                    const match = data.friends.find((f) =>
                      (f.skills || []).some((s) => s.toLowerCase().includes(q))
                    );
                    return match ? `Match: ${match.displayName}` : "Invite a friend to swap!";
                  })()}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              className="ws-btn ws-btn-sm"
              onClick={async () => {
                const msg = `Want to do a 30-min Skill Swap on Learning Allied? I can teach ${swapTeach.trim() || "my best skill"} and I'm learning ${swapLearn.trim() || "something new"}.`;
                try {
                  await navigator.clipboard.writeText(msg);
                  setSwapCopied(true);
                  setTimeout(() => setSwapCopied(false), 2000);
                } catch {}
              }}
            >
              {swapCopied ? "✓ Invite Copied" : "Copy Swap Invite"}
            </button>
          </div>

          {/* Instagram-style Header + Pill Search */}
          <div className="ig-people-header">
            <div>
              <h1 className="ig-people-title">People</h1>
              <p className="ig-people-subtitle">
                Find learners by @username, manage requests, and message your friends.
              </p>
            </div>
            <form className="ig-people-search-form" onSubmit={handleExactSearch}>
              <div className="ig-dm-search-wrap">
                <IconSearch size={15} />
                <input
                  type="text"
                  className="ig-dm-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search @username, name, or skill..."
                />
                {searchQuery ? (
                  <button
                    type="button"
                    className="ig-search-clear"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery("")}
                  >
                    <IconX size={13} />
                  </button>
                ) : null}
              </div>
              <button type="submit" className="ig-btn-primary" disabled={searching}>
                {searching ? "..." : "Search"}
              </button>
            </form>
          </div>

          {searchError ? (
            <p className="la-field-hint is-err" style={{ marginTop: 8 }}>{searchError}</p>
          ) : null}

          {hasSearched && !exactMatch && relatedUsers.length === 0 && !searching ? (
            <div className="ig-search-results-box">
              <p className="la-field-hint" style={{ margin: 0 }}>
                No matching learners found for &ldquo;{searchQuery.trim()}&rdquo;.
              </p>
            </div>
          ) : null}

          {exactMatch || relatedUsers.length > 0 ? (
            <div className="ig-search-results-box">
              <div className="ig-section-label">Search results</div>
              <div className="ig-people-list">
                {[...(exactMatch ? [exactMatch] : []), ...relatedUsers].map((u) => (
                  <div key={u.uid} className="ig-person-row">
                    <Link
                      href={`/u/${encodeURIComponent(u.username || u.uid)}`}
                      className="ig-person-left"
                    >
                      {renderAvatar(u)}
                      <div style={{ minWidth: 0 }}>
                        <div className="ig-person-name-row">
                          <span className="ig-person-name">{u.displayName}</span>
                          {u.username ? <span className="ig-person-handle">@{u.username}</span> : null}
                          {u.matchReason ? <span className="ig-match-pill">{u.matchReason}</span> : null}
                        </div>
                        <div className="ig-person-sub">
                          {u.headline || u.occupationRole || "Learning Allied Member"}
                        </div>
                      </div>
                    </Link>
                    <div className="ig-person-actions">
                      {u.relationship === "none" ? (
                        <button
                          type="button"
                          className="ig-btn-primary"
                          disabled={busyId === u.uid}
                          onClick={() => runAction(u.uid, "send_request", { toUid: u.uid })}
                        >
                          Add Friend
                        </button>
                      ) : u.relationship === "outgoing_request" ? (
                        <span className="ig-btn-secondary is-static">Requested</span>
                      ) : u.relationship === "friends" ? (
                        <button
                          type="button"
                          className="ig-btn-secondary"
                          onClick={() => openChatWith(u.uid)}
                        >
                          Message
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Instagram-Style "Suggested for you" Horizontal Carousel Strip */}
          {tab === "friends" && visibleSuggested.length > 0 ? (
            <section className="ig-suggest-strip-wrap">
              <div className="ig-suggest-strip-head">
                <span>Suggested for you</span>
                <button
                  type="button"
                  className="ig-see-all-btn"
                  onClick={() => setTab("suggested")}
                >
                  See all
                </button>
              </div>
              <div className="ig-suggest-strip">
                {visibleSuggested.slice(0, 10).map((s) => (
                  <div key={s.uid} className="ig-suggest-card">
                    <button
                      type="button"
                      className="ig-suggest-dismiss"
                      aria-label={`Dismiss ${s.displayName}`}
                      onClick={() => setDismissedIds((prev) => new Set(prev).add(s.uid))}
                    >
                      <IconX size={13} />
                    </button>
                    <Link
                      href={`/u/${encodeURIComponent(s.username || s.uid)}`}
                      className="ig-suggest-card-link"
                    >
                      <div className="ig-story-ring is-lg">
                        {renderAvatar(s, "is-lg")}
                      </div>
                      <div className="ig-suggest-card-name">{s.displayName}</div>
                      <div className="ig-suggest-card-sub">
                        {s.reason || (s.username ? `@${s.username}` : "Suggested for you")}
                      </div>
                    </Link>
                    <button
                      type="button"
                      className="ig-btn-primary is-full"
                      disabled={busyId === s.uid}
                      onClick={() => runAction(s.uid, "send_request", { toUid: s.uid })}
                    >
                      Add Friend
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Instagram-Style Segmented Tabs */}
          <div className="ig-people-tabs" role="tablist">
            {(
              [
                { id: "friends", label: "Friends", count: data?.friends.length || 0 },
                { id: "requests", label: "Requests", count: data?.incomingRequests.length || 0, highlight: true },
                { id: "sent", label: "Sent", count: data?.outgoingRequests.length || 0 },
                { id: "suggested", label: "Discover", count: visibleSuggested.length },
              ] as { id: FriendsTab; label: string; count: number; highlight?: boolean }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`ig-people-tab ${tab === t.id ? "is-active" : ""}`}
                onClick={() => setTab(t.id)}
              >
                <span>{t.label}</span>
                <span className={`ig-tab-count ${t.highlight && t.count > 0 ? "is-alert" : ""}`}>
                  {t.count}
                </span>
              </button>
            ))}
          </div>

          {error ? <ErrorBanner message={error} onRetry={load} /> : null}
          {notice ? (
            <div className="ws-panel" style={{ padding: "10px 14px", marginBottom: 12, fontSize: 13 }}>
              {notice}
            </div>
          ) : null}

          {loading ? (
            <LoadingBlock rows={4} />
          ) : data ? (
            <>
              {/* TAB 1: FRIENDS LIST (Instagram Followers/Following List View) */}
              {tab === "friends" ? (
                <div>
                  {data.friends.length > 3 ? (
                    <div className="ig-dm-search-wrap" style={{ marginBottom: 12 }}>
                      <IconSearch size={15} />
                      <input
                        type="text"
                        className="ig-dm-search-input"
                        placeholder="Search your friends..."
                        value={friendFilter}
                        onChange={(e) => setFriendFilter(e.target.value)}
                      />
                    </div>
                  ) : null}

                  {filteredFriends.length === 0 ? (
                    <EmptyState
                      icon={<IconUsers size={24} />}
                      title="No friends yet"
                      description="Search by @username above or explore Discover to connect with peers."
                      action={
                        <button
                          type="button"
                          className="ig-btn-primary"
                          onClick={() => setTab("suggested")}
                        >
                          Discover People
                        </button>
                      }
                    />
                  ) : (
                    <div className="ig-people-list-panel">
                      {filteredFriends.map((f) => (
                        <div key={f.uid} className="ig-person-row">
                          <Link
                            href={`/u/${encodeURIComponent(f.username || f.uid)}`}
                            className="ig-person-left"
                          >
                            {renderAvatar(f)}
                            <div style={{ minWidth: 0 }}>
                              <div className="ig-person-name-row">
                                <span className="ig-person-name">{f.displayName}</span>
                                {f.username ? <span className="ig-person-handle">@{f.username}</span> : null}
                                {f.isOnline === true ? (
                                  <span
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 4,
                                      fontSize: 11,
                                      fontWeight: 600,
                                      color: "#10b981",
                                    }}
                                  >
                                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#10b981" }} />
                                    Online
                                  </span>
                                ) : f.presenceStatus === "offline" && f.lastActiveAt ? (
                                  <span style={{ fontSize: 11, color: "var(--text-tertiary, #71717a)" }}>
                                    Active {formatRelativeDate(f.lastActiveAt)}
                                  </span>
                                ) : f.presenceStatus === "offline" ? (
                                  <span style={{ fontSize: 11, color: "var(--text-tertiary, #71717a)" }}>
                                    Offline
                                  </span>
                                ) : null}
                              </div>
                              <div className="ig-person-sub">
                                {f.headline || f.occupationRole || "Learning Allied Member"}
                              </div>
                            </div>
                          </Link>

                          <div className="ig-person-actions">
                            <button
                              type="button"
                              className="ig-btn-primary"
                              disabled={busyId === f.uid}
                              onClick={() => openChatWith(f.uid)}
                            >
                              Message
                            </button>
                            <Link
                              href={`/u/${encodeURIComponent(f.username || f.uid)}`}
                              className="ig-btn-secondary"
                            >
                              Profile
                            </Link>
                            <button
                              type="button"
                              className="ig-icon-btn"
                              title="Remove friend"
                              disabled={busyId === f.uid}
                              onClick={() => runAction(f.uid, "remove_friend", { friendUid: f.uid })}
                            >
                              <IconX size={15} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {/* TAB 2: INCOMING REQUESTS (Instagram Follow Requests Style) */}
              {tab === "requests" ? (
                data.incomingRequests.length === 0 ? (
                  <EmptyState
                    icon={<IconUserPlus size={24} />}
                    title="No friend requests"
                    description="When someone sends you a friend request, it will appear here."
                  />
                ) : (
                  <div className="ig-people-list-panel">
                    {data.incomingRequests.map((req) => (
                      <div key={req.id} className="ig-person-row">
                        <Link
                          href={`/u/${encodeURIComponent(req.fromUser.username || req.fromUid)}`}
                          className="ig-person-left"
                        >
                          {renderAvatar(req.fromUser)}
                          <div style={{ minWidth: 0 }}>
                            <div className="ig-person-name-row">
                              <span className="ig-person-name">{req.fromUser.displayName}</span>
                              {req.fromUser.username ? (
                                <span className="ig-person-handle">@{req.fromUser.username}</span>
                              ) : null}
                            </div>
                            <div className="ig-person-sub">
                              Requested · {formatRelativeDate(req.createdAt)}
                            </div>
                          </div>
                        </Link>
                        <div className="ig-person-actions">
                          <button
                            type="button"
                            className="ig-btn-primary"
                            disabled={busyId === req.id}
                            onClick={() => runAction(req.id, "accept_request", { requestId: req.id })}
                          >
                            <IconCheck size={14} />
                            <span>Confirm</span>
                          </button>
                          <button
                            type="button"
                            className="ig-btn-secondary"
                            disabled={busyId === req.id}
                            onClick={() => runAction(req.id, "reject_request", { requestId: req.id })}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : null}

              {/* TAB 3: SENT REQUESTS */}
              {tab === "sent" ? (
                data.outgoingRequests.length === 0 ? (
                  <EmptyState
                    title="No outgoing requests"
                    description="Friend requests you send will show here until accepted or cancelled."
                  />
                ) : (
                  <div className="ig-people-list-panel">
                    {data.outgoingRequests.map((req) => (
                      <div key={req.id} className="ig-person-row">
                        <Link
                          href={`/u/${encodeURIComponent(req.toUser.username || req.toUid)}`}
                          className="ig-person-left"
                        >
                          {renderAvatar(req.toUser)}
                          <div style={{ minWidth: 0 }}>
                            <div className="ig-person-name-row">
                              <span className="ig-person-name">{req.toUser.displayName}</span>
                              {req.toUser.username ? (
                                <span className="ig-person-handle">@{req.toUser.username}</span>
                              ) : null}
                            </div>
                            <div className="ig-person-sub">
                              Requested · {formatRelativeDate(req.createdAt)}
                            </div>
                          </div>
                        </Link>
                        <div className="ig-person-actions">
                          <button
                            type="button"
                            className="ig-btn-secondary"
                            disabled={busyId === req.id}
                            onClick={() => runAction(req.id, "cancel_request", { requestId: req.id })}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : null}

              {/* TAB 4: DISCOVER / SUGGESTED (Instagram Discover People Grid) */}
              {tab === "suggested" ? (
                visibleSuggested.length === 0 ? (
                  <EmptyState
                    icon={<IconSparkles size={24} />}
                    title="No suggestions right now"
                    description="Add your learning interests, skills, and goals in your Profile so we can match you with compatible peers."
                    action={
                      <Link href="/profile" className="ig-btn-primary">
                        Update Profile
                      </Link>
                    }
                  />
                ) : (
                  <div className="ig-discover-grid">
                    {visibleSuggested.map((s) => (
                      <div key={s.uid} className="ig-discover-card">
                        <button
                          type="button"
                          className="ig-suggest-dismiss"
                          aria-label={`Dismiss ${s.displayName}`}
                          onClick={() => setDismissedIds((prev) => new Set(prev).add(s.uid))}
                        >
                          <IconX size={14} />
                        </button>
                        <Link
                          href={`/u/${encodeURIComponent(s.username || s.uid)}`}
                          className="ig-discover-card-link"
                        >
                          <div className="ig-story-ring is-xl">
                            {renderAvatar(s, "is-xl")}
                          </div>
                          <div className="ig-discover-name">{s.displayName}</div>
                          {s.username ? <div className="ig-discover-handle">@{s.username}</div> : null}
                          <div className="ig-discover-reason">
                            {s.reason || s.headline || "Suggested for you"}
                          </div>
                        </Link>
                        <div className="ig-discover-actions">
                          <button
                            type="button"
                            className="ig-btn-primary is-full"
                            disabled={busyId === s.uid}
                            onClick={() => runAction(s.uid, "send_request", { toUid: s.uid })}
                          >
                            Add Friend
                          </button>
                          <Link
                            href={`/u/${encodeURIComponent(s.username || s.uid)}`}
                            className="ig-btn-secondary is-full"
                          >
                            View Profile
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
