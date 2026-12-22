import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, isFirestoreQuotaError } from "../../../../lib/supabase-admin";

export const dynamic = "force-dynamic";

const common = require("../../../../server/workspace/common");

function mapSupabaseApp(row: any, includeCode = false) {
  const base = {
    slug: String(row.slug || ""),
    appName: String(row.app_name || row.slug || ""),
    ownerHandle: String(row.owner_handle || "builder"),
    githubRepo: String(row.github_repo || ""),
    customDomain: String(row.custom_domain || ""),
    views: Number(row.views || 0),
    searchable: row.searchable !== false,
    isPublic: row.is_public !== false,
    seoDescription: String(row.seo_description || ""),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
  return includeCode ? { ...base, code: String(row.code || "") } : base;
}

function slugify(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function getBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get("authorization") || "";
  if (!auth.toLowerCase().startsWith("bearer ")) return null;
  return auth.slice(7).trim() || null;
}

export async function GET(req: NextRequest) {
  const slug = slugify(req.nextUrl.searchParams.get("slug") || "");
  const token = getBearerToken(req);

  try {
    const db = common.firestore();

    if (slug) {
      try {
        const snap = await db.collection("publishedApps").doc(slug).get();
        if (snap.exists) {
          const d = snap.data() || {};
          return NextResponse.json({
            app: {
              slug: snap.id,
              appName: String(d.appName || snap.id),
              ownerHandle: String(d.ownerHandle || "builder"),
              code: String(d.code || ""),
              githubRepo: String(d.githubRepo || ""),
              customDomain: String(d.customDomain || ""),
              views: Number(d.views || 0),
              searchable: d.searchable !== false,
              isPublic: d.isPublic !== false,
              seoDescription: String(d.seoDescription || ""),
              updatedAt: common.toIso(d.updatedAt),
            },
          });
        }
      } catch (err) {
        if (!isFirestoreQuotaError(err)) throw err;
      }

      const sb = getSupabaseAdmin();
      if (sb) {
        const { data } = await sb
          .from("published_apps")
          .select("*")
          .eq("slug", slug)
          .maybeSingle();
        if (data) {
          return NextResponse.json({ app: mapSupabaseApp(data, true), fallback: "supabase" });
        }
      }
      return NextResponse.json({ error: "Published app not found." }, { status: 404 });
    }

    if (!token) {
      return NextResponse.json({ error: "Provide ?slug= or sign in to list your apps." }, { status: 400 });
    }
    const decoded = await common.adminSdk().auth().verifyIdToken(token);

    try {
      const snap = await db
        .collection("publishedApps")
        .where("ownerUid", "==", decoded.uid)
        .limit(30)
        .get();

      return NextResponse.json({
        apps: snap.docs.map((docSnap: any) => {
          const d = docSnap.data() || {};
          return {
            slug: docSnap.id,
            appName: String(d.appName || docSnap.id),
            githubRepo: String(d.githubRepo || ""),
            customDomain: String(d.customDomain || ""),
            views: Number(d.views || 0),
            searchable: d.searchable !== false,
            isPublic: d.isPublic !== false,
            seoDescription: String(d.seoDescription || ""),
            updatedAt: common.toIso(d.updatedAt),
          };
        }),
      });
    } catch (err) {
      if (!isFirestoreQuotaError(err)) throw err;
      const sb = getSupabaseAdmin();
      if (!sb) throw err;
      const { data, error } = await sb
        .from("published_apps")
        .select("slug, app_name, owner_handle, github_repo, custom_domain, views, searchable, is_public, seo_description, updated_at")
        .eq("owner_uid", decoded.uid)
        .limit(30);
      if (error) throw err;
      return NextResponse.json({
        apps: (data || []).map((row: any) => mapSupabaseApp(row, false)),
        fallback: "supabase",
      });
    }
  } catch (err) {
    console.error("GET /api/build/publish error:", err);
    return NextResponse.json({ error: "Could not load published app." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = getBearerToken(req);
    if (!token) {
      return NextResponse.json({ error: "Please sign in to publish your app live." }, { status: 401 });
    }
    const decoded = await common.adminSdk().auth().verifyIdToken(token);
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const slug = slugify(String(body.slug || body.appName || ""));
    if (!slug || slug.length < 3) {
      return NextResponse.json(
        { error: "App slug must be at least 3 characters (letters, numbers, hyphens)." },
        { status: 400 }
      );
    }

    const code = typeof body.code === "string" ? body.code : "";
    if (!code.trim() || code.length > 200_000) {
      return NextResponse.json(
        { error: "App HTML code must be non-empty and under 200 KB." },
        { status: 400 }
      );
    }

    const appName = String(body.appName || slug).trim().slice(0, 80);
    const ownerHandle = slugify(String(body.ownerHandle || decoded.name || decoded.email?.split("@")[0] || "builder")) || "builder";
    const githubRepo = typeof body.githubRepo === "string" ? body.githubRepo.trim().slice(0, 200) : "";
    const customDomain = typeof body.customDomain === "string" ? body.customDomain.trim().slice(0, 120) : "";
    const searchable = body.searchable !== false;
    const isPublic = body.isPublic !== false;
    const seoDescription = typeof body.seoDescription === "string" ? body.seoDescription.trim().slice(0, 220) : "";

    let usedFallback = false;
    try {
      const db = common.firestore();
      const ref = db.collection("publishedApps").doc(slug);
      const existing = await ref.get();
      if (existing.exists && existing.data()?.ownerUid !== decoded.uid) {
        return NextResponse.json(
          { error: `The slug "${slug}" is already claimed by another builder. Try a different app name.` },
          { status: 409 }
        );
      }

      await ref.set(
        {
          slug,
          appName,
          ownerUid: decoded.uid,
          ownerHandle,
          code,
          githubRepo,
          customDomain,
          searchable,
          isPublic,
          seoDescription,
          updatedAt: common.serverTs(),
          ...(existing.exists ? {} : { createdAt: common.serverTs(), views: 0 }),
        },
        { merge: true }
      );
    } catch (err) {
      if (!isFirestoreQuotaError(err)) throw err;
      usedFallback = true;
    }

    const sb = getSupabaseAdmin();
    if (sb) {
      if (usedFallback) {
        const { data: existingSb } = await sb
          .from("published_apps")
          .select("owner_uid")
          .eq("slug", slug)
          .maybeSingle();
        if (existingSb && existingSb.owner_uid !== decoded.uid) {
          return NextResponse.json(
            { error: `The slug "${slug}" is already claimed by another builder. Try a different app name.` },
            { status: 409 }
          );
        }
      }

      const { error: sbErr } = await sb.from("published_apps").upsert(
        {
          slug,
          app_name: appName,
          owner_uid: decoded.uid,
          owner_handle: ownerHandle,
          code,
          github_repo: githubRepo,
          custom_domain: customDomain,
          searchable,
          is_public: isPublic,
          seo_description: seoDescription,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "slug" }
      );
      if (sbErr && usedFallback) {
        throw new Error(sbErr.message || "Supabase publish fallback failed");
      }
    } else if (usedFallback) {
      throw new Error("Firestore quota exceeded and Supabase fallback is not configured.");
    }

    return NextResponse.json({
      slug,
      appName,
      url: `/apps/${slug}`,
      ...(usedFallback ? { fallback: "supabase" } : {}),
    });
  } catch (err: any) {
    console.error("POST /api/build/publish error:", err);
    const status = err?.code === "auth/id-token-expired" ? 401 : 500;
    return NextResponse.json({ error: "Could not publish app." }, { status });
  }
}
