import { NextRequest, NextResponse } from "next/server";

/**
 * Host-based product routing between:
 *   - learningallied.world (Universal AI Workspace)
 *   - study.learningallied.world (Dedicated Study Platform)
 *
 * Note: This middleware runs without modifying Vercel domains or DNS records.
 * On study.learningallied.world, `/` serves the dedicated Study entry page,
 * `/home` resolves to `/study`, and `/chat` resolves to `/study/tutor`.
 */
export function middleware(req: NextRequest) {
  const host = (req.headers.get("host") || "").toLowerCase().split(":")[0];
  const isStudySubdomain =
    host === "study.learningallied.world" || host.startsWith("study.");

  if (!isStudySubdomain) {
    return NextResponse.next();
  }

  const { pathname } = req.nextUrl;

  if (pathname === "/") {
    const url = req.nextUrl.clone();
    url.pathname = "/study-overview";
    return NextResponse.rewrite(url);
  }

  if (pathname === "/home" || pathname === "/dashboard") {
    const url = req.nextUrl.clone();
    url.pathname = "/study";
    return NextResponse.rewrite(url);
  }

  if (pathname === "/chat") {
    const url = req.nextUrl.clone();
    url.pathname = "/study/tutor";
    return NextResponse.rewrite(url);
  }

  if (pathname === "/profile") {
    const url = req.nextUrl.clone();
    url.pathname = "/study/profile";
    return NextResponse.rewrite(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|txt|xml)$).*)",
  ],
};
