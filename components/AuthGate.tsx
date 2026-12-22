"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "./AuthContext";
import {
  getOnboardingRoute,
  hasCompletedHomeVisit,
  isOnboardingCompleted,
} from "@/lib/auth-flow";

const HOME_PATHS = new Set(["/home", "/dashboard"]);

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, userData, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname() || "";

  const onboardingDone = Boolean(user && isOnboardingCompleted(user.uid, userData));
  const isHomeRoute = HOME_PATHS.has(pathname);
  const homeDone = Boolean(user && (isHomeRoute || hasCompletedHomeVisit(user.uid, userData)));

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!user.emailVerified) {
      router.replace("/verify-email");
      return;
    }
    if (!onboardingDone) {
      router.replace(getOnboardingRoute());
      return;
    }
    if (!homeDone) {
      router.replace("/home");
    }
  }, [user, loading, onboardingDone, homeDone, router]);

  if (loading || !user || !user.emailVerified || !onboardingDone || !homeDone) {
    return (
      <div
        className="ld-splash auth-gate-splash"
        role="status"
        aria-label="Loading Learning Allied"
      >
        <div className="ld">
          <img
            src="/learningallied-white.svg"
            alt=""
            width={60}
            height={60}
            decoding="async"
          />
          <div className="ld-bar" />
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
