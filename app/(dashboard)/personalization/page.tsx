"use client";

import React, { useEffect, useState } from "react";
import { initFirebase } from "@/lib/firebase";

type ResponseStyle = "default" | "concise" | "detailed" | "socratic" | "professional";

const STYLE_OPTIONS: Array<{ id: ResponseStyle; label: string; desc: string }> = [
  { id: "default", label: "Default", desc: "Balanced, clear, and naturally adapts to your prompt." },
  { id: "concise", label: "Concise", desc: "Direct, brief answers with minimal fluff." },
  { id: "detailed", label: "Detailed", desc: "In-depth explanations, examples, and structured breakdowns." },
  { id: "socratic", label: "Socratic Tutor", desc: "Guides you with questions so you master concepts deeply." },
  { id: "professional", label: "Professional", desc: "Crisp, executive tone ideal for strategy and work." },
];

export default function PersonalizationPage() {
  const [nickname, setNickname] = useState("");
  const [responseStyle, setResponseStyle] = useState<ResponseStyle>("default");
  const [aboutMe, setAboutMe] = useState("");
  const [responsePreferences, setResponsePreferences] = useState("");
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { auth } = await initFirebase();
        const user = auth?.currentUser;
        if (!user) {
          setLoading(false);
          return;
        }
        const token = await user.getIdToken();
        const res = await fetch("/api/personalization", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (res.ok) {
          const d = await res.json();
          setNickname(d.nickname || "");
          setResponseStyle(d.responseStyle || "default");
          setAboutMe(d.aboutMe || "");
          setResponsePreferences(d.responsePreferences || "");
          setMemoryEnabled(d.memoryEnabled !== false);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const { auth } = await initFirebase();
      const user = auth?.currentUser;
      if (!user) throw new Error("Please sign in first.");
      const token = await user.getIdToken();
      const res = await fetch("/api/personalization", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          nickname,
          responseStyle,
          aboutMe,
          responsePreferences,
          memoryEnabled,
        }),
      });
      if (!res.ok) throw new Error("Could not save changes.");
      setStatus({ type: "ok", msg: "Personalization saved." });
    } catch (err: any) {
      setStatus({ type: "err", msg: err?.message || "Failed to save." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        maxWidth: 760,
        margin: "0 auto",
        padding: "36px 24px 72px",
        color: "var(--text-primary, inherit)",
      }}
    >
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: "1.65rem", fontWeight: 600, margin: 0, letterSpacing: "-0.02em" }}>
          Personalization
        </h1>
        <p style={{ fontSize: "0.92rem", opacity: 0.65, marginTop: 6, marginBottom: 0 }}>
          Customize how Jarvis and Learning Allied AI understand and respond to you.
        </p>
      </div>

      {loading ? (
        <div style={{ fontSize: "0.9rem", opacity: 0.6 }}>Loading preferences…</div>
      ) : (
        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          {/* Nickname */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ fontSize: "0.9rem", fontWeight: 600 }}>What should Learning Allied call you?</label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="e.g., Prem"
              maxLength={60}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                border: "1px solid var(--border-color, rgba(148,163,184,0.28))",
                background: "transparent",
                color: "inherit",
                fontSize: "0.9rem",
              }}
            />
          </div>

          {/* Style selector */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <label style={{ fontSize: "0.9rem", fontWeight: 600 }}>Base style and tone</label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 10 }}>
              {STYLE_OPTIONS.map((opt) => {
                const active = responseStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setResponseStyle(opt.id)}
                    style={{
                      textAlign: "left",
                      padding: "12px 14px",
                      borderRadius: 12,
                      border: active
                        ? "1.5px solid var(--accent, #10b981)"
                        : "1px solid var(--border-color, rgba(148,163,184,0.24))",
                      background: active ? "rgba(16,185,129,0.08)" : "transparent",
                      color: "inherit",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ fontSize: "0.88rem", fontWeight: 600 }}>{opt.label}</div>
                    <div style={{ fontSize: "0.78rem", opacity: 0.65, marginTop: 3 }}>{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom instructions */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ fontSize: "0.9rem", fontWeight: 600 }}>
              What would you like AI to know about you?
            </label>
            <textarea
              value={aboutMe}
              onChange={(e) => setAboutMe(e.target.value)}
              rows={3}
              maxLength={1500}
              placeholder="e.g., I'm preparing for JEE Advanced and building a startup. I learn best with visual analogies."
              style={{
                padding: "12px 14px",
                borderRadius: 10,
                border: "1px solid var(--border-color, rgba(148,163,184,0.28))",
                background: "transparent",
                color: "inherit",
                fontSize: "0.9rem",
                resize: "vertical",
                fontFamily: "inherit",
              }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={{ fontSize: "0.9rem", fontWeight: 600 }}>
              How would you like AI to respond?
            </label>
            <textarea
              value={responsePreferences}
              onChange={(e) => setResponsePreferences(e.target.value)}
              rows={3}
              maxLength={1500}
              placeholder="e.g., Be direct, use structured bullet points, include code examples in TypeScript."
              style={{
                padding: "12px 14px",
                borderRadius: 10,
                border: "1px solid var(--border-color, rgba(148,163,184,0.28))",
                background: "transparent",
                color: "inherit",
                fontSize: "0.9rem",
                resize: "vertical",
                fontFamily: "inherit",
              }}
            />
          </div>

          {/* Memory toggle */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "16px 18px",
              borderRadius: 12,
              border: "1px solid var(--border-color, rgba(148,163,184,0.24))",
              gap: 16,
            }}
          >
            <div>
              <div style={{ fontSize: "0.92rem", fontWeight: 600 }}>Reference saved memories</div>
              <div style={{ fontSize: "0.8rem", opacity: 0.62, marginTop: 2 }}>
                Allow Jarvis and Chat to remember helpful facts and preferences across conversations.
              </div>
            </div>
            <input
              type="checkbox"
              checked={memoryEnabled}
              onChange={(e) => setMemoryEnabled(e.target.checked)}
              aria-label="Enable memory"
              style={{ width: 18, height: 18, cursor: "pointer" }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <button
              type="submit"
              disabled={saving}
              style={{
                padding: "10px 22px",
                borderRadius: 999,
                border: "none",
                background: "var(--text-primary, #111827)",
                color: "var(--bg-primary, #ffffff)",
                fontSize: "0.9rem",
                fontWeight: 500,
                cursor: saving ? "wait" : "pointer",
                opacity: saving ? 0.6 : 1,
              }}
            >
              {saving ? "Saving…" : "Save preferences"}
            </button>
            {status && (
              <span style={{ fontSize: "0.86rem", color: status.type === "ok" ? "#10b981" : "#ef4444" }}>
                {status.msg}
              </span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
