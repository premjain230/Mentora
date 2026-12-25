"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

interface ProofData {
  username: string | null;
  displayName: string;
  photoURL: string | null;
  headline: string;
  occupationRole: string;
  primaryGoal: string;
  bio: string;
  skills: string[];
  learningInterests: string[];
  learningGoals: string[];
  socialLinks: {
    linkedin: string | null;
    github: string | null;
    instagram: string | null;
    youtube: string | null;
  };
  stats: {
    highestScore: number | null;
    bestCategoryLabel: string | null;
    completedSimulationsCount: number;
    currentStreak: number;
    longestStreak: number;
    projectsCount: number;
    masteredConceptsCount: number;
    completedLessonsCount: number;
  };
  projects: Array<{
    id: string;
    title: string;
    runtimeType: string;
    defendedLive?: boolean;
    updatedAt: string | null;
  }>;
  studios: Array<{
    id: string;
    skillName: string;
    masteryPct: number;
    updatedAt: string | null;
  }>;
  achievements: Array<{
    id: string;
    title: string;
    detail: string;
  }>;
  memberSince: string | null;
  verifiedAt: string;
}

function formatDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

export function ProofOfWorkView({ username }: { username: string }) {
  const [proof, setProof] = useState<ProofData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [focusRole, setFocusRole] = useState<"all" | "backend" | "frontend" | "ai" | "product">("all");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = (new URLSearchParams(window.location.search).get("focus") || "").toLowerCase();
    if (raw === "backend" || raw === "frontend" || raw === "ai" || raw === "product") {
      setFocusRole(raw);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/proof/${encodeURIComponent(username)}`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error || "Proof-of-Work profile not found.");
        return body.proof as ProofData;
      })
      .then((data) => {
        if (!cancelled) setProof(data);
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || "Could not load Proof-of-Work resume.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [username]);

  const handleCopy = async () => {
    try {
      const url = new URL(window.location.href);
      if (focusRole === "all") url.searchParams.delete("focus");
      else url.searchParams.set("focus", focusRole);
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore clipboard error */
    }
  };

  const roleKeywords: Record<string, string[]> = {
    backend: ["python", "sql", "node", "api", "system", "database", "go", "java", "docker", "backend"],
    frontend: ["react", "typescript", "javascript", "css", "html", "ui", "ux", "web", "next", "frontend"],
    ai: ["ai", "ml", "llm", "python", "data", "model", "prompt", "research", "machine"],
    product: ["product", "strategy", "pitch", "startup", "design", "growth", "writing", "speaking"],
  };

  const rankByFocus = (text: string) => {
    if (focusRole === "all") return 0;
    const lower = text.toLowerCase();
    return (roleKeywords[focusRole] || []).some((kw) => lower.includes(kw)) ? -1 : 1;
  };

  const orderedSkills = proof
    ? [...proof.skills].sort((a, b) => rankByFocus(a) - rankByFocus(b))
    : [];
  const orderedProjects = proof
    ? [...proof.projects].sort(
        (a, b) => rankByFocus(`${a.title} ${a.runtimeType}`) - rankByFocus(`${b.title} ${b.runtimeType}`)
      )
    : [];

  const initial = (proof?.displayName || "L").charAt(0).toUpperCase();

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--bg-base, #0b0b0e)",
        color: "var(--text-primary, #f4f4f5)",
        padding: "28px 18px 64px",
        fontFamily: "var(--font-main, system-ui, -apple-system, sans-serif)",
      }}
    >
      <div style={{ maxWidth: 920, margin: "0 auto" }}>
        {/* Top Action Bar */}
        <div
          className="proof-no-print"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 20,
          }}
        >
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              color: "inherit",
              textDecoration: "none",
              fontWeight: 700,
              fontSize: 15,
            }}
          >
            <img src="/learningallied-white.svg" alt="" width={24} height={24} />
            <span>Learning Allied</span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: "2px 8px",
                borderRadius: 999,
                background: "rgba(59,130,246,0.16)",
                color: "#60a5fa",
                border: "1px solid rgba(59,130,246,0.3)",
              }}
            >
              Verified Proof of Work
            </span>
          </Link>

          {proof ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <select
                aria-label="Tailor Proof of Work for role"
                value={focusRole}
                onChange={(e) => {
                  const next = e.target.value as "all" | "backend" | "frontend" | "ai" | "product";
                  setFocusRole(next);
                  const url = new URL(window.location.href);
                  if (next === "all") url.searchParams.delete("focus");
                  else url.searchParams.set("focus", next);
                  window.history.replaceState({}, "", url.toString());
                }}
                style={{
                  padding: "7px 10px",
                  borderRadius: 10,
                  border: "1px solid rgba(255,255,255,0.14)",
                  background: "rgba(255,255,255,0.06)",
                  color: "inherit",
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                <option value="all" style={{ color: "#111" }}>Tailor: All Roles</option>
                <option value="backend" style={{ color: "#111" }}>Tailor: Backend</option>
                <option value="frontend" style={{ color: "#111" }}>Tailor: Frontend</option>
                <option value="ai" style={{ color: "#111" }}>Tailor: AI / ML</option>
                <option value="product" style={{ color: "#111" }}>Tailor: Product</option>
              </select>
              <button
                type="button"
                onClick={handleCopy}
                style={{
                  padding: "7px 14px",
                  borderRadius: 10,
                  border: "1px solid rgba(255,255,255,0.14)",
                  background: "rgba(255,255,255,0.06)",
                  color: "inherit",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {copied ? "✓ Link Copied" : "Copy Share Link"}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                style={{
                  padding: "7px 14px",
                  borderRadius: 10,
                  border: "none",
                  background: "#3b82f6",
                  color: "#fff",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Print / Save PDF
              </button>
            </div>
          ) : null}
        </div>

        {loading ? (
          <div
            style={{
              padding: 48,
              borderRadius: 20,
              border: "1px solid rgba(255,255,255,0.1)",
              background: "rgba(255,255,255,0.03)",
              textAlign: "center",
              color: "#a1a1aa",
            }}
          >
            Loading verified Proof-of-Work resume…
          </div>
        ) : error || !proof ? (
          <div
            style={{
              padding: 40,
              borderRadius: 20,
              border: "1px solid rgba(239,68,68,0.28)",
              background: "rgba(239,68,68,0.08)",
              textAlign: "center",
            }}
          >
            <h1 style={{ margin: "0 0 8px", fontSize: 20 }}>Profile Unavailable</h1>
            <p style={{ margin: "0 0 20px", fontSize: 14, color: "#fca5a5" }}>
              {error || "This Proof-of-Work link could not be found."}
            </p>
            <Link
              href="/"
              style={{
                display: "inline-block",
                padding: "9px 18px",
                borderRadius: 10,
                background: "#3b82f6",
                color: "#fff",
                textDecoration: "none",
                fontWeight: 600,
                fontSize: 13.5,
              }}
            >
              Go to Learning Allied
            </Link>
          </div>
        ) : (
          <article
            style={{
              borderRadius: 22,
              border: "1px solid var(--border-strong)",
              background: "var(--bg-card)",
              overflow: "hidden",
              boxShadow: "var(--shadow-lg)",
            }}
          >
            {/* Header Banner */}
            <header
              style={{
                padding: "32px 28px 26px",
                background: "var(--bg-elevated)",
                borderBottom: "1px solid var(--border)",
                display: "flex",
                alignItems: "center",
                gap: 20,
                flexWrap: "wrap",
              }}
            >
              {proof.photoURL ? (
                <img
                  src={proof.photoURL}
                  alt={proof.displayName}
                  width={76}
                  height={76}
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: 20,
                    objectFit: "cover",
                    border: "2px solid rgba(255,255,255,0.16)",
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: 20,
                    background: "linear-gradient(135deg,#3b82f6,#10b981)",
                    display: "grid",
                    placeItems: "center",
                    fontSize: 30,
                    fontWeight: 800,
                    color: "#fff",
                  }}
                >
                  {initial}
                </div>
              )}

              <div style={{ flex: 1, minWidth: 220 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: "-0.02em" }}>
                    {proof.displayName}
                  </h1>
                  {proof.username ? (
                    <span style={{ fontSize: 14, color: "#93c5fd", fontWeight: 600 }}>
                      @{proof.username}
                    </span>
                  ) : null}
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: "rgba(16,185,129,0.16)",
                      color: "#34d399",
                      border: "1px solid rgba(16,185,129,0.32)",
                    }}
                  >
                    ✓ Verified Activity
                  </span>
                </div>
                <p style={{ margin: "6px 0 0", fontSize: 15, color: "var(--text-secondary)" }}>
                  {proof.headline || proof.occupationRole || "Independent Learner & Builder"}
                </p>
                <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 10, fontSize: 12.5, color: "var(--text-muted)" }}>
                  {proof.memberSince ? <span>Member since {formatDate(proof.memberSince)}</span> : null}
                  {proof.socialLinks.github ? (
                    <a href={proof.socialLinks.github} target="_blank" rel="noopener noreferrer" style={{ color: "#93c5fd" }}>
                      GitHub ↗
                    </a>
                  ) : null}
                  {proof.socialLinks.linkedin ? (
                    <a href={proof.socialLinks.linkedin} target="_blank" rel="noopener noreferrer" style={{ color: "#93c5fd" }}>
                      LinkedIn ↗
                    </a>
                  ) : null}
                  {proof.socialLinks.youtube ? (
                    <a href={proof.socialLinks.youtube} target="_blank" rel="noopener noreferrer" style={{ color: "#93c5fd" }}>
                      YouTube ↗
                    </a>
                  ) : null}
                  {proof.socialLinks.instagram ? (
                    <a href={proof.socialLinks.instagram} target="_blank" rel="noopener noreferrer" style={{ color: "#93c5fd" }}>
                      Instagram ↗
                    </a>
                  ) : null}
                </div>
              </div>
            </header>

            <div style={{ padding: "24px 28px 32px", display: "flex", flexDirection: "column", gap: 26 }}>
              {/* Verified Stats Strip */}
              <section
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                  gap: 12,
                }}
              >
                <div style={{ padding: 16, borderRadius: 14, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: 24, fontWeight: 800 }}>
                    {proof.stats.highestScore !== null ? `${proof.stats.highestScore}/100` : "—"}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                    Best Live Practice Score
                  </div>
                  {proof.stats.bestCategoryLabel ? (
                    <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 4 }}>
                      {proof.stats.bestCategoryLabel}
                    </div>
                  ) : null}
                </div>
                <div style={{ padding: 16, borderRadius: 14, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: 24, fontWeight: 800 }}>{proof.stats.projectsCount}</div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>Completed Projects</div>
                </div>
                <div style={{ padding: 16, borderRadius: 14, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: 24, fontWeight: 800 }}>{proof.stats.longestStreak}d</div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                    Longest Streak ({proof.stats.currentStreak}d active)
                  </div>
                </div>
                <div style={{ padding: 16, borderRadius: 14, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: 24, fontWeight: 800 }}>{proof.stats.completedSimulationsCount}</div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>Live Simulations Completed</div>
                </div>
                <div style={{ padding: 16, borderRadius: 14, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: 24, fontWeight: 800 }}>{proof.stats.masteredConceptsCount}</div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>Concepts Mastered</div>
                </div>
              </section>

              {/* Bio */}
              {proof.bio ? (
                <section>
                  <h2 style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
                    Summary
                  </h2>
                  <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.65, color: "var(--text-primary)" }}>{proof.bio}</p>
                </section>
              ) : null}

              {/* Demonstrated Capabilities */}
              {proof.skills.length > 0 ? (
                <section>
                  <h2 style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
                    Demonstrated Capabilities
                  </h2>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {orderedSkills.map((cap) => (
                      <span
                        key={cap}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 999,
                          fontSize: 13,
                          fontWeight: 500,
                          background: "var(--bg-elevated)",
                          border: "1px solid var(--border-strong)",
                          color: "var(--text-primary)",
                        }}
                      >
                        {cap}
                      </span>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Course Progress & Certificates */}
              {proof.studios.length > 0 ? (
                <section>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                    <h2 style={{ margin: 0, fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
                      Courses &amp; Certificates
                    </h2>
                    <Link
                      href="/course"
                      className="proof-no-print"
                      style={{ fontSize: 12, color: "var(--text-primary)", textDecoration: "underline", fontWeight: 500 }}
                    >
                      Open Courses →
                    </Link>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
                    {proof.studios.map((st) => (
                      <div key={st.id} style={{ padding: 14, borderRadius: 12, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, fontWeight: 600, marginBottom: 8 }}>
                          <span>{st.skillName}</span>
                          <span style={{ color: "var(--green, #10b981)" }}>{st.masteryPct}%</span>
                        </div>
                        <div style={{ height: 6, borderRadius: 999, background: "var(--chart-track)", overflow: "hidden" }}>
                          <div style={{ width: `${st.masteryPct}%`, height: "100%", background: "var(--green, #10b981)" }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Completed Course Projects & Assignments */}
              {proof.projects.length > 0 ? (
                <section>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                    <h2 style={{ margin: 0, fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
                      Completed Projects &amp; Assignments
                    </h2>
                    <Link
                      href="/crucible?category=technical_interview"
                      className="proof-no-print"
                      style={{ fontSize: 12, color: "var(--text-primary)", textDecoration: "underline", fontWeight: 500 }}
                    >
                      Defend a project live →
                    </Link>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10 }}>
                    {orderedProjects.map((p) => (
                      <div key={p.id} style={{ padding: 14, borderRadius: 12, background: "var(--bg-elevated)", border: "1px solid var(--border)" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>{p.title}</div>
                          {p.defendedLive ? (
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: "2px 7px",
                                borderRadius: 999,
                                background: "var(--green-soft)",
                                color: "var(--green, #10b981)",
                                border: "1px solid var(--green, #10b981)",
                                whiteSpace: "nowrap",
                              }}
                            >
                              ✓ Defended Live
                            </span>
                          ) : null}
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 12, color: "var(--text-muted)" }}>
                          <span style={{ textTransform: "uppercase", letterSpacing: "0.04em" }}>{p.runtimeType}</span>
                          <span>{formatDate(p.updatedAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Verified Achievements */}
              {proof.achievements.length > 0 ? (
                <section>
                  <h2 style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
                    Verified Proof Badges
                  </h2>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
                    {proof.achievements.map((a) => (
                      <div key={a.id} style={{ padding: 14, borderRadius: 12, background: "var(--green-soft)", border: "1px solid var(--green, #10b981)" }}>
                        <div style={{ fontWeight: 700, fontSize: 14, color: "var(--text-primary)" }}>✓ {a.title}</div>
                        <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 4 }}>{a.detail}</div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Evidence Vault — Anti-Imposter Syndrome Receipts */}
              <section
                style={{
                  padding: 18,
                  borderRadius: 14,
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-strong)",
                }}
              >
                <h2 style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
                  Evidence Vault (Verified Growth Receipts)
                </h2>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.75, color: "var(--text-primary)" }}>
                  <li>
                    Completed <strong>{proof.stats.projectsCount}</strong> hands-on project{proof.stats.projectsCount === 1 ? "" : "s"}.
                  </li>
                  <li>
                    Completed <strong>{proof.stats.completedSimulationsCount}</strong> live AI simulation{proof.stats.completedSimulationsCount === 1 ? "" : "s"}
                    {proof.stats.highestScore !== null ? ` with a verified best score of ${proof.stats.highestScore}/100` : ""}.
                  </li>
                  <li>
                    Built a longest verified learning streak of <strong>{proof.stats.longestStreak}</strong> day{proof.stats.longestStreak === 1 ? "" : "s"} and mastered <strong>{proof.stats.masteredConceptsCount}</strong> concept{proof.stats.masteredConceptsCount === 1 ? "" : "s"}.
                  </li>
                </ul>
              </section>

              {/* Learning Goals */}
              {proof.learningGoals.length > 0 ? (
                <section>
                  <h2 style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
                    Current Goals
                  </h2>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.7, color: "var(--text-primary)" }}>
                    {proof.learningGoals.map((g) => (
                      <li key={g}>{g}</li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <footer
                style={{
                  borderTop: "1px solid var(--border)",
                  paddingTop: 18,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 14,
                  fontSize: 12,
                  color: "var(--text-muted)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=96x96&data=${encodeURIComponent(
                      `https://www.learningallied.world/u/${proof.username || username}/proof${
                        focusRole !== "all" ? `?focus=${focusRole}` : ""
                      }`
                    )}`}
                    alt="QR code for this Proof-of-Work resume"
                    width={64}
                    height={64}
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: 8,
                      background: "#fff",
                      padding: 4,
                      border: "1px solid var(--border)",
                    }}
                  />
                  <div>
                    <div style={{ color: "var(--text-primary)", fontWeight: 600, fontSize: 12.5 }}>
                      Scan to verify live Proof of Work
                    </div>
                    <div>Drop this QR onto your resume, slide deck, or portfolio.</div>
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div>Verified dynamically from live Learning Allied activity</div>
                  <div>Updated {formatDate(proof.verifiedAt)}</div>
                </div>
              </footer>
            </div>
          </article>
        )}
      </div>

      <style jsx>{`
        @media print {
          .proof-no-print {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}
