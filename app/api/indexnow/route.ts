import { NextRequest, NextResponse } from "next/server";
import { getAllCategories, SKILL_PATHS, isSkillPathIndexable } from "@/lib/skills/catalog";

const { verifyIdToken, isAdminEmail } = require("../../../server/_admin");

const INDEXNOW_KEY = "d7e891c94b7e4f169cb4812f8649ab01";
const HOST = "www.learningallied.world";
const KEY_LOCATION = `https://${HOST}/${INDEXNOW_KEY}.txt`;

const ALL_PUBLIC_URLS = [
  `https://${HOST}/`,
  `https://${HOST}/skills`,
  ...getAllCategories().map((cat) => `https://${HOST}/skills/${cat.slug}`),
  ...SKILL_PATHS.filter(isSkillPathIndexable).flatMap((p) => [
    `https://${HOST}/skills/${p.categoryId}/${p.slug}`,
    ...p.lessons.map((l) => `https://${HOST}/skills/${p.categoryId}/${p.slug}/${l.slug}`),
  ]),
  `https://${HOST}/how-it-works`,
  `https://${HOST}/how-our-ai-works`,
  `https://${HOST}/blog`,
  `https://${HOST}/blog/how-to-make-a-jee-study-plan`,
  `https://${HOST}/blog/how-to-study-smarter-using-ai`,
  `https://${HOST}/blog/active-recall-spaced-repetition-guide`,
  `https://${HOST}/blog/cbse-class-12-board-study-strategy`,
  `https://${HOST}/about`,
  `https://${HOST}/founder`,
  `https://${HOST}/changelog`,
  `https://${HOST}/press`,
  `https://${HOST}/privacy-policy`,
  `https://${HOST}/terms-of-use`,
];

const RATE_WINDOW_MS = 60_000;
const indexNowHits = new Map<string, { start: number; count: number }>();

function checkAdminRate(key: string): boolean {
  const now = Date.now();
  const entry = indexNowHits.get(key);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    indexNowHits.set(key, { start: now, count: 1 });
    return true;
  }
  if (entry.count >= 5) return false;
  entry.count += 1;
  return true;
}

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const decoded = await verifyIdToken(token);
    if (!decoded || !decoded.uid) {
      return NextResponse.json({ success: false, error: "Not authenticated." }, { status: 401 });
    }
    const email = decoded.email ? String(decoded.email).toLowerCase() : "";
    const isAdmin =
      decoded.admin === true ||
      decoded.role === "admin" ||
      (decoded.email_verified === true && isAdminEmail(email));
    if (!isAdmin) {
      return NextResponse.json({ success: false, error: "Forbidden. Admin access required." }, { status: 403 });
    }
    if (!checkAdminRate(decoded.uid)) {
      return NextResponse.json({ success: false, error: "Too many IndexNow requests. Please wait a minute." }, { status: 429 });
    }

    let urlList = ALL_PUBLIC_URLS;
    try {
      const body = await request.json();
      if (Array.isArray(body?.urls) && body.urls.length > 0) {
        const filtered = body.urls
          .filter((u: unknown): u is string => typeof u === "string")
          .map((u: string) => u.trim())
          .filter((u: string) => {
            try {
              const parsed = new URL(u);
              return parsed.protocol === "https:" && parsed.hostname === HOST;
            } catch {
              return false;
            }
          })
          .slice(0, 500);
        if (filtered.length === 0) {
          return NextResponse.json(
            { success: false, error: `All submitted URLs must belong to https://${HOST}.` },
            { status: 400 }
          );
        }
        urlList = filtered;
      }
    } catch {
      // Use default full public URL list
    }

    const payload = {
      host: HOST,
      key: INDEXNOW_KEY,
      keyLocation: KEY_LOCATION,
      urlList,
    };

    // IndexNow API endpoints (Bing & IndexNow central)
    const endpoints = [
      "https://api.indexnow.org/indexnow",
      "https://www.bing.com/indexnow",
    ];

    const results = await Promise.all(
      endpoints.map(async (endpoint) => {
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json; charset=utf-8",
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(10_000),
          });
          return { endpoint, status: res.status, ok: res.ok };
        } catch {
          return { endpoint, status: 0, ok: false, error: "Submission request failed" };
        }
      })
    );

    return NextResponse.json({
      success: true,
      message: `Submitted ${urlList.length} URLs to IndexNow protocol.`,
      keyLocation: KEY_LOCATION,
      submittedUrlsCount: urlList.length,
      endpoints: results,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("[indexnow] Error:", error);
    return NextResponse.json(
      { success: false, error: "Could not complete IndexNow submission." },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    protocol: "IndexNow",
    host: HOST,
    keyLocation: KEY_LOCATION,
    totalIndexedUrlsAvailable: ALL_PUBLIC_URLS.length,
    instructions: "Authenticated administrators can send a POST request to submit canonical URLs to Bing and IndexNow.",
  });
}
