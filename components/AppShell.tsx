"use client";

import "@/lib/dom-guard";
import React, { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./AuthContext";
import { AppSidebar } from "./AppSidebar";
import { UpgradeModal } from "./UpgradeModal";
import { FeedbackModal } from "./feedback/FeedbackModal";
import { CommandPalette } from "./CommandPalette";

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
        {children}
      </main>
      {mounted && (
        <>
          <UpgradeModal />
          <FeedbackModal />
          <CommandPalette />
        </>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <ShellInner>{children}</ShellInner>
    </AuthProvider>
  );
}
