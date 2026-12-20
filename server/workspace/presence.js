/**
 * Learning Allied — Real-Time User Presence Service
 *
 * Truthful presence rules:
 *   - "Online" strictly requires an active session with a valid heartbeat
 *     within PRESENCE_TTL_MS (2 minutes). Logged-in alone does NOT mean online.
 *   - Supports multiple open tabs/devices via per-tab session IDs.
 *   - Stale sessions automatically expire (handles crashes / lost connections).
 *   - Respects each user's privacy settings (`showOnlineStatus`, `showLastActive`).
 *   - Never fabricates online users or activity.
 */

const { firestore, clipInline } = require("./common");

const PRESENCE_TTL_MS = 2 * 60 * 1000; // 2 minutes
const MAX_TRACKED_SESSIONS = 8;

function sanitizeSessionId(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s || s.length < 6 || s.length > 64) return null;
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(s)) return null;
  return s;
}

function presenceDocRef(uid) {
  return firestore().collection("userPresence").doc(uid);
}

/**
 * Records an active session heartbeat for the authenticated user.
 * Prunes stale sessions so multiple tabs/devices stay accurate.
 */
async function recordPresenceHeartbeat(uid, sessionIdRaw) {
  const sessionId = sanitizeSessionId(sessionIdRaw);
  if (!uid || !sessionId) {
    return { ok: false, error: "Valid sessionId is required." };
  }

  const now = Date.now();
  const ref = presenceDocRef(uid);
  const db = firestore();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() || {} : {};
    const existing = data.sessions && typeof data.sessions === "object" ? { ...data.sessions } : {};

    // Prune expired sessions
    const freshEntries = Object.entries(existing).filter(
      ([, ts]) => typeof ts === "number" && now - ts <= PRESENCE_TTL_MS
    );

    // Keep most recent sessions capped to MAX_TRACKED_SESSIONS
    const nextSessions = {};
    freshEntries
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, MAX_TRACKED_SESSIONS - 1)
      .forEach(([k, v]) => {
        nextSessions[k] = v;
      });
    nextSessions[sessionId] = now;

    tx.set(
      ref,
      {
        uid,
        sessions: nextSessions,
        lastActiveMs: now,
        lastActiveAt: new Date(now).toISOString(),
        updatedAtMs: now,
      },
      { merge: true }
    );
  });

  return { ok: true, status: "online", lastActiveAt: new Date(now).toISOString() };
}

/**
 * Removes a specific tab/device session on pagehide, logout, or close.
 * The user remains online only if another active tab/device still has a fresh heartbeat.
 */
async function clearPresenceSession(uid, sessionIdRaw) {
  const sessionId = sanitizeSessionId(sessionIdRaw);
  if (!uid || !sessionId) {
    return { ok: false };
  }

  const now = Date.now();
  const ref = presenceDocRef(uid);
  const db = firestore();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const data = snap.data() || {};
    const existing = data.sessions && typeof data.sessions === "object" ? { ...data.sessions } : {};
    delete existing[sessionId];

    // Prune expired sessions too
    const nextSessions = {};
    Object.entries(existing).forEach(([k, ts]) => {
      if (typeof ts === "number" && now - ts <= PRESENCE_TTL_MS) {
        nextSessions[k] = ts;
      }
    });

    tx.set(
      ref,
      {
        uid,
        sessions: nextSessions,
        updatedAtMs: now,
      },
      { merge: true }
    );
  });

  return { ok: true };
}

/**
 * Computes truthful presence state for a single user, respecting privacy settings.
 */
function resolvePresenceFromDoc(presenceData, privacyPrefs = {}, now = Date.now()) {
  if (privacyPrefs?.showOnlineStatus === false) {
    return {
      isOnline: false,
      presenceStatus: "hidden",
      lastActiveAt: null,
    };
  }

  if (!presenceData || typeof presenceData !== "object") {
    return {
      isOnline: false,
      presenceStatus: "offline",
      lastActiveAt: null,
    };
  }

  const sessions =
    presenceData.sessions && typeof presenceData.sessions === "object"
      ? presenceData.sessions
      : {};
  const hasActiveSession = Object.values(sessions).some(
    (ts) => typeof ts === "number" && now - ts <= PRESENCE_TTL_MS
  );

  const allowLastActive = privacyPrefs?.showLastActive !== false;
  const lastActiveMs = typeof presenceData.lastActiveMs === "number" ? presenceData.lastActiveMs : null;

  return {
    isOnline: hasActiveSession,
    presenceStatus: hasActiveSession ? "online" : "offline",
    lastActiveAt: allowLastActive && lastActiveMs ? new Date(lastActiveMs).toISOString() : null,
  };
}

/**
 * Batch-resolves presence for a list of user IDs.
 * Fails honestly to "unavailable" if Firestore lookup fails.
 */
async function getPresenceMap(uids = [], privacyByUid = {}) {
  const unique = Array.from(new Set(uids.filter((u) => typeof u === "string" && u.length > 0)));
  const out = {};
  if (!unique.length) return out;

  try {
    const db = firestore();
    const refs = unique.map((id) => db.collection("userPresence").doc(id));
    const snaps = await db.getAll(...refs);
    const now = Date.now();
    snaps.forEach((snap, idx) => {
      const uid = unique[idx];
      const privacy = privacyByUid[uid] || {};
      out[uid] = resolvePresenceFromDoc(snap.exists ? snap.data() : null, privacy, now);
    });
  } catch {
    unique.forEach((uid) => {
      out[uid] = {
        isOnline: false,
        presenceStatus: "unavailable",
        lastActiveAt: null,
      };
    });
  }

  return out;
}

module.exports = {
  PRESENCE_TTL_MS,
  sanitizeSessionId,
  recordPresenceHeartbeat,
  clearPresenceSession,
  resolvePresenceFromDoc,
  getPresenceMap,
};
