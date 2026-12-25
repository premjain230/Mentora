"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged, type User } from "firebase/auth";
import { initFirebase } from "@/lib/firebase";
import { PLAN_CONFIG, formatBytesCompact } from "@/lib/plan-config";
import { workspaceRequest } from "@/lib/workspace/client";

interface LedgerItem {
  id: string;
  status?: string;
  requestStatus?: string;
  source?: string;
  model?: string | null;
  provider?: string | null;
  usageSource?: "actual" | "estimated";
  inputTokens?: number | null;
  outputTokens?: number | null;
  totalTokens?: number | null;
  tokens?: number;
  usdDelta?: number;
  createdAt?: string;
  settledAt?: string;
}

interface CreditsData {
  plan: "free" | "pro";
  planLabel: string;
  date: string;
  resetAt?: string;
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
  storageLimitBytes?: number;
  storageLimitMb?: number;
  pctRemaining: number;
  history?: LedgerItem[];
  fallback?: string;
}

interface StorageQuota {
  usedBytes: number;
  limitBytes: number;
  plan: string;
  count?: number;
}

export default function UsageCreditsPage() {
  const [data, setData] = useState<CreditsData | null>(null);
  const [storage, setStorage] = useState<StorageQuota | null>(null);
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
        setStorage(null);
        setLoading(false);
        return;
      }
      const token = await user.getIdToken();
      const [creditsRes, libRes] = await Promise.all([
        fetch("/api/credits?history=1&limit=30", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }),
        workspaceRequest<{ quota?: StorageQuota }>("library", { query: { limit: 1 } }).catch(() => null),
      ]);
      const json = await creditsRes.json().catch(() => null);
      if (!creditsRes.ok) throw new Error(json?.error || "Could not load credits.");
      setData(json as CreditsData);
      if (libRes?.quota) setStorage(libRes.quota);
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

  const activeTier = data?.plan === "pro" ? PLAN_CONFIG.pro : PLAN_CONFIG.free;
  const remainingUsd = data
    ? Number(data.monthlyRemainingUsd ?? data.remainingCreditsUsd ?? 0).toFixed(2)
    : "0.00";
  const monthlyUsd = data
    ? Number(data.monthlyCreditsUsd ?? data.dailyCreditsUsd ?? activeTier.monthlyCreditsUsd).toFixed(2)
    : activeTier.monthlyCreditsUsd.toFixed(2);
  const prepaidUsd = data ? Number(data.prepaidCreditsUsd ?? 0).toFixed(2) : "0.00";
  const tokenLimit = data
    ? Number(data.monthlyTokenLimit ?? data.dailyTokenLimit ?? activeTier.monthlyTokenLimit)
    : activeTier.monthlyTokenLimit;
  const pctRemaining = data ? Math.max(0, Math.min(100, Number(data.pctRemaining) || 0)) : 0;

  const storageLimitBytes = storage?.limitBytes ?? data?.storageLimitBytes ?? activeTier.libraryStorageBytes;
  const storageUsedBytes = storage?.usedBytes ?? 0;
  const storageRemainingBytes = Math.max(0, storageLimitBytes - storageUsedBytes);
  const storagePctUsed = storageLimitBytes > 0 ? Math.min(100, Math.round((storageUsedBytes / storageLimitBytes) * 100)) : 0;
  const history = Array.isArray(data?.history) ? data!.history : [];

  return (
    <div
      style={{
        maxWidth: 940,
        margin: "0 auto",
        padding: "36px 20px 72px",
        color: "var(--text-primary)",
      }}
    >
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: "1.65rem", fontWeight: 600, margin: 0, letterSpacing: "-0.02em" }}>
          Usage &amp; Credits
        </h1>
        <p style={{ fontSize: "0.92rem", color: "var(--text-secondary)", marginTop: 6, marginBottom: 0 }}>
          Real token consumption, monthly credit allowances, Library storage, and plan limits for your account.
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
        <div style={{ fontSize: "0.9rem", color: "var(--text-secondary)" }}>Loading your usage…</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column" }}>
          {/* Monthly AI Credits */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 24,
              padding: "26px 0",
              borderTop: "1px solid var(--border)",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontSize: "0.98rem", fontWeight: 600 }}>
                Monthly AI credits ({activeTier.label})
              </div>
              <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)", margin: "6px 0 0", lineHeight: 1.5 }}>
                Your {activeTier.label} includes ${activeTier.monthlyCreditsUsd.toFixed(2)} ({activeTier.monthlyTokenLimit.toLocaleString()} tokens/month) across AI Chat, Jarvis, Notebook AI, Course AI, Web Research, and Voice.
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
                <span style={{ color: "var(--text-muted)" }}>${monthlyUsd} / month</span>
              </div>
              <div
                style={{
                  height: 12,
                  borderRadius: 999,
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
                    borderRadius: 999,
                    transition: "width 280ms ease",
                  }}
                />
              </div>
              <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: 8 }}>
                {Number(data?.tokensUsed || 0).toLocaleString()} of {tokenLimit.toLocaleString()} tokens used · {activeTier.resetPeriodLabel}
              </div>
            </div>
          </div>

          {/* Library Storage Quota */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 24,
              padding: "26px 0",
              borderTop: "1px solid var(--border)",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontSize: "0.98rem", fontWeight: 600 }}>Library storage</div>
              <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)", margin: "6px 0 0", lineHeight: 1.5 }}>
                Free accounts include {PLAN_CONFIG.free.libraryStorageMb} MB. Pro accounts include {PLAN_CONFIG.pro.libraryStorageMb} MB. Enforced on the server during upload and editing.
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
                <strong style={{ fontWeight: 600 }}>
                  {formatBytesCompact(storageUsedBytes)} used
                </strong>
                <span style={{ color: "var(--text-muted)" }}>
                  {formatBytesCompact(storageRemainingBytes)} remaining of {Math.round(storageLimitBytes / (1024 * 1024))} MB
                </span>
              </div>
              <div
                style={{
                  height: 12,
                  borderRadius: 999,
                  background: "var(--bg-active)",
                  border: "1px solid var(--border-subtle)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${storagePctUsed}%`,
                    background: storagePctUsed >= 90 ? "var(--rose, #ef4444)" : "var(--text-primary)",
                    borderRadius: 999,
                    transition: "width 280ms ease",
                  }}
                />
              </div>
              <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: 8 }}>
                <Link href="/library" style={{ color: "var(--text-primary)", textDecoration: "underline" }}>
                  Manage Library files
                </Link>
                {data?.plan !== "pro" ? (
                  <>
                    {" · "}
                    <Link href="/subscription" style={{ color: "var(--text-primary)", textDecoration: "underline" }}>
                      Upgrade to Pro for {PLAN_CONFIG.pro.libraryStorageMb} MB
                    </Link>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          {/* Bonus & prepaid credits */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 24,
              padding: "26px 0",
              borderTop: "1px solid var(--border)",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontSize: "0.98rem", fontWeight: 600 }}>Bonus &amp; prepaid credits</div>
              <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)", margin: "6px 0 0", lineHeight: 1.5 }}>
                Includes your $3.00 one-time signup bonus. Pro includes ${PLAN_CONFIG.pro.monthlyCreditsUsd.toFixed(2)}/month ({PLAN_CONFIG.pro.monthlyTokenLimit.toLocaleString()} tokens) — it is not unlimited.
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
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Bonus balance</div>
                <div style={{ fontSize: "1.1rem", fontWeight: 600, marginTop: 2 }}>${prepaidUsd}</div>
              </div>
              <Link
                href="/subscription"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "9px 18px",
                  borderRadius: 999,
                  background: "var(--btn-primary-bg)",
                  color: "var(--btn-primary-fg)",
                  fontSize: "0.86rem",
                  fontWeight: 500,
                  textDecoration: "none",
                }}
              >
                {data?.plan === "pro" ? "Manage Pro" : "View Plans"}
              </Link>
            </div>
          </div>

          {/* Real Plan Allowances Table */}
          <div style={{ padding: "26px 0", borderTop: "1px solid var(--border)" }}>
            <div style={{ fontSize: "0.98rem", fontWeight: 600, marginBottom: 4 }}>
              Actual Free vs Pro Limits
            </div>
            <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)", margin: "0 0 14px" }}>
              Generated directly from our server quota configuration. Neither plan is advertised as unlimited.
            </p>
            <div style={{ overflowX: "auto", border: "1px solid var(--border)", borderRadius: 12 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.86rem" }}>
                <thead>
                  <tr style={{ background: "var(--bg-elevated)", textAlign: "left" }}>
                    <th style={{ padding: "10px 14px", borderBottom: "1px solid var(--border)" }}>Resource</th>
                    <th style={{ padding: "10px 14px", borderBottom: "1px solid var(--border)" }}>Free</th>
                    <th style={{ padding: "10px 14px", borderBottom: "1px solid var(--border)" }}>Pro</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-subtle)" }}>Monthly AI Credits</td>
                    <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-subtle)" }}>${PLAN_CONFIG.free.monthlyCreditsUsd.toFixed(2)} ({PLAN_CONFIG.free.monthlyTokenLimit.toLocaleString()} tokens)</td>
                    <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-subtle)" }}>${PLAN_CONFIG.pro.monthlyCreditsUsd.toFixed(2)} ({PLAN_CONFIG.pro.monthlyTokenLimit.toLocaleString()} tokens)</td>
                  </tr>
                  <tr>
                    <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-subtle)" }}>Daily Guided AI Chat / Analysis</td>
                    <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-subtle)" }}>{PLAN_CONFIG.free.dailyChatGuide}/day</td>
                    <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-subtle)" }}>{PLAN_CONFIG.pro.dailyChatGuide}/day (fair-use)</td>
                  </tr>
                  <tr>
                    <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-subtle)" }}>Study Planner Allowance</td>
                    <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-subtle)" }}>{PLAN_CONFIG.free.dailyPlannerMinutes} min/day</td>
                    <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-subtle)" }}>{PLAN_CONFIG.pro.dailyPlannerMinutes} min/day</td>
                  </tr>
                  <tr>
                    <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-subtle)" }}>Library File Storage</td>
                    <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-subtle)" }}>{PLAN_CONFIG.free.libraryStorageMb} MB</td>
                    <td style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-subtle)" }}>{PLAN_CONFIG.pro.libraryStorageMb} MB</td>
                  </tr>
                  <tr>
                    <td style={{ padding: "10px 14px" }}>Course Access</td>
                    <td style={{ padding: "10px 14px" }}>{PLAN_CONFIG.free.courseAccess}</td>
                    <td style={{ padding: "10px 14px" }}>{PLAN_CONFIG.pro.courseAccess}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Promo code */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 24,
              padding: "26px 0",
              borderTop: "1px solid var(--border)",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontSize: "0.98rem", fontWeight: 600 }}>Promo code</div>
              <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)", margin: "6px 0 0", lineHeight: 1.5 }}>
                Enter a verified promo code to add bonus credits to your account.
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
                    background: "var(--btn-primary-bg)",
                    color: "var(--btn-primary-fg)",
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
                    color: promoStatus.type === "ok" ? "var(--green, #10b981)" : "var(--rose, #ef4444)",
                  }}
                >
                  {promoStatus.msg}
                </div>
              )}
            </form>
          </div>

          {/* Real Token Usage Ledger */}
          <div style={{ padding: "26px 0 0", borderTop: "1px solid var(--border)" }}>
            <div style={{ fontSize: "0.98rem", fontWeight: 600, marginBottom: 4 }}>
              Recent AI Token Ledger
            </div>
            <p style={{ fontSize: "0.84rem", color: "var(--text-secondary)", margin: "0 0 14px" }}>
              Provider-reported token counts are labeled &ldquo;Actual&rdquo;. When a provider omits usage metadata, the entry is clearly labeled &ldquo;Estimated&rdquo;. Failed requests are released or refunded automatically.
            </p>
            {history.length === 0 ? (
              <div
                style={{
                  padding: "20px",
                  borderRadius: 12,
                  border: "1px solid var(--border)",
                  background: "var(--bg-card)",
                  fontSize: "0.86rem",
                  color: "var(--text-muted)",
                }}
              >
                No recorded AI usage entries yet this period.
              </div>
            ) : (
              <div style={{ overflowX: "auto", border: "1px solid var(--border)", borderRadius: 12 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
                  <thead>
                    <tr style={{ background: "var(--bg-elevated)", textAlign: "left" }}>
                      <th style={{ padding: "9px 12px", borderBottom: "1px solid var(--border)" }}>Feature</th>
                      <th style={{ padding: "9px 12px", borderBottom: "1px solid var(--border)" }}>Provider / Model</th>
                      <th style={{ padding: "9px 12px", borderBottom: "1px solid var(--border)" }}>Tokens (In / Out / Total)</th>
                      <th style={{ padding: "9px 12px", borderBottom: "1px solid var(--border)" }}>Source</th>
                      <th style={{ padding: "9px 12px", borderBottom: "1px solid var(--border)" }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((item) => {
                      const total = item.totalTokens ?? item.tokens ?? 0;
                      const inTok = item.inputTokens != null ? item.inputTokens.toLocaleString() : "—";
                      const outTok = item.outputTokens != null ? item.outputTokens.toLocaleString() : "—";
                      return (
                        <tr key={item.id}>
                          <td style={{ padding: "9px 12px", borderBottom: "1px solid var(--border-subtle)" }}>
                            {item.source || "ai"}
                          </td>
                          <td style={{ padding: "9px 12px", borderBottom: "1px solid var(--border-subtle)", color: "var(--text-secondary)" }}>
                            {[item.provider, item.model].filter(Boolean).join(" · ") || "—"}
                          </td>
                          <td style={{ padding: "9px 12px", borderBottom: "1px solid var(--border-subtle)" }}>
                            {inTok} / {outTok} / <strong>{Number(total).toLocaleString()}</strong>
                          </td>
                          <td style={{ padding: "9px 12px", borderBottom: "1px solid var(--border-subtle)" }}>
                            {item.usageSource === "actual" ? "Actual" : "Estimated"}
                          </td>
                          <td style={{ padding: "9px 12px", borderBottom: "1px solid var(--border-subtle)" }}>
                            {item.status === "refunded"
                              ? "Refunded"
                              : item.status === "released"
                              ? "Released"
                              : item.status === "reserved"
                              ? "In progress"
                              : "Settled"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
