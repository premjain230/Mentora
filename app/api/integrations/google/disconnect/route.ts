import { NextRequest, NextResponse } from "next/server";

const { verifyIdToken } = require("../../../../../server/_admin");
const {
  OAUTH_COOKIE_NAME,
  disconnectGoogleIntegration,
} = require("../../../../../server/integrations/google/oauth");

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let decoded: any = null;
  try {
    decoded = await verifyIdToken(token);
  } catch {
    decoded = null;
  }
  if (!decoded?.uid) {
    return NextResponse.json({ error: "Invalid or expired authentication token." }, { status: 401 });
  }

  try {
    const res = await disconnectGoogleIntegration(decoded.uid);
    const response = NextResponse.json(
      { ok: true, ...res },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
    response.cookies.set(OAUTH_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production",
      path: "/api/integrations/google",
      maxAge: 0,
    });
    return response;
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Could not disconnect Google Workspace." },
      { status: err?.statusCode || 500 }
    );
  }
}
