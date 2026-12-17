/**
 * Domain & Product Separation Helpers
 *
 * Main universal workspace: https://learningallied.world (canonical: https://www.learningallied.world)
 * Dedicated Study platform: https://study.learningallied.world
 *
 * Hostname-based routing ensures Learning Allied (Universal Workspace) and
 * Learning Allied Study remain separate products on distinct origins, both in
 * production and during local development (localhost vs study.localhost).
 */

export const MAIN_WORKSPACE_ORIGIN = "https://www.learningallied.world";
export const STUDY_PRODUCT_ORIGIN = "https://study.learningallied.world";

const STUDY_ONLY_PATHS = [
  "/learning-hub",
  "/arena",
  "/study-session",
  "/planner",
  "/planner-onboarding",
  "/quiz",
  "/review",
  "/chat-history",
  "/onboarding",
  "/tutor",
  "/curriculum",
  "/jee-preparation",
  "/neet-preparation",
  "/cbse-board",
  "/maharashtra-board",
  "/best-jee-preparation-tools",
  "/best-neet-preparation-tools",
  "/study-tools-cbse",
  "/study-tools-maharashtra-board",
  "/best-ai-study-tools",
  "/best-study-tools",
  "/best-ai-learning-platforms",
  "/ai-study-tools-india",
  "/ai-study-assistant",
  "/learn-smarter-with-ai",
  "/learning-allied-vs-chatgpt",
  "/for-parents",
  "/child-privacy",
];

const MAIN_ONLY_PATHS = [
  "/plan",
  "/research",
  "/planning",
  "/library",
  "/skills",
];

export function isStudyHost(host?: string | null): boolean {
  const normalized = String(host || "").toLowerCase().split(",")[0].trim().split(":")[0];
  return normalized === "study.learningallied.world" || normalized.startsWith("study.");
}

/**
 * Resolves the active request hostname from Incoming Headers (Next.js App Router / Edge).
 * Prefers `x-forwarded-host` (set cleanly per-domain behind Vercel/Cloudflare) over `host`.
 */
export function getRequestHostFromHeaders(hdrs: {
  get(name: string): string | null;
}): string {
  const forwarded = hdrs.get("x-forwarded-host");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return (hdrs.get("host") || "").split(",")[0]?.trim() || "";
}

export function isLocalHost(host?: string | null): boolean {
  const hostname = String(host || "").toLowerCase().split(":")[0];
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".lvh.me")
  );
}

/**
 * Resolves the Study product base origin for links/redirects given the active host.
 * Preserves local port (e.g. localhost:3000 -> http://study.localhost:3000) in local dev,
 * and always returns https://study.learningallied.world in non-local environments.
 */
export function getStudyOrigin(currentHost?: string | null): string {
  const raw = String(currentHost || "").trim();
  if (raw && isLocalHost(raw)) {
    const [, port] = raw.split(":");
    const portSuffix = port ? `:${port}` : "";
    const hostname = raw.toLowerCase().split(":")[0];
    if (hostname.startsWith("study.")) {
      return `http://${hostname}${portSuffix}`;
    }
    if (hostname.endsWith(".lvh.me")) {
      return `http://study.lvh.me${portSuffix}`;
    }
    return `http://study.localhost${portSuffix}`;
  }
  return STUDY_PRODUCT_ORIGIN;
}

/**
 * Resolves the Main Learning Allied base origin for cross-product links/redirects.
 */
export function getMainOrigin(currentHost?: string | null): string {
  const raw = String(currentHost || "").trim();
  if (raw && isLocalHost(raw)) {
    const [, port] = raw.split(":");
    const portSuffix = port ? `:${port}` : "";
    const hostname = raw.toLowerCase().split(":")[0];
    if (hostname.endsWith(".lvh.me")) {
      return `http://lvh.me${portSuffix}`;
    }
    return `http://localhost${portSuffix}`;
  }
  return MAIN_WORKSPACE_ORIGIN;
}

export function isStudyOnlyPath(pathname?: string | null): boolean {
  const path = String(pathname || "");
  return STUDY_ONLY_PATHS.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
}

export function isLegacyMainStudyAlias(pathname?: string | null): boolean {
  const path = String(pathname || "");
  return (
    path === "/study" ||
    path.startsWith("/study/") ||
    path === "/study-overview" ||
    path === "/study-host" ||
    path.startsWith("/study-host/")
  );
}

export function isMainOnlyPath(pathname?: string | null): boolean {
  const path = String(pathname || "");
  return MAIN_ONLY_PATHS.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
}

export function isStudyRoute(pathname?: string | null): boolean {
  return isStudyOnlyPath(pathname) || isLegacyMainStudyAlias(pathname);
}

export function isStudyContext(pathname?: string | null, host?: string | null): boolean {
  if (isStudyHost(host)) return true;
  return isStudyRoute(pathname);
}

/**
 * Resolves a Study product URL:
 * - On study.learningallied.world (or study.localhost), returns a relative Study path
 *   (translating legacy /study -> /home and /study/tutor -> /tutor).
 * - On any other host, returns the full Study subdomain URL so users never land on
 *   learningallied.world/study.
 */
export function getStudyUrl(path: string = "/", host?: string | null): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  let target = normalized;
  if (target === "/study") target = "/home";
  else if (target === "/study-overview") target = "/";
  else if (target === "/study/tutor") target = "/tutor";
  else if (target === "/study/profile") target = "/profile";

  if (isStudyHost(host)) {
    return target;
  }
  return `${getStudyOrigin(host)}${target}`;
}

/**
 * Resolves a Main Workspace URL from anywhere:
 * - On learningallied.world / localhost, returns relative path.
 * - On study.learningallied.world / study.localhost, returns full Main Workspace origin URL.
 */
export function getWorkspaceUrl(path: string = "/home", host?: string | null): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (isStudyHost(host)) {
    return `${getMainOrigin(host)}${normalized}`;
  }
  return normalized;
}

export const getStudyPath = getStudyUrl;
export const getWorkspacePath = getWorkspaceUrl;
