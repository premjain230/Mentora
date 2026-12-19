"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { initFirebase } from "@/lib/firebase";
import { useAuth } from "./AuthContext";
import {
  getStudyUrl,
  getWorkspaceUrl,
  isStudyHost,
  isStudyRoute,
} from "@/lib/workspace/host";

function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/home") {
    return pathname === "/home" || pathname === "/dashboard";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isImmersiveMobileWorkspace(pathname: string | null): boolean {
  if (!pathname) return false;
  if (pathname === "/skills/studio" || pathname.startsWith("/skills/studio/")) {
    return true;
  }
  if (pathname.startsWith("/skills/")) {
    const parts = pathname.split("/").filter(Boolean);
    // /skills/[category]/[path]/[lesson] (4 segments)
    if (parts.length >= 4) return true;
  }
  return false;
}

export function AppSidebar() {
  const pathname = usePathname();
  const { user, userData, isPro, loading, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [host, setHost] = useState<string>("");
  const [isLightMode, setIsLightMode] = useState<boolean>(true);
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const [unreadFriendReqs, setUnreadFriendReqs] = useState(0);
  const [pendingInvites, setPendingInvites] = useState(0);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [creditsInfo, setCreditsInfo] = useState<{
    remainingCreditsUsd: number;
    dailyCreditsUsd: number;
  } | null>(null);
  const [creditToast, setCreditToast] = useState<string>("");

  useEffect(() => {
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!user) {
      setCreditsInfo(null);
      setCreditToast("");
      return;
    }
    let cancelled = false;
    user
      .getIdToken()
      .then((token) =>
        fetch("/api/credits", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        })
      )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d) return;
        setCreditsInfo({
          remainingCreditsUsd: Number(d.remainingCreditsUsd) || 0,
          dailyCreditsUsd: Number(d.dailyCreditsUsd) || 0.5,
        });
        const toastKey = `la_credit_toast_${d.date}_${user.uid}`;
        if (d.grantedToday && typeof window !== "undefined" && !window.sessionStorage.getItem(toastKey)) {
          window.sessionStorage.setItem(toastKey, "1");
          if (d.signupBonusJustGranted) {
            setCreditToast(
              `Welcome! You got $${(Number(d.monthlyCreditsUsd || d.dailyCreditsUsd) || 3).toFixed(2)} monthly credits + $${(Number(d.signupBonusUsd) || 3).toFixed(2)} signup bonus!`
            );
          } else {
            setCreditToast(
              `You got $${(Number(d.monthlyCreditsUsd || d.dailyCreditsUsd) || 3).toFixed(2)} in free credits this month!`
            );
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      setUnreadMsgs(0);
      setUnreadFriendReqs(0);
      setPendingInvites(0);
      return;
    }
    let unsubMsgs: (() => void) | undefined;
    let unsubNotifs: (() => void) | undefined;
    let unsubInvites: (() => void) | undefined;

    initFirebase().then(({ db }) => {
      if (!db) return;
      unsubMsgs = onSnapshot(
        query(collection(db, "friendConversations"), where("participants", "array-contains", user.uid)),
        (snap) => {
          let total = 0;
          snap.docs.forEach((d) => {
            total += Number(d.data()?.unreadCounts?.[user.uid]) || 0;
          });
          setUnreadMsgs(total);
        },
        () => {}
      );
      unsubNotifs = onSnapshot(
        query(collection(db, "users", user.uid, "notifications"), where("read", "==", false)),
        (snap) => {
          setUnreadFriendReqs(snap.docs.filter((d) => d.data()?.type === "friend_request").length);
        },
        () => {}
      );
      unsubInvites = onSnapshot(
        query(
          collection(db, "collabInvites"),
          where("inviteeId", "==", user.uid),
          where("status", "==", "pending")
        ),
        (snap) => setPendingInvites(snap.size),
        () => {}
      );
    });

    return () => {
      unsubMsgs?.();
      unsubNotifs?.();
      unsubInvites?.();
    };
  }, [user]);

  useEffect(() => {
    setHost(window.location.host);
    const readTheme = () =>
      setIsLightMode(document.documentElement.classList.contains("light-mode"));
    readTheme();
    const obs = new MutationObserver(readTheme);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => obs.disconnect();
  }, []);

  const toggleTheme = () => {
    const nextLight = !document.documentElement.classList.contains("light-mode");
    const nextValue = nextLight ? "light" : "dark";
    document.documentElement.classList.toggle("light-mode", nextLight);
    try {
      localStorage.setItem("learning-allied-theme", nextValue);
      localStorage.setItem("aquila-theme", nextValue);
      localStorage.setItem("mentora-theme", nextValue);
    } catch {
      // ignore storage errors
    }
    setIsLightMode(nextLight);
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem("la-sidebar-collapsed");
      if (saved === "1") setDesktopCollapsed(true);
    } catch {}
  }, []);

  useEffect(() => {
    const syncWidth = () => {
      if (window.innerWidth > 880) {
        document.documentElement.style.setProperty(
          "--sidebar-w",
          desktopCollapsed ? "72px" : "260px"
        );
      } else {
        document.documentElement.style.removeProperty("--sidebar-w");
      }
    };
    syncWidth();
    window.addEventListener("resize", syncWidth, { passive: true });
    return () => {
      window.removeEventListener("resize", syncWidth);
      document.documentElement.style.removeProperty("--sidebar-w");
    };
  }, [desktopCollapsed]);

  const toggleDesktopCollapse = () => {
    setDesktopCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("la-sidebar-collapsed", next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  // Mobile edge-swipe gesture: swipe right from left edge to open navigation bar, swipe left to close
  useEffect(() => {
    if (typeof window === "undefined") return;
    let startX = 0;
    let startY = 0;
    let trackingEdge = false;
    let trackingClose = false;

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth > 880 || e.touches.length !== 1) return;
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      trackingEdge = !mobileOpen && startX <= 36;
      trackingClose = mobileOpen;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!trackingEdge && !trackingClose) return;
      if (!e.changedTouches.length) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = Math.abs(t.clientY - startY);

      if (trackingEdge && dx > 52 && dx > dy * 1.35) {
        setMobileOpen(true);
      } else if (trackingClose && dx < -48 && -dx > dy * 1.3) {
        setMobileOpen(false);
      }
      trackingEdge = false;
      trackingClose = false;
    };

    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchend", onTouchEnd);
    };
  }, [mobileOpen]);

  const inStudyDomain = isStudyHost(host);
  const inStudyContext = inStudyDomain || isStudyRoute(pathname);

  const displayName =
    userData?.displayName ||
    user?.displayName ||
    (user?.email ? user.email.split("@")[0] : user ? "Member" : "Guest");

  const avatarInitial = (displayName.charAt(0) || "G").toUpperCase();
  const planLabel = loading
    ? ""
    : user
    ? isPro
      ? "Pro Member"
      : "Free Plan"
    : "Sign in to save";

  const studyHomeHref = getStudyUrl("/home", host);
  const studyTutorHref = getStudyUrl("/tutor", host);
  const workspaceHomeHref = getWorkspaceUrl("/home", host);
  const isStudyDashboardActive =
    isActivePath(pathname, "/home") || isActivePath(pathname, "/study-host/dashboard");
  const isStudyTutorActive =
    isActivePath(pathname, "/tutor") ||
    isActivePath(pathname, "/chat") ||
    isActivePath(pathname, "/study-host/tutor");

  const isMainTabActive = !inStudyContext
    ? isActivePath(pathname, "/home") ||
      isActivePath(pathname, "/chat") ||
      isActivePath(pathname, "/skills") ||
      isActivePath(pathname, "/crucible")
    : isStudyDashboardActive ||
      isStudyTutorActive ||
      isActivePath(pathname, "/learning-hub") ||
      isActivePath(pathname, "/arena");

  const isMoreActive = mobileOpen || !isMainTabActive;

  return (
    <>
      <div
        className={`la-swipe-edge-hint ${mobileOpen ? "is-hidden" : ""}`}
        aria-hidden="true"
      />

      <div
        className={`sidebar-overlay ${mobileOpen ? "open" : ""}`}
        id="sidebarOverlay"
        onClick={() => setMobileOpen(false)}
      />

      <aside
        className={`sidebar ${mobileOpen ? "open" : ""} ${desktopCollapsed ? "is-collapsed" : ""}`}
        id="sidebar"
        aria-label="Main navigation"
      >
        <div className="logo-area">
          <Link href={inStudyContext ? studyHomeHref : "/home"} className="logo" title="Learning Allied">
            <img
              src="/learningallied-white.svg"
              alt="Learning Allied"
              className="logo-img logo-for-dark"
              width={28}
              height={28}
            />
            <img
              src="/learningallied-black.svg"
              alt="Learning Allied"
              className="logo-img logo-for-light"
              width={28}
              height={28}
            />
            <span className="logo-text">
              {inStudyContext ? "Learning Allied Study" : "Learning Allied"}
            </span>
          </Link>
          <button
            className="sidebar-collapse-btn"
            type="button"
            aria-label={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggleDesktopCollapse}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {desktopCollapsed ? (
                <path d="m9 18 6-6-6-6" />
              ) : (
                <path d="m15 18-6-6 6-6" />
              )}
            </svg>
          </button>
          <button
            className="sidebar-close"
            id="sidebarClose"
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="sidebar-search-wrap">
          <button
            type="button"
            className="sidebar-search-trigger"
            onClick={() => {
              window.dispatchEvent(new CustomEvent("open-command-palette"));
            }}
            aria-label="Search and quick commands (Cmd+K)"
          >
            <span className="sidebar-search-left">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
              </svg>
              <span>Search &amp; Jump…</span>
            </span>
            <kbd className="sidebar-search-kbd">⌘K</kbd>
          </button>
        </div>

        <nav className="nav-section" id="navSection">
          {!inStudyContext ? (
            <>
              <div className="nav-label">
                <span>Workspace</span>
              </div>

              <Link
                href="/home"
                data-nav="home"
                className={`nav-item ${isActivePath(pathname, "/home") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="7" height="9" rx="1.5" />
                    <rect x="14" y="3" width="7" height="5" rx="1.5" />
                    <rect x="14" y="12" width="7" height="9" rx="1.5" />
                    <rect x="3" y="16" width="7" height="5" rx="1.5" />
                  </svg>
                </span>
                <span className="nav-text">Dashboard</span>
              </Link>

              <Link
                href="/jarvis"
                data-nav="jarvis"
                className={`nav-item ${isActivePath(pathname, "/jarvis") ? "active" : ""}`}
                onClick={() => {
                  setMobileOpen(false);
                  if (typeof window !== "undefined") {
                    try {
                      sessionStorage.setItem("la-jarvis-force-new", "1");
                    } catch {}
                    window.dispatchEvent(new CustomEvent("la:jarvis-new-chat"));
                  }
                }}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <circle cx="12" cy="12" r="3" />
                    <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
                  </svg>
                </span>
                <span className="nav-text">JARVIS</span>
                <span className="nav-badge">Live</span>
              </Link>

              <Link
                href="/plan"
                data-nav="plan"
                className={`nav-item ${isActivePath(pathname, "/plan") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 11l3 3L22 4" />
                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                  </svg>
                </span>
                <span className="nav-text">My Plans</span>
              </Link>

              <Link
                href="/skills"
                data-nav="skills"
                className={`nav-item ${isActivePath(pathname, "/skills") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m8 7-5 5 5 5" />
                    <path d="m16 7 5 5-5 5" />
                    <path d="m14 4-4 16" />
                  </svg>
                </span>
                <span className="nav-text">Skills</span>
                <span className="nav-badge">Lab</span>
              </Link>

              <Link
                href="/chat"
                data-nav="chat"
                className={`nav-item ${isActivePath(pathname, "/chat") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20.5 12a8.5 8.5 0 0 1-12.3 7.6L3.5 20.5l1-4.3A8.5 8.5 0 1 1 20.5 12z" />
                    <path d="M8.5 12h.01M12 12h.01M15.5 12h.01" strokeWidth="2.4" />
                  </svg>
                </span>
                <span className="nav-text">Chat</span>
              </Link>

              <Link
                href="/library"
                data-nav="library"
                className={`nav-item ${isActivePath(pathname, "/library") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                  </svg>
                </span>
                <span className="nav-text">Library</span>
              </Link>

              <div className="nav-label">
                <span>Mastery &amp; Practice</span>
              </div>

              <Link
                href="/mental-model"
                data-nav="mental-model"
                className={`nav-item ${isActivePath(pathname, "/mental-model") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="6" height="6" rx="1.5" />
                    <rect x="15" y="3" width="6" height="6" rx="1.5" />
                    <rect x="9" y="15" width="6" height="6" rx="1.5" />
                    <path d="M9 6h6M6 9v3a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V9" />
                  </svg>
                </span>
                <span className="nav-text">Mental Model Builder</span>
              </Link>

              <Link
                href="/crucible"
                data-nav="crucible"
                className={`nav-item ${isActivePath(pathname, "/crucible") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 2 4 6v6c0 5.2 3.4 9.7 8 11 4.6-1.3 8-5.8 8-11V6l-8-4z" />
                    <path d="M9.5 12.5 11.5 14.5 15 10" />
                  </svg>
                </span>
                <span className="nav-text">Live Practice</span>
              </Link>

              <div className="nav-label">
                <span>Social &amp; Collab</span>
              </div>

              <Link
                href="/friends"
                data-nav="friends"
                className={`nav-item ${isActivePath(pathname, "/friends") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </span>
                <span className="nav-text">Friends</span>
                {unreadFriendReqs > 0 ? <span className="nav-badge">{unreadFriendReqs}</span> : null}
              </Link>

              <Link
                href="/messages"
                data-nav="messages"
                className={`nav-item ${isActivePath(pathname, "/messages") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                  </svg>
                </span>
                <span className="nav-text">Messages</span>
                {unreadMsgs > 0 ? <span className="nav-badge">{unreadMsgs}</span> : null}
              </Link>

              <Link
                href="/collab"
                data-nav="collab"
                className={`nav-item ${isActivePath(pathname, "/collab") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
                    <path d="M12 10v6M9 13h6" />
                  </svg>
                </span>
                <span className="nav-text">Shared Spaces</span>
                {pendingInvites > 0 ? <span className="nav-badge">{pendingInvites}</span> : null}
              </Link>

              <div className="nav-label">
                <span>Products</span>
              </div>

              <a href={studyHomeHref} data-nav="study" className="nav-item">
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2 9.5 12 5l10 4.5L12 14 2 9.5z" />
                    <path d="M6 11.7V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.3" />
                  </svg>
                </span>
                <span className="nav-text">Learning Allied Study</span>
                <span className="nav-badge">Study ↗</span>
              </a>
            </>
          ) : (
            <>
              <div className="nav-label">
                <span>Study Platform</span>
              </div>

              <Link
                href={studyHomeHref}
                data-nav="study-home"
                className={`nav-item ${isStudyDashboardActive ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 10.5 12 3l9 7.5" />
                    <path d="M5 9v10.5a1.5 1.5 0 0 0 1.5 1.5H10v-6h4v6h3.5a1.5 1.5 0 0 0 1.5-1.5V9" />
                  </svg>
                </span>
                <span className="nav-text">Study Home</span>
              </Link>

              <Link
                href={studyTutorHref}
                data-nav="study-tutor"
                className={`nav-item ${isStudyTutorActive ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20.5 12a8.5 8.5 0 0 1-12.3 7.6L3.5 20.5l1-4.3A8.5 8.5 0 1 1 20.5 12z" />
                    <path d="M8.5 12h.01M12 12h.01M15.5 12h.01" strokeWidth="2.4" />
                  </svg>
                </span>
                <span className="nav-text">AI Socratic Tutor</span>
              </Link>

              <Link
                href="/learning-hub"
                data-nav="learning-hub"
                className={`nav-item ${isActivePath(pathname, "/learning-hub") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2 9.5 12 5l10 4.5L12 14 2 9.5z" />
                    <path d="M6 11.7V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.3" />
                    <path d="M22 9.5V15" />
                  </svg>
                </span>
                <span className="nav-text">Learning Hub</span>
              </Link>

              <Link
                href="/arena"
                data-nav="arena"
                className={`nav-item ${isActivePath(pathname, "/arena") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 4l11 11M12.5 17.5l5-5M16 16l3.5 3.5" />
                    <path d="M20 4 9 15M11.5 17.5l-5-5M8 16l-3.5 3.5" />
                  </svg>
                </span>
                <span className="nav-text">Arena</span>
              </Link>

              <Link
                href="/study-session"
                data-nav="study-session"
                className={`nav-item ${isActivePath(pathname, "/study-session") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="13.5" r="7.5" />
                    <path d="M12 9.5v4l2.6 1.6" />
                    <path d="M9.5 2.5h5M12 2.5v3.5" />
                  </svg>
                </span>
                <span className="nav-text">Study Session</span>
              </Link>

              <Link
                href="/planner"
                data-nav="planner"
                className={`nav-item ${isActivePath(pathname, "/planner") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3.5" y="4.5" width="17" height="16" rx="3.5" />
                    <path d="M3.5 9.5h17M8 2.5v4M16 2.5v4" />
                    <path d="m9 15 2 2 4-4" />
                  </svg>
                </span>
                <span className="nav-text">Study Planner</span>
              </Link>

              <Link
                href="/quiz"
                data-nav="quiz"
                className={`nav-item ${isActivePath(pathname, "/quiz") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 11l3 3L22 4" />
                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                  </svg>
                </span>
                <span className="nav-text">Adaptive Quiz</span>
              </Link>

              <Link
                href="/review"
                data-nav="review"
                className={`nav-item ${isActivePath(pathname, "/review") ? "active" : ""}`}
              >
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                </span>
                <span className="nav-text">Spaced Review</span>
                <span className="nav-badge" id="reviewBadge" />
              </Link>

              <div className="nav-label">
                <span>Main Platform</span>
              </div>

              <a href={getWorkspaceUrl("/skills", host)} className="nav-item">
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m8 7-5 5 5 5" />
                    <path d="m16 7 5 5-5 5" />
                  </svg>
                </span>
                <span className="nav-text">Practical Skills ↗</span>
              </a>

              <a href={workspaceHomeHref} className="nav-item">
                <span className="nav-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </span>
                <span className="nav-text">Main AI Workspace ↗</span>
              </a>
            </>
          )}

          <div className="nav-label">
            <span>Account</span>
          </div>

          <Link
            href="/profile"
            data-nav="profile"
            className={`nav-item ${isActivePath(pathname, "/profile") ? "active" : ""}`}
          >
            <span className="nav-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
              </svg>
            </span>
            <span className="nav-text">Profile</span>
          </Link>

          <Link
            href="/settings"
            data-nav="settings"
            className={`nav-item ${isActivePath(pathname, "/settings") ? "active" : ""}`}
          >
            <span className="nav-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 7h8.5M17.5 7H20M4 17h2.5M11.5 17H20" />
                <circle cx="15" cy="7" r="2.5" />
                <circle cx="9" cy="17" r="2.5" />
              </svg>
            </span>
            <span className="nav-text">Settings</span>
          </Link>

          <Link
            href="/subscription"
            data-nav="subscription"
            className={`upgrade-nav-btn ${isActivePath(pathname, "/subscription") ? "active" : ""}`}
          >
            <span className="nav-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 8.5 7.6 12 12 5l4.4 7L21 8.5 19.2 19H4.8L3 8.5z" />
              </svg>
            </span>
            <span className="upgrade-text">
              <span className="upgrade-title">Subscription</span>
              <span className="upgrade-sub">
                {isPro ? "Manage plan" : "Unlock everything"}
              </span>
            </span>
          </Link>
        </nav>

        <div className="sidebar-bottom">
          <button
            type="button"
            className="sidebar-theme-btn"
            onClick={toggleTheme}
            aria-label={isLightMode ? "Switch to pure black dark mode" : "Switch to light mode"}
          >
            <span className="nav-icon" aria-hidden="true">
              {isLightMode ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              )}
            </span>
            <span className="nav-text">{isLightMode ? "Dark mode" : "Light mode"}</span>
          </button>

          <div className="user-card">
            <div
              className={`avatar ${isPro ? "pro-avatar" : ""}`}
              id="userAvatar"
              style={
                isPro
                  ? {
                      boxShadow: "0 0 0 2px var(--accent)",
                    }
                  : undefined
              }
            >
              {avatarInitial}
            </div>
            <div className="user-info">
              <div className="user-name" id="userName">
                {displayName}
              </div>
              <div
                className="user-plan"
                id="userPlan"
                style={isPro ? { color: "var(--accent)", fontWeight: 600 } : undefined}
              >
                {planLabel}
              </div>
            </div>
            {user ? (
              <div style={{ position: "relative" }}>
                <button
                  className="signout-btn"
                  id="userSettingsMenuBtn"
                  type="button"
                  aria-label="Account menu"
                  aria-expanded={userMenuOpen}
                  onClick={() => setUserMenuOpen((v) => !v)}
                  title="Account & Settings"
                >
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                </button>

                {userMenuOpen && (
                  <>
                    <div
                      style={{ position: "fixed", inset: 0, zIndex: 998 }}
                      onClick={() => setUserMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="menu"
                      style={{
                        position: "absolute",
                        bottom: "calc(100% + 10px)",
                        right: 0,
                        width: 232,
                        borderRadius: 14,
                        border: "1px solid var(--border-color, rgba(148,163,184,0.28))",
                        background: "var(--bg-secondary, var(--bg-primary, #111827))",
                        boxShadow: "0 14px 36px rgba(0,0,0,0.28)",
                        padding: 6,
                        zIndex: 999,
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                      }}
                    >
                      <div style={{ padding: "8px 10px 9px", borderBottom: "1px solid var(--border-color, rgba(148,163,184,0.18))", marginBottom: 4 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {displayName}
                        </div>
                        <div style={{ fontSize: 11.5, opacity: 0.68, display: "flex", justifyContent: "space-between", marginTop: 2 }}>
                          <span>{isPro ? "Pro" : "Free"}</span>
                          {creditsInfo && (
                            <span style={{ color: "var(--accent, #10b981)", fontWeight: 600 }}>
                              ${creditsInfo.remainingCreditsUsd.toFixed(2)} left
                            </span>
                          )}
                        </div>
                      </div>

                      {!isPro && (
                        <Link
                          href="/subscription"
                          role="menuitem"
                          onClick={() => setUserMenuOpen(false)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "8px 10px",
                            borderRadius: 8,
                            fontSize: 13,
                            color: "inherit",
                            textDecoration: "none",
                          }}
                        >
                          <span>Upgrade to Pro</span>
                        </Link>
                      )}
                      <Link
                        href="/personalization"
                        role="menuitem"
                        onClick={() => setUserMenuOpen(false)}
                        style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 8, fontSize: 13, color: "inherit", textDecoration: "none" }}
                      >
                        <span>Personalization</span>
                      </Link>
                      <Link
                        href="/usage"
                        role="menuitem"
                        onClick={() => setUserMenuOpen(false)}
                        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 10px", borderRadius: 8, fontSize: 13, color: "inherit", textDecoration: "none" }}
                      >
                        <span>Usage &amp; Credits</span>
                        {creditsInfo && (
                          <span style={{ fontSize: 11.5, opacity: 0.68 }}>${creditsInfo.remainingCreditsUsd.toFixed(2)}</span>
                        )}
                      </Link>
                      <Link
                        href="/profile"
                        role="menuitem"
                        onClick={() => setUserMenuOpen(false)}
                        style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 8, fontSize: 13, color: "inherit", textDecoration: "none" }}
                      >
                        <span>Profile</span>
                      </Link>
                      <Link
                        href="/settings"
                        role="menuitem"
                        onClick={() => setUserMenuOpen(false)}
                        style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 8, fontSize: 13, color: "inherit", textDecoration: "none" }}
                      >
                        <span>Settings</span>
                      </Link>
                      <div style={{ height: 1, background: "var(--border-color, rgba(148,163,184,0.18))", margin: "4px 6px" }} />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setUserMenuOpen(false);
                          void signOut();
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          padding: "8px 10px",
                          borderRadius: 8,
                          fontSize: 13,
                          color: "inherit",
                          background: "transparent",
                          border: "none",
                          cursor: "pointer",
                          textAlign: "left",
                          width: "100%",
                        }}
                      >
                        <span>Log out</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="signout-btn"
                aria-label="Log in"
                title="Log in"
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                  <polyline points="10 17 15 12 10 7" />
                  <line x1="15" y1="12" x2="3" y2="12" />
                </svg>
              </Link>
            )}
          </div>
        </div>
      </aside>

      {creditToast && (
        <div
          role="status"
          style={{
            position: "fixed",
            bottom: 20,
            right: 20,
            zIndex: 1200,
            maxWidth: 340,
            padding: "12px 16px",
            borderRadius: 12,
            border: "1px solid rgba(16,185,129,0.35)",
            background: "var(--bg-secondary, var(--bg-primary, #111827))",
            boxShadow: "0 12px 30px rgba(0,0,0,0.25)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            fontSize: 13,
          }}
        >
          <span>{creditToast}</span>
          <button
            type="button"
            onClick={() => setCreditToast("")}
            aria-label="Dismiss"
            style={{ background: "transparent", border: "none", color: "inherit", opacity: 0.7, cursor: "pointer", fontSize: 16, lineHeight: 1 }}
          >
            ×
          </button>
        </div>
      )}

      {!isImmersiveMobileWorkspace(pathname) && (
        <nav className="mobile-bottom-nav" aria-label="Mobile quick navigation">
          {!inStudyContext ? (
            <>
              <Link
                href="/home"
                aria-label="Home"
                className={`mbn-item ${!mobileOpen && isActivePath(pathname, "/home") ? "active" : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
                </svg>
                <span className="mbn-label">Home</span>
              </Link>
              <Link
                href="/chat"
                aria-label="Chat"
                className={`mbn-item ${!mobileOpen && isActivePath(pathname, "/chat") ? "active" : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span className="mbn-label">Chat</span>
              </Link>
              <Link
                href="/jarvis"
                aria-label="JARVIS"
                className={`mbn-item ${!mobileOpen && isActivePath(pathname, "/jarvis") ? "active" : ""}`}
                onClick={() => {
                  setMobileOpen(false);
                  if (typeof window !== "undefined") {
                    try {
                      sessionStorage.setItem("la-jarvis-force-new", "1");
                    } catch {}
                    window.dispatchEvent(new CustomEvent("la:jarvis-new-chat"));
                  }
                }}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <circle cx="12" cy="12" r="3" />
                  <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
                </svg>
                <span className="mbn-label">JARVIS</span>
              </Link>
              <Link
                href="/crucible"
                aria-label="Practice"
                className={`mbn-item ${!mobileOpen && isActivePath(pathname, "/crucible") ? "active" : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 2 4 6v6c0 5.2 3.4 9.7 8 11 4.6-1.3 8-5.8 8-11V6l-8-4z" />
                  <path d="M9.5 12.5 11.5 14.5 15 10" />
                </svg>
                <span className="mbn-label">Practice</span>
              </Link>
            </>
          ) : (
            <>
              <Link
                href={studyHomeHref}
                aria-label="Home"
                className={`mbn-item ${!mobileOpen && isStudyDashboardActive ? "active" : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
                </svg>
                <span className="mbn-label">Home</span>
              </Link>
              <Link
                href={studyTutorHref}
                aria-label="Tutor"
                className={`mbn-item ${!mobileOpen && isStudyTutorActive ? "active" : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span className="mbn-label">Tutor</span>
              </Link>
              <Link
                href="/learning-hub"
                aria-label="Hub"
                className={`mbn-item ${!mobileOpen && isActivePath(pathname, "/learning-hub") ? "active" : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19v20H6.5a2.5 2.5 0 0 1 0-5H19" />
                </svg>
                <span className="mbn-label">Hub</span>
              </Link>
              <Link
                href="/arena"
                aria-label="Arena"
                className={`mbn-item ${!mobileOpen && isActivePath(pathname, "/arena") ? "active" : ""}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 21h8M12 17v4M7 4h10l-1 8a4 4 0 0 1-8 0L7 4z" />
                </svg>
                <span className="mbn-label">Arena</span>
              </Link>
            </>
          )}
          <button
            type="button"
            className={`mbn-item ${isMoreActive ? "active" : ""}`}
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="More navigation options"
            aria-expanded={mobileOpen}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="5" cy="12" r="1.5" />
              <circle cx="12" cy="12" r="1.5" />
              <circle cx="19" cy="12" r="1.5" />
            </svg>
            <span className="mbn-label">More</span>
          </button>
        </nav>
      )}
    </>
  );
}
