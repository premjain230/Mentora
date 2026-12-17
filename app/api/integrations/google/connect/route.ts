import { NextRequest, NextResponse } from "next/server";

const { verifyIdToken } = require("../../../../../server/_admin");
const { rateLimit } = require("../../../../../server/_shared");
const {
  OAUTH_COOKIE_NAME,
  createGoogleAuthorizationUrl,
  getGoogleIntegrationStatus,
} = require("../../../../../server/integrations/google/oauth");

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function authenticateBearer(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return null;
  try {
    const decoded = await verifyIdToken(token);
    return decoded?.uid ? decoded : null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const decoded = await authenticateBearer(req);
  if (!decoded) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  try {
    const status = await getGoogleIntegrationStatus(decoded.uid);
    return NextResponse.json(status, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Could not load Google integration status." },
      { status: err?.statusCode || 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const decoded = await authenticateBearer(req);
  if (!decoded) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  // Lightweight rate limit shim compatible with server/_shared.js
  let rateLimited = false;
  const mockRes = {
    status: () => ({ json: () => { rateLimited = true; } }),
    setHeader: () => {},
  };
  const mockReq = {
    headers: { "x-forwarded-for": req.headers.get("x-forwarded-for") || "127.0.0.1" },
    socket: {},
  };
  if (!rateLimit(mockReq, mockRes, { name: "google-oauth-connect", limit: 15 }) || rateLimited) {
    return NextResponse.json({ error: "Too many connection attempts. Please wait a minute." }, { status: 429 });
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  try {
    const services = Array.isArray(body?.services) ? body.services : ["profile"];
    const result = await createGoogleAuthorizationUrl(decoded.uid, { services });

    const isProd =
      process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";

    const response = NextResponse.json(
      {
        authUrl: result.authUrl,
        services: result.services,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );

    response.cookies.set(OAUTH_COOKIE_NAME, result.cookieValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
      path: "/api/integrations/google",
      maxAge: result.expiresInSec,
    });

    return response;
  } catch (err: any) {
    return NextResponse.json(
      {
        error: err?.message || "Failed to initialize Google authorization.",
        code: err?.code || "OAUTH_CONNECT_FAILED",
      },
      { status: err?.statusCode || 500 }
    );
  }
}
