import { NextRequest, NextResponse } from "next/server";

const { verifyIdToken } = require("../../../../../server/_admin");
const {
  GITHUB_OAUTH_COOKIE,
  connectWithToken,
  createGitHubAuthorizationUrl,
} = require("../../../../../server/integrations/github/service");

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || "";
  const authToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!authToken) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let decoded: any = null;
  try {
    decoded = await verifyIdToken(authToken);
  } catch {
    decoded = null;
  }
  if (!decoded?.uid) {
    return NextResponse.json({ error: "Invalid or expired authentication token." }, { status: 401 });
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  try {
    if (typeof body?.token === "string" && body.token.trim()) {
      const status = await connectWithToken(decoded.uid, body.token);
      return NextResponse.json(status, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const result = createGitHubAuthorizationUrl(decoded.uid);
    const isProd =
      process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";

    const response = NextResponse.json(
      { authUrl: result.authUrl },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
    response.cookies.set(GITHUB_OAUTH_COOKIE, result.cookieValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
      path: "/api/integrations/github",
      maxAge: result.expiresInSec,
    });
    return response;
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Could not connect GitHub." },
      { status: err?.statusCode || 500 }
    );
  }
}
