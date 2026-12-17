import { NextRequest, NextResponse } from "next/server";

const {
  OAUTH_COOKIE_NAME,
  resolveAllowedRedirectUri,
  handleGoogleOAuthCallback,
} = require("../../../../../server/integrations/google/oauth");

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function buildSafeSettingsRedirectUrl(params: Record<string, string>): string {
  let baseOrigin = "http://localhost:3000";
  try {
    const callbackUrl = resolveAllowedRedirectUri();
    baseOrigin = new URL(callbackUrl).origin;
  } catch {
    baseOrigin =
      process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production"
        ? "https://www.learningallied.world"
        : "http://localhost:3000";
  }
  const url = new URL("/settings", baseOrigin);
  url.searchParams.set("integration", "google");
  for (const [k, v] of Object.entries(params)) {
    if (v) url.searchParams.set(k, v);
  }
  return url.toString();
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code") || "";
  const state = searchParams.get("state") || "";
  const oauthError = searchParams.get("error") || "";
  const cookieValue = req.cookies.get(OAUTH_COOKIE_NAME)?.value || "";

  let redirectTarget: string;
  try {
    const result = await handleGoogleOAuthCallback({
      code,
      state,
      oauthError,
      cookieValue,
    });
    if (result.ok) {
      redirectTarget = buildSafeSettingsRedirectUrl({ status: "connected" });
    } else {
      redirectTarget = buildSafeSettingsRedirectUrl({
        status: result.status || "cancelled",
        reason: result.errorCode || "access_denied",
      });
    }
  } catch (err: any) {
    redirectTarget = buildSafeSettingsRedirectUrl({
      status: "error",
      reason: err?.code || "callback_failed",
    });
  }

  const response = NextResponse.redirect(redirectTarget, { status: 302 });
  response.cookies.set(OAUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production",
    path: "/api/integrations/google",
    maxAge: 0,
  });
  return response;
}
