"use client";

import "@/lib/dom-guard";
import React, { useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { AppSidebar } from "./AppSidebar";
import { UpgradeModal } from "./UpgradeModal";
import { FeedbackModal } from "./feedback/FeedbackModal";
import { CommandPalette } from "./CommandPalette";
import { workspaceRequest } from "@/lib/workspace/client";

function PresenceHeartbeat() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user || typeof window === "undefined") return;
    let sid = "";
    try {
      sid = sessionStorage.getItem("la_presence_sid") || "";
      if (!sid) {
        sid = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
        sessionStorage.setItem("la_presence_sid", sid);
      }
    } catch {
      sid = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    }

    let backoffUntil = 0;
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() < backoffUntil) return;
      workspaceRequest("social", {
        method: "POST",
        body: { action: "presence_heartbeat", sessionId: sid },
      }).catch((err: any) => {
        if (err?.status >= 500) {
          // Back off for 10 minutes if backend/Firestore quota is exhausted.
          backoffUntil = Date.now() + 10 * 60_000;
        }
      });
    };

    const goOffline = () => {
      if (Date.now() < backoffUntil) return;
      workspaceRequest("social", {
        method: "POST",
        body: { action: "presence_offline", sessionId: sid },
      }).catch(() => {});
    };

    ping();
    const timer = window.setInterval(ping, 180_000);
    const onVis = () => {
      if (document.visibilityState === "visible") ping();
    };
    window.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", goOffline);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", goOffline);
      goOffline();
    };
  }, [user]);

  return null;
}

class WorkspaceErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || "Something went wrong while rendering this view.",
    };
  }

  componentDidCatch(error: Error) {
    console.error("[WorkspaceErrorBoundary]", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="ws-shell" style={{ padding: 32 }}>
          <div className="ws-panel" style={{ maxWidth: 520, margin: "40px auto", padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 17 }}>Display Recovery</h2>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.55 }}>
              An unexpected response format interrupted rendering. Your data is safe.
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                className="ws-btn ws-btn-primary ws-btn-sm"
                onClick={() => this.setState({ hasError: false, message: "" })}
              >
                Try Recovering View
              </button>
              <button
                type="button"
                className="ws-btn ws-btn-sm"
                onClick={() => window.location.reload()}
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ShellInner({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);

    const syncViewport = () => {
      const vv = window.visualViewport;
      const height = vv ? vv.height : window.innerHeight;
      document.documentElement.style.setProperty("--app-height", `${Math.round(height)}px`);
      const isNarrow = window.innerWidth <= 880;
      const keyboardOpen =
        isNarrow && !!vv && window.innerHeight - vv.height > 120;
      document.body.classList.toggle("keyboard-open", keyboardOpen);
    };

    syncViewport();
    const vv = window.visualViewport;
    window.addEventListener("resize", syncViewport, { passive: true });
    vv?.addEventListener("resize", syncViewport, { passive: true });
    vv?.addEventListener("scroll", syncViewport, { passive: true });

    return () => {
      window.removeEventListener("resize", syncViewport);
      vv?.removeEventListener("resize", syncViewport);
      vv?.removeEventListener("scroll", syncViewport);
      document.body.classList.remove("keyboard-open");
      document.documentElement.style.removeProperty("--app-height");
    };
  }, []);

  return (
    <div className="shell">
      <div id="sidebarMount">
        <AppSidebar />
      </div>
      <main className="main">
        <WorkspaceErrorBoundary>{children}</WorkspaceErrorBoundary>
      </main>
      {mounted && (
        <>
          <PresenceHeartbeat />
          <UpgradeModal />
          <FeedbackModal />
          <CommandPalette />
        </>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return <ShellInner>{children}</ShellInner>;
}
