/**
 * Learning Allied — Study Session & Real Progress Tracking Domain
 *
 * Tracks genuine user-started/stopped study sessions across:
 *   "course" | "practice" | "plan" | "notebook" | "focus" | "chat"
 *
 * Anti-duplication & integrity guarantees:
 *   - Only ONE active session allowed per user at a time (starting a new one returns existing or closes cleanly).
 *   - Server computes duration from `startedAtMs` and caps any single session at 4 hours (14,400 s).
 *   - Never fabricates or inflates study hours.
 */

const {
  userRoot,
  serverTs,
  isSafeId,
  clipInline,
  toIso,
  newId,
  recordActivity,
} = require("./common");

const VALID_AREAS = new Set(["course", "practice", "plan", "notebook", "focus", "chat"]);
const MAX_SESSION_SECONDS = 4 * 60 * 60; // 4h cap prevents abandoned-tab inflation

function serializeSession(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    area: VALID_AREAS.has(d.area) ? d.area : "course",
    label: d.label || "Study Session",
    entityId: d.entityId || null,
    status: d.status === "active" ? "active" : "completed",
    startedAtMs: Number(d.startedAtMs) || 0,
    endedAtMs: d.endedAtMs ? Number(d.endedAtMs) : null,
    durationSeconds: Math.max(0, Number(d.durationSeconds) || 0),
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

async function computeSummary(uid) {
  const [sessionsSnap, plansSnap] = await Promise.all([
    userRoot(uid)
      .collection("studySessions")
      .orderBy("startedAtMs", "desc")
      .limit(200)
      .get()
      .catch(() => ({ docs: [] })),
    userRoot(uid)
      .collection("plans")
      .orderBy("updatedAt", "desc")
      .limit(20)
      .get()
      .catch(() => ({ docs: [] })),
  ]);

  const byAreaSeconds = {
    course: 0,
    practice: 0,
    plan: 0,
    notebook: 0,
    focus: 0,
    chat: 0,
  };
  let totalSeconds = 0;
  let activeSession = null;
  const recentSessions = [];

  for (const doc of sessionsSnap.docs || []) {
    const s = serializeSession(doc);
    if (s.status === "active" && !activeSession) {
      activeSession = s;
    } else if (s.status === "completed") {
      totalSeconds += s.durationSeconds;
      byAreaSeconds[s.area] = (byAreaSeconds[s.area] || 0) + s.durationSeconds;
    }
    if (recentSessions.length < 10) recentSessions.push(s);
  }

  let completedTasks = 0;
  let pendingTasks = 0;
  let overdueTasks = 0;
  const activePlans = [];
  const upcomingMilestones = [];
  const todayIso = new Date().toISOString().slice(0, 10);

  for (const doc of plansSnap.docs || []) {
    const p = doc.data() || {};
    if (p.status === "archived") continue;
    const totalT = Number(p.taskCount) || 0;
    const doneT = Number(p.completedTaskCount) || 0;
    completedTasks += doneT;
    pendingTasks += Math.max(0, totalT - doneT);
    activePlans.push({
      id: p.id || doc.id,
      name: p.name || "Untitled Plan",
      planType: p.planType || "roadmap",
      status: p.status || "active",
      progressPct: Math.min(100, Math.max(0, Number(p.progressPct) || 0)),
      taskCount: totalT,
      completedTaskCount: doneT,
      targetDate: p.targetDate || null,
      isOverdue: Boolean(p.targetDate && p.targetDate < todayIso && p.status !== "completed"),
    });
    if (p.targetDate && p.targetDate < todayIso && p.status !== "completed") {
      overdueTasks += Math.max(0, totalT - doneT);
    }
    if (p.targetDate && p.status !== "completed") {
      upcomingMilestones.push({
        planId: p.id || doc.id,
        title: p.name || "Plan milestone",
        dueDate: p.targetDate,
        isOverdue: p.targetDate < todayIso,
      });
    }
  }

  upcomingMilestones.sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));

  return {
    totalSeconds,
    totalHours: Number((totalSeconds / 3600).toFixed(2)),
    byAreaSeconds,
    activeSession,
    recentSessions,
    plans: {
      activePlans: activePlans.slice(0, 6),
      completedTasks,
      pendingTasks,
      overdueTasks,
      upcomingMilestones: upcomingMilestones.slice(0, 6),
    },
  };
}

async function handleStudyTrackingGet(req, res, decoded) {
  const summary = await computeSummary(decoded.uid);
  return res.status(200).json(summary);
}

async function handleStudyTrackingPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const action = clipInline(body?.action, 40);
  const col = userRoot(uid).collection("studySessions");

  if (action === "start") {
    const area = VALID_AREAS.has(body?.area) ? body.area : "course";
    const label = clipInline(body?.label || `${area[0].toUpperCase()}${area.slice(1)} session`, 120);
    const entityId = isSafeId(body?.entityId) ? String(body.entityId) : null;

    // Prevent duplicate active sessions
    const activeSnap = await col.where("status", "==", "active").limit(3).get();
    if (!activeSnap.empty) {
      const existing = serializeSession(activeSnap.docs[0]);
      return res.status(200).json({ session: existing, alreadyActive: true });
    }

    const id = newId("ss");
    const startedAtMs = Date.now();
    await col.doc(id).set({
      id,
      uid,
      area,
      label,
      entityId,
      status: "active",
      startedAtMs,
      endedAtMs: null,
      durationSeconds: 0,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });

    const fresh = await col.doc(id).get();
    return res.status(201).json({ session: serializeSession(fresh), alreadyActive: false });
  }

  if (action === "stop") {
    const sessionId = String(body?.sessionId || "").trim();
    const targetSnap = isSafeId(sessionId)
      ? await col.doc(sessionId).get()
      : (await col.where("status", "==", "active").limit(1).get()).docs[0];

    if (!targetSnap || !targetSnap.exists) {
      return res.status(404).json({ error: "No active study session found." });
    }
    const existing = targetSnap.data() || {};
    if (existing.status !== "active") {
      return res.status(200).json({ session: serializeSession(targetSnap), alreadyStopped: true });
    }

    const endedAtMs = Date.now();
    const startedAtMs = Number(existing.startedAtMs) || endedAtMs;
    const rawSec = Math.max(0, Math.round((endedAtMs - startedAtMs) / 1000));
    const durationSeconds = Math.min(MAX_SESSION_SECONDS, rawSec);

    await targetSnap.ref.update({
      status: "completed",
      endedAtMs,
      durationSeconds,
      updatedAt: serverTs(),
    });

    if (durationSeconds >= 30) {
      await recordActivity(uid, {
        workspace: existing.area || "study",
        action: "completed_study_session",
        entityId: targetSnap.id,
        entityTitle: existing.label || "Study session",
        summary: `Completed ${Math.max(1, Math.round(durationSeconds / 60))} min in ${existing.area || "learning"}`,
        href: "/home",
      });
    }

    const fresh = await targetSnap.ref.get();
    return res.status(200).json({ session: serializeSession(fresh) });
  }

  return res.status(400).json({ error: "Unknown study-tracking action." });
}

module.exports = {
  handleStudyTrackingGet,
  handleStudyTrackingPost,
};
