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

  // Exact + related learner search
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [exactMatch, setExactMatch] = useState<UserSummary | null>(null);
  const [relatedUsers, setRelatedUsers] = useState<UserSummary[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Quick filter for My Friends
  const [friendFilter, setFriendFilter] = useState("");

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
      // Mark friend notifications read when visiting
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

  const filteredFriends = (data?.friends || []).filter((f) => {
    if (!friendFilter.trim()) return true;
    const q = friendFilter.toLowerCase();
    return (
      f.displayName.toLowerCase().includes(q) ||
      (f.username || "").toLowerCase().includes(q) ||
      (f.headline || "").toLowerCase().includes(q)
    );
  });

  const renderAvatar = (u: UserSummary) => {
    if (u.photoURL) {
      return <img src={u.photoURL} alt={u.displayName} className="la-social-avatar" />;
    }
    return (
      <div className="la-social-avatar-fallback">
        {(u.displayName || "L").charAt(0).toUpperCase()}
      </div>
    );
  };

  return (
    <div className="ws-shell">
      <WorkspaceTopbar
        breadcrumbs={[{ label: "Workspace", href: "/home" }, { label: "Friends" }]}
        actions={
          <>
            <Link href="/messages" className="ws-btn ws-btn-sm">
              <IconMessageCircle size={14} />
              <span>Messages</span>
            </Link>
            <Link href="/collab" className="ws-btn ws-btn-sm ws-btn-primary">
              <IconFolderPlus size={14} />
              <span>Shared Spaces</span>
            </Link>
          </>
        }
      />

      <div className="ws-scroll">
        <div className="ws-container">
          <div className="ws-page-head">
            <div>
              <h1 className="ws-h1">Friends &amp; Learning Network</h1>
              <p className="ws-subtitle">
                Connect with peers by exact username, discover learners with shared goals, and collaborate.
              </p>
            </div>
          </div>

          {/* Exact Username & Related Learner Search Bar */}
          <form className="ws-panel la-username-search-card" onSubmit={handleExactSearch}>
            <div className="la-username-search-row">
              <div className="la-username-input-wrap">
                <IconSearch size={15} />
                <input
                  type="text"
                  className="la-username-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by @username, name, skill, or interest (e.g. prem_jain, Python)…"
                />
              </div>
              <button type="submit" className="ws-btn ws-btn-primary ws-btn-sm" disabled={searching}>
                {searching ? "Searching…" : "Search"}
              </button>
            </div>

            {searchError ? (
              <p className="la-field-hint is-err" style={{ marginTop: 8 }}>{searchError}</p>
            ) : null}

            {hasSearched && !exactMatch && relatedUsers.length === 0 && !searching ? (
              <p className="la-field-hint" style={{ marginTop: 10 }}>
                No matching learners found for &ldquo;{searchQuery.trim()}&rdquo;.
              </p>
            ) : null}

            {exactMatch || relatedUsers.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                {[...(exactMatch ? [exactMatch] : []), ...relatedUsers].map((u) => (
                  <div key={u.uid} className="la-friend-card la-search-result-card" style={{ marginTop: 0 }}>
                    <div className="la-friend-left">
                      {renderAvatar(u)}
                      <div style={{ minWidth: 0 }}>
                        <div className="la-friend-name">
                          <Link href={`/u/${encodeURIComponent(u.username || u.uid)}`}>
                            {u.displayName}
                          </Link>
                          {u.username ? <span className="la-friend-handle">@{u.username}</span> : null}
                          {u.matchReason ? <span className="ws-pill">{u.matchReason}</span> : null}
                        </div>
                        <div className="la-friend-sub">
                          {u.headline || u.occupationRole || "Learning Allied Member"}
                        </div>
                      </div>
                    </div>
                    <div className="la-friend-actions">
                      <Link
                        href={`/u/${encodeURIComponent(u.username || u.uid)}`}
                        className="ws-btn ws-btn-sm"
                      >
                        View Profile
                      </Link>
                      {u.relationship === "none" ? (
                        <button
                          type="button"
                          className="ws-btn ws-btn-primary ws-btn-sm"
                          disabled={busyId === u.uid}
                          onClick={() => runAction(u.uid, "send_request", { toUid: u.uid })}
                        >
                          <IconUserPlus size={14} />
                          <span>Add Friend</span>
                        </button>
                      ) : u.relationship === "outgoing_request" ? (
                        <span className="ws-pill">Request Sent</span>
                      ) : u.relationship === "friends" ? (
                        <span className="ws-pill ws-pill-accent">Friends</span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </form>

          {/* Navigation Tabs */}
          <div className="la-pub-tabs" role="tablist" style={{ marginTop: 16 }}>
            {(
              [
                { id: "friends", label: `My Friends (${data?.friends.length || 0})` },
                { id: "requests", label: `Friend Requests (${data?.incomingRequests.length || 0})` },
                { id: "sent", label: `Sent Requests (${data?.outgoingRequests.length || 0})` },
                { id: "suggested", label: `Suggested (${data?.suggestedFriends.length || 0})` },
              ] as { id: FriendsTab; label: string }[]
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
              {/* TAB 1: MY FRIENDS */}
              {tab === "friends" ? (
                <div>
                  {data.friends.length > 3 ? (
                    <div style={{ marginBottom: 12 }}>
                      <input
                        type="text"
                        className="ws-input"
                        placeholder="Filter your friends..."
                        value={friendFilter}
                        onChange={(e) => setFriendFilter(e.target.value)}
                      />
                    </div>
                  ) : null}

                  {filteredFriends.length === 0 ? (
                    <EmptyState
                      icon={<IconUsers size={24} />}
                      title="No friends yet"
                      description="Search by exact @username above or explore Suggested Friends to connect with learners who share your goals."
                      action={
                        <button
                          type="button"
                          className="ws-btn ws-btn-primary ws-btn-sm"
                          onClick={() => setTab("suggested")}
                        >
                          Browse Suggested Friends
                        </button>
                      }
                    />
                  ) : (
                    <div className="la-friends-grid">
                      {filteredFriends.map((f) => (
                        <div key={f.uid} className="ws-panel la-friend-card">
                          <div className="la-friend-left">
                            {renderAvatar(f)}
                            <div style={{ minWidth: 0 }}>
                              <div className="la-friend-name">
                                <Link href={`/u/${encodeURIComponent(f.username || f.uid)}`}>
                                  {f.displayName}
                                </Link>
                                {f.username ? <span className="la-friend-handle">@{f.username}</span> : null}
                              </div>
                              <div className="la-friend-sub">
                                {f.headline || f.occupationRole || "Learning Allied Member"}
                              </div>
                            </div>
                          </div>

                          <div className="la-friend-actions">
                            <button
                              type="button"
                              className="ws-btn ws-btn-primary ws-btn-sm"
                              disabled={busyId === f.uid}
                              onClick={() => openChatWith(f.uid)}
                            >
                              <IconMessageCircle size={14} />
                              <span>Message</span>
                            </button>
                            <Link
                              href={`/u/${encodeURIComponent(f.username || f.uid)}`}
                              className="ws-btn ws-btn-sm"
                            >
                              Profile
                            </Link>
                            <button
                              type="button"
                              className="ws-btn ws-btn-sm ws-btn-ghost"
                              title="Remove friend"
                              disabled={busyId === f.uid}
                              onClick={() => runAction(f.uid, "remove_friend", { friendUid: f.uid })}
                            >
                              <IconX size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {/* TAB 2: INCOMING REQUESTS */}
              {tab === "requests" ? (
                data.incomingRequests.length === 0 ? (
                  <EmptyState
                    icon={<IconUserPlus size={24} />}
                    title="No pending friend requests"
                    description="When someone sends you a friend request, it will appear here."
                  />
                ) : (
                  <div className="la-friends-grid">
                    {data.incomingRequests.map((req) => (
                      <div key={req.id} className="ws-panel la-friend-card">
                        <div className="la-friend-left">
                          {renderAvatar(req.fromUser)}
                          <div style={{ minWidth: 0 }}>
                            <div className="la-friend-name">
                              <Link href={`/u/${encodeURIComponent(req.fromUser.username || req.fromUid)}`}>
                                {req.fromUser.displayName}
                              </Link>
                              {req.fromUser.username ? (
                                <span className="la-friend-handle">@{req.fromUser.username}</span>
                              ) : null}
                            </div>
                            <div className="la-friend-sub">
                              Sent {formatRelativeDate(req.createdAt)}
                            </div>
                          </div>
                        </div>
                        <div className="la-friend-actions">
                          <button
                            type="button"
                            className="ws-btn ws-btn-primary ws-btn-sm"
                            disabled={busyId === req.id}
                            onClick={() => runAction(req.id, "accept_request", { requestId: req.id })}
                          >
                            <IconCheck size={14} />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            className="ws-btn ws-btn-sm"
                            disabled={busyId === req.id}
                            onClick={() => runAction(req.id, "reject_request", { requestId: req.id })}
                          >
                            Decline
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
                  <div className="la-friends-grid">
                    {data.outgoingRequests.map((req) => (
                      <div key={req.id} className="ws-panel la-friend-card">
                        <div className="la-friend-left">
                          {renderAvatar(req.toUser)}
                          <div style={{ minWidth: 0 }}>
                            <div className="la-friend-name">
                              <Link href={`/u/${encodeURIComponent(req.toUser.username || req.toUid)}`}>
                                {req.toUser.displayName}
                              </Link>
                              {req.toUser.username ? (
                                <span className="la-friend-handle">@{req.toUser.username}</span>
                              ) : null}
                            </div>
                            <div className="la-friend-sub">
                              Pending · {formatRelativeDate(req.createdAt)}
                            </div>
                          </div>
                        </div>
                        <div className="la-friend-actions">
                          <button
                            type="button"
                            className="ws-btn ws-btn-sm"
                            disabled={busyId === req.id}
                            onClick={() => runAction(req.id, "cancel_request", { requestId: req.id })}
                          >
                            Cancel Request
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : null}

              {/* TAB 4: SUGGESTED FRIENDS */}
              {tab === "suggested" ? (
                data.suggestedFriends.length === 0 ? (
                  <EmptyState
                    icon={<IconSparkles size={24} />}
                    title="No suggestions right now"
                    description="Add your learning interests, skills, and goals in your Profile so we can match you with compatible peers."
                    action={
                      <Link href="/profile" className="ws-btn ws-btn-primary ws-btn-sm">
                        Update Learning Profile
                      </Link>
                    }
                  />
                ) : (
                  <div className="la-friends-grid">
                    {data.suggestedFriends.map((s) => (
                      <div key={s.uid} className="ws-panel la-friend-card">
                        <div className="la-friend-left">
                          {renderAvatar(s)}
                          <div style={{ minWidth: 0 }}>
                            <div className="la-friend-name">
                              <Link href={`/u/${encodeURIComponent(s.username || s.uid)}`}>
                                {s.displayName}
                              </Link>
                              {s.username ? <span className="la-friend-handle">@{s.username}</span> : null}
                            </div>
                            {s.reason ? (
                              <div className="la-suggest-reason">
                                <IconSparkles size={12} />
                                <span>{s.reason}</span>
                              </div>
                            ) : null}
                          </div>
                        </div>
                        <div className="la-friend-actions">
                          <Link
                            href={`/u/${encodeURIComponent(s.username || s.uid)}`}
                            className="ws-btn ws-btn-sm"
                          >
                            Profile
                          </Link>
                          <button
                            type="button"
                            className="ws-btn ws-btn-primary ws-btn-sm"
                            disabled={busyId === s.uid}
                            onClick={() => runAction(s.uid, "send_request", { toUid: s.uid })}
                          >
                            <IconUserPlus size={14} />
                            <span>Add Friend</span>
                          </button>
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
