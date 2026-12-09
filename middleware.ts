import { NextRequest, NextResponse } from "next/server";
import {
  getMainOrigin,
  getRequestHostFromHeaders,
  getStudyOrigin,
  isMainOnlyPath,
  isStudyHost,
  isStudyOnlyPath,
} from "./lib/workspace/host";

/**
 * Host-based product separation between:
 *   - learningallied.world (Universal AI Workspace)
 *   - study.learningallied.world (Dedicated Learning Allied Study Platform)
 *
 * Enforces strict origin boundaries:
 *   1. On main host (learningallied.world / localhost), `/study`, `/study-overview`,
 *      `/study-host`, and dedicated Study product routes permanently redirect (308)
 *      to study.learningallied.world (or study.localhost in local development).
 *   2. On study.learningallied.world (or study.localhost), `/` renders the dedicated
 *      Study landing page, `/home` & `/dashboard` render the Study dashboard,
 *      `/tutor` & `/chat` render the AI Socratic Tutor, and `/profile` renders the
 *      Academic Study Profile — while main-only workspace paths redirect back to
 *      learningallied.world.
 */
export function middleware(req: NextRequest) {
  // Defense-in-depth against CVE-2025-29927 (GHSA-f82v-jwr5-mffw):
  // reject any external request attempting to spoof Next.js internal subrequest header.
  if (req.headers.has("x-middleware-subrequest")) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const host = getRequestHostFromHeaders(req.headers);
  const studyHost = isStudyHost(host);
  const { pathname, search } = req.nextUrl;

  if (!studyHost) {
    const studyOrigin = getStudyOrigin(host);

    if (pathname === "/study" || pathname === "/study-overview" || pathname === "/study-host") {
      return NextResponse.redirect(`${studyOrigin}/${search}`, 308);
    }

    if (pathname === "/study/tutor" || pathname === "/study-host/tutor") {
      return NextResponse.redirect(`${studyOrigin}/tutor${search}`, 308);
    }

    if (pathname === "/study/profile" || pathname === "/study-host/profile") {
      return NextResponse.redirect(`${studyOrigin}/profile${search}`, 308);
    }

    if (pathname === "/study-host/dashboard") {
      return NextResponse.redirect(`${studyOrigin}/home${search}`, 308);
    }

    if (pathname.startsWith("/study/") || pathname.startsWith("/study-host/")) {
      return NextResponse.redirect(`${studyOrigin}/${search}`, 308);
    }

    if (isStudyOnlyPath(pathname)) {
      return NextResponse.redirect(`${studyOrigin}${pathname}${search}`, 308);
    }

    return NextResponse.next();
  }

  // Host is study.learningallied.world (or study.localhost in dev)
  if (pathname === "/study-host" || pathname.startsWith("/study-host/")) {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url, 308);
  }

  if (pathname === "/study" || pathname === "/study-overview") {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url, 308);
  }

  if (pathname === "/study/tutor") {
    const url = req.nextUrl.clone();
    url.pathname = "/tutor";
    return NextResponse.redirect(url, 308);
  }

  if (pathname === "/study/profile") {
    const url = req.nextUrl.clone();
    url.pathname = "/profile";
    return NextResponse.redirect(url, 308);
  }

  if (pathname.startsWith("/study/")) {
    const url = req.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url, 308);
  }

  if (isMainOnlyPath(pathname)) {
    const mainOrigin = getMainOrigin(host);
    return NextResponse.redirect(`${mainOrigin}${pathname}${search}`, 308);
  }

  // Rewrite Study host root & core product paths to internal Study App Router pages
  if (pathname === "/") {
    const url = req.nextUrl.clone();
    url.pathname = "/study-host";
    return NextResponse.rewrite(url);
  }

  if (pathname === "/home" || pathname === "/dashboard") {
    const url = req.nextUrl.clone();
    url.pathname = "/study-host/dashboard";
    return NextResponse.rewrite(url);
  }

  if (pathname === "/tutor" || pathname === "/chat") {
    const url = req.nextUrl.clone();
    url.pathname = "/study-host/tutor";
    return NextResponse.rewrite(url);
  }

  if (pathname === "/profile") {
    const url = req.nextUrl.clone();
    url.pathname = "/study-host/profile";
    return NextResponse.rewrite(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|txt|xml|json)$).*)",
  ],
};
