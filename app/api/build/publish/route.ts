import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const common = require("../../../../server/workspace/common");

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
  try {
    const slug = slugify(req.nextUrl.searchParams.get("slug") || "");
    const db = common.firestore();

    if (slug) {
      const snap = await db.collection("publishedApps").doc(slug).get();
      if (!snap.exists) {
        return NextResponse.json({ error: "Published app not found." }, { status: 404 });
      }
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

    const token = getBearerToken(req);
    if (!token) {
      return NextResponse.json({ error: "Provide ?slug= or sign in to list your apps." }, { status: 400 });
    }
    const decoded = await common.adminSdk().auth().verifyIdToken(token);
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

    const db = common.firestore();
    const ref = db.collection("publishedApps").doc(slug);
    const existing = await ref.get();
    if (existing.exists && existing.data()?.ownerUid !== decoded.uid) {
      return NextResponse.json(
        { error: `The slug "${slug}" is already claimed by another builder. Try a different app name.` },
        { status: 409 }
      );
    }

    const appName = String(body.appName || slug).trim().slice(0, 80);
    const ownerHandle = slugify(String(body.ownerHandle || decoded.name || decoded.email?.split("@")[0] || "builder")) || "builder";
    const githubRepo = typeof body.githubRepo === "string" ? body.githubRepo.trim().slice(0, 200) : "";
    const customDomain = typeof body.customDomain === "string" ? body.customDomain.trim().slice(0, 120) : "";
    const searchable = body.searchable !== false;
    const isPublic = body.isPublic !== false;
    const seoDescription = typeof body.seoDescription === "string" ? body.seoDescription.trim().slice(0, 220) : "";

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

    return NextResponse.json({
      slug,
      appName,
      url: `/apps/${slug}`,
    });
  } catch (err: any) {
    console.error("POST /api/build/publish error:", err);
    const status = err?.code === "auth/id-token-expired" ? 401 : 500;
    return NextResponse.json({ error: "Could not publish app." }, { status });
  }
}
