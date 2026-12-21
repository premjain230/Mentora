/**
 * Learning Allied — Real Timezone-Aware Streak Engine
 *
 * Tracks genuine qualifying learning activities per user local calendar day
 * (YYYY-MM-DD in their IANA timezone), prevents duplicate daily counting,
 * recalculates current & longest streaks from persisted history, and triggers
 * idempotent streak-lost notifications when a streak genuinely ends.
 */

const { userRoot, firestore, serverTs, clipInline, toIso } = require("./common");
const { sendStreakLostEmail } = require("./email");

const QUALIFYING_TYPES = new Set([
  "crucible_complete",
  "skill_lesson",
  "quiz_complete",
  "arena_complete",
  "study_session",
  "mental_model",
  "action_digest",
  "plan_milestone",
  "ai_chat",
  "jarvis_session",
]);

const STREAK_BACKFILL_VERSION = 2;

function sanitizeTimeZone(tz) {
  const raw = typeof tz === "string" ? tz.trim() : "";
  if (!raw || raw.length > 80) return "UTC";
  try {
    Intl.DateTimeFormat("en-CA", { timeZone: raw }).format(new Date());
    return raw;
  } catch {
    return "UTC";
  }
}

function getLocalDateKey(dateInput = new Date(), timeZone = "UTC") {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  const tz = sanitizeTimeZone(timeZone);
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function addDaysToKey(dateKey, deltaDays) {
  const [y, m, d] = String(dateKey || "").split("-").map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function computeStreaksFromDayKeys(dayKeysInput, todayKey) {
  const uniqueSorted = Array.from(
    new Set((dayKeysInput || []).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(String(k))))
  ).sort();

  if (!uniqueSorted.length) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      lastQualifyingDate: null,
      todayCompleted: false,
      previousBrokenStreak: 0,
    };
  }

  const daySet = new Set(uniqueSorted);
  const todayCompleted = daySet.has(todayKey);
  const yesterdayKey = addDaysToKey(todayKey, -1);
  const lastQualifyingDate = uniqueSorted[uniqueSorted.length - 1];

  // Longest streak across all sorted dates
  let longestStreak = 1;
  let run = 1;
  for (let i = 1; i < uniqueSorted.length; i++) {
    const prevNext = addDaysToKey(uniqueSorted[i - 1], 1);
    if (prevNext === uniqueSorted[i]) {
      run += 1;
      if (run > longestStreak) longestStreak = run;
    } else {
      run = 1;
    }
  }

  // Current streak: active if today or yesterday has qualifying activity
  let currentStreak = 0;
  let cursor = todayCompleted ? todayKey : daySet.has(yesterdayKey) ? yesterdayKey : null;
  while (cursor && daySet.has(cursor)) {
    currentStreak += 1;
    cursor = addDaysToKey(cursor, -1);
  }

  // If currentStreak is 0, compute how long the most recently ended run was
  let previousBrokenStreak = 0;
  if (currentStreak === 0 && lastQualifyingDate) {
    let backCursor = lastQualifyingDate;
    while (backCursor && daySet.has(backCursor)) {
      previousBrokenStreak += 1;
      backCursor = addDaysToKey(backCursor, -1);
    }
  }

  return {
    currentStreak,
    longestStreak,
    lastQualifyingDate,
    todayCompleted,
    previousBrokenStreak,
  };
}

/**
 * One-time backfill from genuine historical completed activities (never page views).
 */
async function backfillHistoricalDays(uid, timeZone) {
  const root = userRoot(uid);
  const tz = sanitizeTimeZone(timeZone);
  const dayActivities = new Map(); // dateKey -> Set<label>

  const addDay = (isoOrDate, label) => {
    const key = getLocalDateKey(isoOrDate, tz);
    if (!key) return;
    if (!dayActivities.has(key)) dayActivities.set(key, new Set());
    dayActivities.get(key).add(label);
  };

  const [crucibleSnap, activitySnap, skillSnap, chatSnap] = await Promise.all([
    root.collection("crucibleSessions").where("status", "==", "completed").limit(100).get().catch(() => ({ docs: [] })),
    root.collection("workspaceActivity").orderBy("createdAt", "desc").limit(120).get().catch(() => ({ docs: [] })),
    root.collection("skillProgress").get().catch(() => ({ docs: [] })),
    root.collection("workspaceChats").orderBy("updatedAt", "desc").limit(120).get().catch(() => ({ docs: [] })),
  ]);

  for (const doc of crucibleSnap.docs) {
    const d = doc.data();
    const iso = toIso(d.updatedAt || d.createdAt);
    if (iso) addDay(iso, "crucible_complete");
  }

  for (const doc of activitySnap.docs) {
    const d = doc.data();
    const ws = String(d.workspace || "");
    const act = String(d.action || "");
    const iso = toIso(d.createdAt);
    if (!iso) continue;
    if (
      (ws === "crucible" && act === "completed") ||
      (ws === "skills" && act === "completed_lesson") ||
      (ws === "mental_model" && act === "created") ||
      (ws === "action_digest" && act === "created") ||
      (ws === "planning" && (act === "milestone_completed" || act === "completed"))
    ) {
      addDay(iso, `${ws}_${act}`);
    }
  }

  for (const doc of skillSnap.docs) {
    const d = doc.data();
    if (d.lastPracticedDate && /^\d{4}-\d{2}-\d{2}$/.test(d.lastPracticedDate)) {
      if (!dayActivities.has(d.lastPracticedDate)) {
        dayActivities.set(d.lastPracticedDate, new Set());
      }
      dayActivities.get(d.lastPracticedDate).add("skill_lesson");
    }
  }

  for (const doc of chatSnap.docs) {
    const d = doc.data();
    if (Number(d.messageCount || 0) <= 0) continue;
    const iso = toIso(d.updatedAt || d.createdAt);
    if (iso) addDay(iso, "ai_chat");
  }

  if (dayActivities.size > 0) {
    const batch = firestore().batch();
    let count = 0;
    for (const [dateKey, labels] of dayActivities.entries()) {
      if (count >= 400) break;
      const ref = root.collection("qualifyingDays").doc(dateKey);
      batch.set(
        ref,
        {
          dateKey,
          activities: Array.from(labels).slice(0, 20),
          backfilled: true,
          updatedAt: serverTs(),
        },
        { merge: true }
      );
      count += 1;
    }
    await batch.commit();
  }

  await root.set(
    { streakInitialized: true, streakBackfillVersion: STREAK_BACKFILL_VERSION, timezone: tz },
    { merge: true }
  );
}

async function recordQualifyingActivity(uid, { type, label, timeZone } = {}) {
  if (!QUALIFYING_TYPES.has(type)) {
    return null;
  }
  const root = userRoot(uid);
  const userSnap = await root.get().catch(() => null);
  const userData = userSnap?.exists ? userSnap.data() : {};
  const tz = sanitizeTimeZone(timeZone || userData.timezone || "UTC");

  if (!userData.streakInitialized || Number(userData.streakBackfillVersion || 0) < STREAK_BACKFILL_VERSION) {
    await backfillHistoricalDays(uid, tz);
  }

  const dateKey = getLocalDateKey(new Date(), tz);
  const dayRef = root.collection("qualifyingDays").doc(dateKey);
  const db = firestore();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(dayRef);
    const existing = snap.exists ? snap.data() : {};
    const prevActivities = Array.isArray(existing.activities) ? existing.activities : [];
    const entry = clipInline(label || type, 100);
    const nextActivities = prevActivities.includes(entry)
      ? prevActivities
      : [...prevActivities, entry].slice(0, 30);

    tx.set(
      dayRef,
      {
        dateKey,
        activities: nextActivities,
        lastActivityType: type,
        firstActivityAt: existing.firstActivityAt || serverTs(),
        lastActivityAt: serverTs(),
        updatedAt: serverTs(),
      },
      { merge: true }
    );
  });

  return getUserStreakState(uid, tz, { skipLostEmail: true });
}

async function getUserStreakState(uid, requestedTimeZone, { skipLostEmail = false } = {}) {
  const root = userRoot(uid);
  const userSnap = await root.get().catch(() => null);
  const userData = userSnap?.exists ? userSnap.data() : {};
  const tz = sanitizeTimeZone(requestedTimeZone || userData.timezone || "UTC");

  if (!userData.streakInitialized || Number(userData.streakBackfillVersion || 0) < STREAK_BACKFILL_VERSION) {
    await backfillHistoricalDays(uid, tz);
  } else if (requestedTimeZone && requestedTimeZone !== userData.timezone && tz !== "UTC") {
    await root.set({ timezone: tz }, { merge: true }).catch(() => {});
  }

  const daysSnap = await root.collection("qualifyingDays").limit(500).get();
  const dayKeys = daysSnap.docs
    .map((d) => d.id)
    .filter((id) => /^\d{4}-\d{2}-\d{2}$/.test(String(id)))
    .sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));
  const todayKey = getLocalDateKey(new Date(), tz);
  const stats = computeStreaksFromDayKeys(dayKeys, todayKey);
  const resolvedLongest = Math.max(stats.longestStreak, Number(userData.streak?.longest) || 0);

  // Persist authoritative streak summary only when changed
  const prevStreak = userData.streak || {};
  if (
    prevStreak.current !== stats.currentStreak ||
    prevStreak.longest !== resolvedLongest ||
    prevStreak.lastQualifyingDate !== stats.lastQualifyingDate ||
    prevStreak.todayCompleted !== stats.todayCompleted ||
    prevStreak.timezone !== tz
  ) {
    await root.set(
      {
        timezone: tz,
        streak: {
          current: stats.currentStreak,
          longest: resolvedLongest,
          lastQualifyingDate: stats.lastQualifyingDate,
          todayCompleted: stats.todayCompleted,
          timezone: tz,
          updatedAt: serverTs(),
        },
      },
      { merge: true }
    );
  }

  // If a streak of >= 2 days genuinely ended (no activity today or yesterday), send idempotent email
  if (!skipLostEmail && stats.currentStreak === 0 && stats.previousBrokenStreak >= 2 && stats.lastQualifyingDate) {
    void sendStreakLostEmail({
      uid,
      brokenStreak: stats.previousBrokenStreak,
      lastQualifyingDate: stats.lastQualifyingDate,
    }).catch(() => {});
  }

  return {
    currentStreak: stats.currentStreak,
    longestStreak: Math.max(stats.longestStreak, Number(userData.streak?.longest) || 0),
    lastQualifyingDate: stats.lastQualifyingDate,
    todayCompleted: stats.todayCompleted,
    timezone: tz,
    qualifyingDaysCount: dayKeys.length,
    recentDays: dayKeys.slice(0, 60),
  };
}

module.exports = {
  QUALIFYING_TYPES,
  sanitizeTimeZone,
  getLocalDateKey,
  addDaysToKey,
  computeStreaksFromDayKeys,
  recordQualifyingActivity,
  getUserStreakState,
};
