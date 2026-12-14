const {
  userRoot,
  firestore,
  serverTs,
  isSafeId,
  clipInline,
  toIso,
  recordActivity,
} = require("../workspace/common");
const { recordQualifyingActivity } = require("../workspace/streaks");
const curriculumIndex = require("../../lib/skills/curriculum-index.json");

function isValidLessonInCatalog(categoryId, pathId, lessonId) {
  const cat = curriculumIndex?.[categoryId];
  if (!cat || typeof cat !== "object") return false;
  const lessons = cat[pathId];
  return Array.isArray(lessons) && lessons.includes(lessonId);
}

function serializeProgress(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    uid: d.uid,
    categoryId: d.categoryId || "programming",
    pathId: d.pathId || docSnap.id,
    completedLessonIds: Array.isArray(d.completedLessonIds) ? d.completedLessonIds : [],
    currentLessonId: d.currentLessonId || null,
    xp: Number(d.xp) || 0,
    streakDays: Number(d.streakDays) || 0,
    lastPracticedDate: d.lastPracticedDate || null,
    updatedAt: toIso(d.updatedAt),
  };
}

async function handleSkillsProgressGet(req, res, decoded) {
  const uid = decoded.uid;
  const root = userRoot(uid);
  const pathId = clipInline(req.query?.pathId, 80);

  if (pathId) {
    if (!isSafeId(pathId)) {
      return res.status(400).json({ error: "Invalid pathId." });
    }
    const snap = await root.collection("skillProgress").doc(pathId).get();
    return res.status(200).json({
      progress: snap.exists ? serializeProgress(snap) : null,
    });
  }

  const snap = await root.collection("skillProgress").get();
  return res.status(200).json({
    paths: snap.docs.map(serializeProgress),
  });
}

async function handleSkillsProgressPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const root = userRoot(uid);
  const action = clipInline(body?.action, 40);

  if (action !== "complete_lesson") {
    return res.status(400).json({ error: "Unknown progress action." });
  }

  const categoryId = clipInline(body?.categoryId, 60).toLowerCase();
  const pathId = clipInline(body?.pathId, 80).toLowerCase();
  const lessonId = clipInline(body?.lessonId, 100);

  if (
    !isSafeId(pathId) ||
    !isSafeId(lessonId) ||
    !isValidLessonInCatalog(categoryId, pathId, lessonId)
  ) {
    return res.status(400).json({ error: "Invalid or unknown skill lesson identifiers." });
  }

  const db = firestore();
  const ref = root.collection("skillProgress").doc(pathId);
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400e3).toISOString().slice(0, 10);

  let newlyCompleted = false;
  let finalPayload = null;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const existing = snap.exists ? snap.data() : {};
    const completed = Array.isArray(existing.completedLessonIds)
      ? [...existing.completedLessonIds]
      : [];

    newlyCompleted = !completed.includes(lessonId);
    if (newlyCompleted) {
      completed.push(lessonId);
    }

    const prevDate = existing.lastPracticedDate || null;
    let streakDays = Number(existing.streakDays) || 0;
    if (prevDate !== today) {
      streakDays = prevDate === yesterday ? streakDays + 1 : 1;
    }

    const xp = (Number(existing.xp) || 0) + (newlyCompleted ? 25 : 0);

    finalPayload = {
      uid,
      categoryId,
      pathId,
      completedLessonIds: completed.slice(0, 500),
      currentLessonId: lessonId,
      xp,
      streakDays,
      lastPracticedDate: today,
      updatedAt: serverTs(),
    };

    tx.set(ref, finalPayload, { merge: true });
  });

  if (newlyCompleted && finalPayload) {
    await recordQualifyingActivity(uid, {
      type: "skill_lesson",
      label: `${pathId} · ${lessonId}`,
      timeZone: body?.timezone,
    }).catch(() => {});

    await recordActivity(uid, {
      workspace: "skills",
      action: "completed_lesson",
      entityId: lessonId,
      entityTitle: `${pathId} · ${lessonId}`,
      summary: `Completed interactive skill lesson (${finalPayload.completedLessonIds.length} total in ${pathId}).`,
      href: `/skills/${categoryId}/${pathId}`,
    });
  }

  return res.status(200).json({
    newlyCompleted,
    progress: {
      ...finalPayload,
      updatedAt: new Date().toISOString(),
    },
  });
}

module.exports = {
  isValidLessonInCatalog,
  serializeProgress,
  handleSkillsProgressGet,
  handleSkillsProgressPost,
};
