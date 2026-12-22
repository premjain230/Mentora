import React from "react";
import Link from "next/link";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

const common = require("../../../server/workspace/common");

async function loadApp(slug: string) {
  const clean = String(slug || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .slice(0, 64);
  if (!clean) return null;
  try {
    const snap = await common.firestore().collection("publishedApps").doc(clean).get();
    if (!snap.exists) return null;
    const d = snap.data() || {};
    return {
      slug: snap.id,
      appName: String(d.appName || snap.id),
      ownerHandle: String(d.ownerHandle || "builder"),
      code: String(d.code || ""),
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const app = await loadApp(params.slug);
  return {
    title: app ? `${app.appName} — Built with Learning Allied` : "App Not Found | Learning Allied",
    description: app
      ? `Live web app built in plain English & HTML/CSS/JS by @${app.ownerHandle} on Learning Allied Build Studio.`
      : "This hosted app could not be found.",
  };
}

export default async function HostedAppPage({
  params,
}: {
  params: { slug: string };
}) {
  const app = await loadApp(params.slug);

  if (!app) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 14,
          padding: 24,
          fontFamily: "system-ui, -apple-system, sans-serif",
          background: "#f8fbff",
          color: "#0f172a",
          textAlign: "center",
        }}
      >
        <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800 }}>App not found</h1>
        <p style={{ margin: 0, color: "#475569", maxWidth: 420 }}>
          No published app exists at <strong>/apps/{params.slug}</strong> yet. Build and publish your own in minutes.
        </p>
        <Link
          href="/build"
          style={{
            padding: "10px 22px",
            borderRadius: 999,
            background: "#2563eb",
            color: "#fff",
            textDecoration: "none",
            fontWeight: 700,
            fontSize: 14,
          }}
        >
          Open Build Studio →
        </Link>
      </div>
    );
  }

  return (
    <div style={{ position: "relative", width: "100vw", height: "100vh", overflow: "hidden", background: "#fff" }}>
      <iframe
        title={app.appName}
        sandbox="allow-scripts allow-forms"
        srcDoc={app.code}
        style={{ width: "100%", height: "100%", border: "none", display: "block" }}
      />
      <Link
        href="/build"
        style={{
          position: "fixed",
          right: 14,
          bottom: 14,
          zIndex: 50,
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "7px 12px",
          borderRadius: 999,
          background: "rgba(15, 23, 42, 0.88)",
          color: "#ffffff",
          fontSize: 11.5,
          fontWeight: 600,
          textDecoration: "none",
          backdropFilter: "blur(8px)",
          boxShadow: "0 8px 24px rgba(0,0,0,0.22)",
        }}
      >
        <span>Built with Learning Allied</span>
        <span style={{ color: "#60a5fa" }}>→</span>
      </Link>
    </div>
  );
}
