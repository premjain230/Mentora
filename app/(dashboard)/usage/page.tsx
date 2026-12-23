"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, type User } from "firebase/auth";
import { initFirebase } from "@/lib/firebase";

interface CreditsData {
  plan: "free" | "pro";
  planLabel: string;
  date: string;
  grantedToday: boolean;
  dailyCreditsUsd: number;
  monthlyCreditsUsd?: number;
  dailyTokenLimit: number;
  monthlyTokenLimit?: number;
  tokensUsed: number;
  creditsUsedUsd: number;
  remainingTokens: number;
  remainingCreditsUsd: number;
  monthlyRemainingUsd?: number;
  totalRemainingUsd?: number;
  prepaidCreditsUsd: number;
  pctRemaining: number;
  fallback?: string;
}

export default function UsageCreditsPage() {
  const [data, setData] = useState<CreditsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [promoStatus, setPromoStatus] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [applyingPromo, setApplyingPromo] = useState(false);

  const loadCredits = useCallback(async (userOverride?: User | null) => {
    setError("");
    setLoading(true);
    try {
      const { auth } = await initFirebase();
      const user = userOverride !== undefined ? userOverride : auth?.currentUser;
      if (!user) {
        setData(null);
        setLoading(false);
        return;
      }
      const token = await user.getIdToken();
      const res = await fetch("/api/credits", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Could not load credits.");
      setData(json as CreditsData);
    } catch (err: any) {
      setError(err?.message || "Failed to load credits.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    (async () => {
      try {
        const { auth } = await initFirebase();
        if (!active || !auth) {
          if (active) setLoading(false);
          return;
        }
        if (auth.currentUser) {
          void loadCredits(auth.currentUser);
        }
        unsubscribe = onAuthStateChanged(auth, (u) => {
          if (!active) return;
          void loadCredits(u);
        });
      } catch (err: any) {
        if (active) {
          setError(err?.message || "Failed to initialize auth.");
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, [loadCredits]);

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = promoCode.trim();
    if (!code || applyingPromo) return;
    setApplyingPromo(true);
    setPromoStatus(null);
    try {
      const { auth } = await initFirebase();
      const user = auth?.currentUser;
      if (!user) throw new Error("Please sign in first.");
      const token = await user.getIdToken();
      const res = await fetch("/api/credits", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: "apply_promo", code }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setPromoStatus({ type: "err", msg: json?.error || "Invalid promo code." });
      } else {
        setPromoStatus({ type: "ok", msg: "Promo code applied!" });
        setPromoCode("");
        void loadCredits();
      }
    } catch (err: any) {
      setPromoStatus({ type: "err", msg: err?.message || "Could not apply code." });
    } finally {
      setApplyingPromo(false);
    }
  };

  const remainingUsd = data
    ? Number(data.monthlyRemainingUsd ?? data.remainingCreditsUsd ?? 0).toFixed(2)
    : "0.00";
  const dailyUsd = data
    ? Number(data.monthlyCreditsUsd ?? data.dailyCreditsUsd ?? 3.0).toFixed(2)
    : "3.00";
  const prepaidUsd = data ? Number(data.prepaidCreditsUsd ?? 0).toFixed(2) : "0.00";
  const tokenLimit = data ? Number(data.monthlyTokenLimit ?? data.dailyTokenLimit ?? 300_000) : 300_000;
  const pctRemaining = data ? Math.max(0, Math.min(100, Number(data.pctRemaining) || 0)) : 0;

  return (
    <div
      style={{
        maxWidth: 900,
        margin: "0 auto",
        padding: "36px 24px 72px",
        color: "var(--text-primary)",
      }}
    >
      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: "1.65rem", fontWeight: 600, margin: 0, letterSpacing: "-0.02em" }}>
          Credits
        </h1>
        <p style={{ fontSize: "0.92rem", opacity: 0.65, marginTop: 6, marginBottom: 0 }}>
          Manage your monthly free credits, $3.00 signup bonus, and prepaid balance.
        </p>
      </div>

      {error && (
        <div
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            border: "1px solid rgba(239,68,68,0.35)",
            background: "rgba(239,68,68,0.08)",
            fontSize: "0.86rem",
            marginBottom: 20,
          }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ fontSize: "0.9rem", opacity: 0.6 }}>Loading your credits…</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column" }}>
          {/* Row 1: Free daily credits */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(220px, 1fr) minmax(260px, 1.35fr)",
              gap: 24,
              padding: "28px 0",
              borderTop: "1px solid var(--border)",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontSize: "0.98rem", fontWeight: 600 }}>Monthly free credits</div>
              <p style={{ fontSize: "0.84rem", opacity: 0.62, margin: "6px 0 0", lineHeight: 1.5 }}>
                Learning Allied grants you {data?.plan === "pro" ? "$30.00" : "$3.00"} in fresh AI credits every month across Jarvis and chat.
              </p>
            </div>
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  marginBottom: 10,
                  fontSize: "0.94rem",
                }}
              >
                <strong style={{ fontWeight: 600 }}>${remainingUsd} remaining</strong>
                <span style={{ opacity: 0.55 }}>${dailyUsd} / month</span>
              </div>
              <div
                style={{
                  height: 16,
                  borderRadius: 6,
                  background: "var(--bg-active)",
                  border: "1px solid var(--border-subtle)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${pctRemaining}%`,
                    background: "var(--la-ok, #10b981)",
                    borderRadius: 6,
                    transition: "width 280ms ease",
                  }}
                />
              </div>
              <div style={{ fontSize: "0.8rem", opacity: 0.58, marginTop: 8 }}>
                {data
                  ? `${Number(data.tokensUsed || 0).toLocaleString()} of ${tokenLimit.toLocaleString()} tokens used this month · Resets 1st of month (UTC)`
                  : "Resets 1st of month (UTC)"}
              </div>
            </div>
          </div>

          {/* Row 2: Prepaid credits */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(220px, 1fr) minmax(260px, 1.35fr)",
              gap: 24,
              padding: "28px 0",
              borderTop: "1px solid var(--border)",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontSize: "0.98rem", fontWeight: 600 }}>Bonus &amp; prepaid credits</div>
              <p style={{ fontSize: "0.84rem", opacity: 0.62, margin: "6px 0 0", lineHeight: 1.5 }}>
                Includes your $3.00 new-signup bonus. Upgrade to Pro for $30.00/month in credits and priority reasoning models.
              </p>
            </div>
            <div
              style={{
                border: "1px solid var(--border-strong)",
                borderRadius: 12,
                background: "var(--bg-card)",
                padding: "18px 20px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 16,
                flexWrap: "wrap",
              }}
            >
              <div>
                <div style={{ fontSize: "0.8rem", opacity: 0.6 }}>Remaining balance:</div>
                <div style={{ fontSize: "1.1rem", fontWeight: 600, marginTop: 2 }}>${prepaidUsd}</div>
              </div>
              <Link
                href="/subscription"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "9px 18px",
                  borderRadius: 999,
                  background: "var(--text-primary)",
                  color: "var(--bg-base)",
                  fontSize: "0.86rem",
                  fontWeight: 500,
                  textDecoration: "none",
                }}
              >
                {data?.plan === "pro" ? "Manage Pro" : "Upgrade to Pro"}
              </Link>
            </div>
          </div>

          {/* Row 3: Promo code */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(220px, 1fr) minmax(260px, 1.35fr)",
              gap: 24,
              padding: "28px 0",
              borderTop: "1px solid var(--border)",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontSize: "0.98rem", fontWeight: 600 }}>Promo code</div>
              <p style={{ fontSize: "0.84rem", opacity: 0.62, margin: "6px 0 0", lineHeight: 1.5 }}>
                You can enter a promo code to redeem bonus free credits.
              </p>
            </div>
            <form
              onSubmit={handleApplyPromo}
              style={{
                border: "1px solid var(--border-strong)",
                borderRadius: 12,
                background: "var(--bg-card)",
                padding: "16px 20px",
              }}
            >
              <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: 8 }}>
                Promo code
              </label>
              <div style={{ display: "flex", gap: 10 }}>
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="Enter code"
                  style={{
                    flex: 1,
                    padding: "9px 12px",
                    borderRadius: 8,
                    border: "1px solid var(--border-strong)",
                    background: "var(--bg-input)",
                    color: "var(--text-primary)",
                    fontSize: "0.88rem",
                    outline: "none",
                  }}
                />
                <button
                  type="submit"
                  disabled={applyingPromo || !promoCode.trim()}
                  style={{
                    padding: "9px 18px",
                    borderRadius: 999,
                    border: "none",
                    background: "var(--text-primary)",
                    color: "var(--bg-base)",
                    fontSize: "0.86rem",
                    fontWeight: 500,
                    cursor: applyingPromo ? "wait" : "pointer",
                    opacity: applyingPromo || !promoCode.trim() ? 0.5 : 1,
                  }}
                >
                  Apply
                </button>
              </div>
              {promoStatus && (
                <div
                  style={{
                    marginTop: 8,
                    fontSize: "0.8rem",
                    color: promoStatus.type === "ok" ? "#10b981" : "#ef4444",
                  }}
                >
                  {promoStatus.msg}
                </div>
              )}
            </form>
          </div>

          {/* Stack Replaced Value Tracker */}
          <div
            style={{
              padding: "24px 0 0",
              borderTop: "1px solid var(--border)",
            }}
          >
            <div style={{ fontSize: "0.98rem", fontWeight: 600, marginBottom: 4 }}>
              Tools consolidated in one balance
            </div>
            <p style={{ fontSize: "0.84rem", opacity: 0.65, margin: "0 0 14px", lineHeight: 1.5 }}>
              Instead of paying separately for 4–5 subscriptions, your single Learning Allied account covers:
            </p>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
                gap: 10,
              }}
            >
              {[
                { tool: "AI Chat & Web Research", replaces: "Generic chatbot (~$20/mo)", href: "/chat" },
                { tool: "Live Practice & Interviews", replaces: "Mock interview apps (~$29/mo)", href: "/crucible" },
                { tool: "Plans, Library & War Rooms", replaces: "Notes + AI add-on (~$18/mo)", href: "/planning" },
                { tool: "Code Studio & Proof Resume", replaces: "Sandbox + portfolio host (~$15/mo)", href: "/skills/studio" },
              ].map((item) => (
                <Link
                  key={item.tool}
                  href={item.href}
                  style={{
                    display: "block",
                    padding: "12px 14px",
                    borderRadius: 12,
                    border: "1px solid var(--border-strong)",
                    background: "var(--bg-card)",
                    color: "inherit",
                    textDecoration: "none",
                  }}
                >
                  <div style={{ fontSize: "0.86rem", fontWeight: 600 }}>{item.tool}</div>
                  <div style={{ fontSize: "0.76rem", opacity: 0.62, marginTop: 4 }}>
                    Replaces {item.replaces}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
