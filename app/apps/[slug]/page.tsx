import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { getSupabaseAdmin } from "../../../lib/supabase-admin";

export const dynamic = "force-dynamic";

const common = require("../../../server/workspace/common");

async function loadAppFromSupabase(clean: string, countView = false) {
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  try {
    const { data, error } = await sb
      .from("published_apps")
      .select("slug, app_name, owner_handle, code, searchable, is_public, seo_description")
      .eq("slug", clean)
      .maybeSingle();
    if (error || !data) return null;
    if (countView && data.is_public !== false) {
      Promise.resolve(sb.rpc("increment_published_app_views", { app_slug: clean })).catch(() => {});
    }
    return {
      slug: String(data.slug),
      appName: String(data.app_name || data.slug),
      ownerHandle: String(data.owner_handle || "builder"),
      code: String(data.code || ""),
      searchable: data.searchable !== false,
      isPublic: data.is_public !== false,
      seoDescription: String(data.seo_description || ""),
    };
  } catch {
    return null;
  }
}

async function loadApp(slug: string, countView = false) {
  const clean = String(slug || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .slice(0, 64);
  if (!clean) return null;
  try {
    const ref = common.firestore().collection("publishedApps").doc(clean);
    const snap = await ref.get();
    if (!snap.exists) {
      return await loadAppFromSupabase(clean, countView);
    }
    const d = snap.data() || {};
    if (countView && d.isPublic !== false) {
      void ref
        .set(
          { views: common.adminSdk().firestore.FieldValue.increment(1) },
          { merge: true }
        )
        .catch(() => {});
    }
    return {
      slug: snap.id,
      appName: String(d.appName || snap.id),
      ownerHandle: String(d.ownerHandle || "builder"),
      code: String(d.code || ""),
      searchable: d.searchable !== false,
      isPublic: d.isPublic !== false,
      seoDescription: String(d.seoDescription || ""),
    };
  } catch {
    return await loadAppFromSupabase(clean, countView);
  }
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const app = await loadApp(params.slug, false);
  return {
    title: app ? `${app.appName} — Built with Learning Allied` : "App Not Found | Learning Allied",
    description: app
      ? app.seoDescription ||
        `Live web app built by @${app.ownerHandle} on Learning Allied Build Studio.`
      : "This hosted app could not be found.",
    robots: app && app.isPublic && app.searchable
      ? { index: true, follow: true }
      : { index: false, follow: false },
  };
}

export default async function HostedAppPage({
  params,
}: {
  params: { slug: string };
}) {
  const app = await loadApp(params.slug, true);

  if (!app || !app.isPublic) {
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
          href="/chat?mode=jarvis&build=1"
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
          Build in Jarvis AI →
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
        href="/chat?mode=jarvis&build=1"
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
