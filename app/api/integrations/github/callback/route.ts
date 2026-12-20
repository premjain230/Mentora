import { NextRequest, NextResponse } from "next/server";

const {
  GITHUB_OAUTH_COOKIE,
  resolveGitHubRedirectUri,
  handleGitHubOAuthCallback,
} = require("../../../../../server/integrations/github/service");

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function buildSafeSettingsRedirectUrl(params: Record<string, string>): string {
  let baseOrigin = "http://localhost:3000";
  try {
    baseOrigin = new URL(resolveGitHubRedirectUri()).origin;
  } catch {
    baseOrigin =
      process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production"
        ? "https://www.learningallied.world"
        : "http://localhost:3000";
  }
  const url = new URL("/settings", baseOrigin);
  url.searchParams.set("integration", "github");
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
  const cookieValue = req.cookies.get(GITHUB_OAUTH_COOKIE)?.value || "";

  let redirectTarget: string;
  try {
    const result = await handleGitHubOAuthCallback({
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
  response.cookies.set(GITHUB_OAUTH_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production",
    path: "/api/integrations/github",
    maxAge: 0,
  });
  return response;
}
