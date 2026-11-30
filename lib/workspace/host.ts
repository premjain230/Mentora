/**
 * Domain & Product Separation Helpers
 *
 * Main universal workspace: https://learningallied.world
 * Dedicated Study platform: https://study.learningallied.world
 *
 * Inside the single Next.js deployment (and during local development), both
 * products share authentication and reusable components while keeping clean
 * navigation and host-aware URLs.
 */

export const MAIN_WORKSPACE_ORIGIN = "https://www.learningallied.world";
export const STUDY_PRODUCT_ORIGIN = "https://study.learningallied.world";

const STUDY_PATH_PREFIXES = [
  "/study",
  "/learning-hub",
  "/arena",
  "/study-session",
  "/planner",
  "/planner-onboarding",
  "/quiz",
  "/review",
  "/onboarding",
];

export function isStudyHost(host?: string | null): boolean {
  const normalized = String(host || "").toLowerCase().split(":")[0];
  return normalized === "study.learningallied.world" || normalized.startsWith("study.");
}

export function isStudyRoute(pathname?: string | null): boolean {
  const path = String(pathname || "");
  if (path === "/study-overview") return true;
  return STUDY_PATH_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
}

export function isStudyContext(pathname?: string | null, host?: string | null): boolean {
  if (isStudyHost(host)) return true;
  return isStudyRoute(pathname);
}

/**
 * Resolves a Study product path appropriately whether running on the
 * study.learningallied.world subdomain or within the unified Next.js app.
 */
export function getStudyPath(path: string, host?: string | null): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (isStudyHost(host)) {
    if (normalized === "/study") return "/home";
    if (normalized === "/study/tutor") return "/chat";
  }
  return normalized;
}

/**
 * Resolves a Main Workspace path when navigating from Study.
 * If currently hosted on study.learningallied.world, returns an absolute link
 * to learningallied.world; otherwise stays relative for seamless SPA navigation.
 */
export function getWorkspacePath(path: string, host?: string | null): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (isStudyHost(host)) {
    return `${MAIN_WORKSPACE_ORIGIN}${normalized}`;
  }
  return normalized;
}
