"use client";

import React, { useState } from "react";
import Link from "next/link";
import { buildAppSlug } from "@/lib/build/jarvis-build";

export interface JarvisBuildPreviewPaneProps {
  html: string;
  appName: string;
  building: boolean;
  userHandle: string;
  getAuthToken: (() => Promise<string>) | null;
  onClose: () => void;
}

export function JarvisBuildPreviewPane({
  html,
  appName,
  building,
  userHandle,
  getAuthToken,
  onClose,
}: JarvisBuildPreviewPaneProps) {
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [copied, setCopied] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  const hasHtml = Boolean(html && html.trim().length > 0);
  const slug = buildAppSlug(userHandle, appName);

  const handleCopy = async () => {
    if (!hasHtml) return;
    try {
      await navigator.clipboard.writeText(html);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  const handlePublish = async () => {
    if (!hasHtml || publishing) return;
    if (!getAuthToken) {
      setStatusMsg("Sign in to publish live.");
      return;
    }
    setPublishing(true);
    setStatusMsg("");
    try {
      const token = await getAuthToken();
      const res = await fetch("/api/build/publish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          appName: appName || "Jarvis App",
          slug,
          ownerHandle: userHandle || "builder",
          code: html,
          githubRepo: "",
          customDomain: "",
          searchable: true,
          isPublic: true,
          seoDescription: "",
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Publish failed.");
      const url = String(json?.url || `/apps/${slug}`);
      setPublishedUrl(url);
      setStatusMsg(`Published live at ${url}`);
    } catch (err: any) {
      setStatusMsg(err?.message || "Could not publish app.");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <aside
      aria-label="Live Website Preview"
      className="jarvis-build-preview-pane"
      style={{
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        minHeight: 0,
        height: "100%",
        background: "#09090b",
        color: "#ededed",
        borderLeft: "1px solid var(--border, #27272a)",
        overflow: "hidden",
      }}
    >
      <style>{`
        @media (max-width: 900px) {
          .jarvis-build-preview-pane {
            position: fixed;
            inset: 0;
            z-index: 80;
            width: 100vw;
            height: 100dvh;
            border-left: none;
          }
        }
      `}</style>
      {/* Header / Tab Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "8px 12px",
          borderBottom: "1px solid #27272a",
          background: "#0d0d10",
          flexWrap: "wrap",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            onClick={() => setTab("preview")}
            style={{
              padding: "4px 10px",
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              border: "1px solid transparent",
              background: tab === "preview" ? "#ededed" : "rgba(255,255,255,0.06)",
              color: tab === "preview" ? "#09090b" : "#d4d4d8",
            }}
          >
            Preview
          </button>
          <button
            type="button"
            onClick={() => setTab("code")}
            style={{
              padding: "4px 10px",
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              border: "1px solid transparent",
              background: tab === "code" ? "#ededed" : "rgba(255,255,255,0.06)",
              color: tab === "code" ? "#09090b" : "#d4d4d8",
            }}
          >
            Code
          </button>

          {tab === "preview" && hasHtml ? (
            <div style={{ display: "flex", gap: 4, marginLeft: 4 }}>
              {(["desktop", "mobile"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setViewport(v)}
                  style={{
                    padding: "3px 8px",
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: "pointer",
                    border: "1px solid rgba(255,255,255,0.12)",
                    background: viewport === v ? "rgba(255,255,255,0.16)" : "transparent",
                    color: viewport === v ? "#fff" : "#a1a1aa",
                  }}
                >
                  {v === "desktop" ? "Desktop" : "Mobile"}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {tab === "code" && hasHtml ? (
            <button
              type="button"
              onClick={() => void handleCopy()}
              style={{
                padding: "4px 10px",
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 600,
                cursor: "pointer",
                border: "1px solid rgba(255,255,255,0.14)",
                background: "rgba(255,255,255,0.06)",
                color: "#ededed",
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          ) : null}

          {publishedUrl ? (
            <Link
              href={publishedUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: "4px 10px",
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 600,
                textDecoration: "none",
                border: "1px solid rgba(16,185,129,0.4)",
                background: "rgba(16,185,129,0.14)",
                color: "#6ee7b7",
              }}
            >
              Visit Live ↗
            </Link>
          ) : null}

          <button
            type="button"
            disabled={!hasHtml || publishing || building}
            onClick={() => void handlePublish()}
            style={{
              padding: "4px 11px",
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight: 700,
              cursor: !hasHtml || publishing || building ? "not-allowed" : "pointer",
              border: "none",
              background: hasHtml && !building ? "#ffffff" : "#27272a",
              color: hasHtml && !building ? "#09090b" : "#71717a",
            }}
          >
            {publishing ? "Publishing…" : "Publish"}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close live preview"
            title="Close preview"
            style={{
              width: 26,
              height: 26,
              borderRadius: 999,
              border: "1px solid rgba(255,255,255,0.12)",
              background: "transparent",
              color: "#a1a1aa",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 15,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>
      </div>

      {statusMsg ? (
        <div
          style={{
            padding: "5px 12px",
            fontSize: 11.5,
            background: "rgba(59,130,246,0.12)",
            color: "#93c5fd",
            borderBottom: "1px solid rgba(59,130,246,0.22)",
            flexShrink: 0,
          }}
        >
          {statusMsg}
        </div>
      ) : null}

      {/* Body */}
      {tab === "preview" ? (
        hasHtml ? (
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              justifyContent: "center",
              alignItems: "stretch",
              padding: viewport === "mobile" ? 16 : 0,
              background: "#09090b",
              overflow: "auto",
            }}
          >
            <iframe
              title={appName || "Live Website Preview"}
              sandbox="allow-scripts allow-forms"
              srcDoc={html}
              style={{
                width: viewport === "mobile" ? 390 : "100%",
                height: "100%",
                minHeight: 420,
                border: viewport === "mobile" ? "1px solid #27272a" : "none",
                borderRadius: viewport === "mobile" ? 20 : 0,
                background: "#fff",
              }}
            />
          </div>
        ) : (
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: 32,
              textAlign: "center",
              gap: 10,
            }}
          >
            <div style={{ fontSize: 28, color: "#a78bfa" }}>{building ? "…" : "✦"}</div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
              {building ? "Building your live preview…" : "Live preview ready"}
            </h3>
            <p style={{ margin: 0, fontSize: 12.5, color: "#71717a", maxWidth: 320, lineHeight: 1.5 }}>
              {building
                ? "Jarvis is crafting your HTML, CSS, and interactive JS. The preview will appear automatically as soon as it finishes."
                : "Describe the website or app you want to build and it will render live right here."}
            </p>
          </div>
        )
      ) : (
        <pre
          style={{
            flex: 1,
            minHeight: 0,
            margin: 0,
            padding: 14,
            overflow: "auto",
            background: "#0d1117",
            color: "#e6edf3",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: 12,
            lineHeight: 1.55,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          {hasHtml ? html : building ? "Generating code…" : "No code generated yet."}
        </pre>
      )}
    </aside>
  );
}
