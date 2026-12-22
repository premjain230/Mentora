import { isStudyHost } from "./workspace/host";
import { initFirebase } from "./firebase";

const WELCOME_DONE_KEY_PREFIX = "la_welcome_done_";
const ONBOARDING_DONE_KEY_PREFIX = "la_onboarding_done_";
const HOME_DONE_KEY_PREFIX = "la_home_completed_";

function readFlag(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    /* localStorage may be unavailable in restricted contexts */
  }
}

export function getOnboardingRoute(host?: string | null): "/onboarding" | "/welcome" {
  const effectiveHost =
    host !== undefined
      ? host
      : typeof window !== "undefined"
        ? window.location.host
        : "";
  return isStudyHost(effectiveHost) ? "/onboarding" : "/welcome";
}

export function isOnboardingCompleted(
  uid: string | null | undefined,
  userData: Record<string, any> | null | undefined,
  host?: string | null
): boolean {
  const effectiveHost =
    host !== undefined
      ? host
      : typeof window !== "undefined"
        ? window.location.host
        : "";
  const studyHost = isStudyHost(effectiveHost);
  if (studyHost) {
    if (userData?.onboardingComplete === true) return true;
    return Boolean(uid && readFlag(`${ONBOARDING_DONE_KEY_PREFIX}${uid}`));
  }
  if (userData?.personalizationCompleted === true) return true;
  return Boolean(uid && readFlag(`${WELCOME_DONE_KEY_PREFIX}${uid}`));
}

export function hasCompletedHomeVisit(
  uid: string | null | undefined,
  userData: Record<string, any> | null | undefined
): boolean {
  if (userData?.homeCompleted === true || userData?.homeVisited === true) {
    return true;
  }
  return Boolean(uid && readFlag(`${HOME_DONE_KEY_PREFIX}${uid}`));
}

export function setLocalOnboardingCompleted(
  uid: string | null | undefined,
  host?: string | null
): void {
  if (!uid) return;
  const effectiveHost =
    host !== undefined
      ? host
      : typeof window !== "undefined"
        ? window.location.host
        : "";
  const studyHost = isStudyHost(effectiveHost);
  writeFlag(`${studyHost ? ONBOARDING_DONE_KEY_PREFIX : WELCOME_DONE_KEY_PREFIX}${uid}`);
}

export function setLocalHomeCompleted(uid: string | null | undefined): void {
  if (!uid) return;
  writeFlag(`${HOME_DONE_KEY_PREFIX}${uid}`);
}

export async function persistWelcomeCompleted(
  user: { uid: string; displayName?: string | null; email?: string | null },
  extraFields?: Record<string, any>
): Promise<void> {
  setLocalOnboardingCompleted(user.uid, typeof window !== "undefined" ? window.location.host : "");
  const { db } = await initFirebase();
  if (!db) return;
  const { doc, setDoc, serverTimestamp } = await import("firebase/firestore");
  const payload: Record<string, any> = {
    uid: user.uid,
    displayName: extraFields?.displayName || user.displayName || "Member",
    ...(user.email ? { email: user.email } : {}),
    ...extraFields,
    personalizationCompleted: true,
    updatedAt: serverTimestamp(),
  };
  // `username` is protected in firestore.rules and reserved only via backend API.
  delete payload.username;
  await setDoc(doc(db, "users", user.uid), payload, { merge: true });
}

export async function markHomeCompleted(
  uid: string | null | undefined
): Promise<void> {
  if (!uid) return;
  const alreadySaved = readFlag(`${HOME_DONE_KEY_PREFIX}${uid}`);
  setLocalHomeCompleted(uid);
  if (alreadySaved) return;
  try {
    const { db } = await initFirebase();
    if (!db) return;
    const { doc, setDoc, serverTimestamp } = await import("firebase/firestore");
    await setDoc(
      doc(db, "users", uid),
      {
        homeCompleted: true,
        homeVisitedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    /* Non-blocking: localStorage flag already prevents loops */
  }
}

export async function resolvePostAuthRoute(
  user: { uid: string; emailVerified?: boolean } | null | undefined,
  userDataOverride?: Record<string, any> | null,
  host?: string | null
): Promise<string> {
  if (!user) return "/login";
  if (!user.emailVerified) return "/verify-email";

  const effectiveHost =
    host !== undefined
      ? host
      : typeof window !== "undefined"
        ? window.location.host
        : "";
  const onboardingRoute = getOnboardingRoute(effectiveHost);

  if (userDataOverride !== undefined) {
    return isOnboardingCompleted(user.uid, userDataOverride, effectiveHost)
      ? "/home"
      : onboardingRoute;
  }

  try {
    const { db } = await initFirebase();
    if (!db || !user.uid) {
      return isOnboardingCompleted(user.uid, null, effectiveHost)
        ? "/home"
        : onboardingRoute;
    }
    const { doc, getDoc } = await import("firebase/firestore");
    const snap = await getDoc(doc(db, "users", user.uid));
    const data = snap.exists() ? (snap.data() || {}) : null;
    if (isOnboardingCompleted(user.uid, data, effectiveHost)) {
      return "/home";
    }
    return onboardingRoute;
  } catch {
    return "/home";
  }
}
