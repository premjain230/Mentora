/**
 * Learning Allied — Server-Authoritative Course Progress & Certificates
 *
 * Collections (Admin SDK only — clients cannot forge completion or certificates):
 *   users/{uid}/courseOnboarding/swdev
 *   users/{uid}/courseProgress/{courseId}
 *   courseCertificates/{certId}   (publicly verifiable subset only — zero email/private fields)
 */

const crypto = require("crypto");
const {
  userRoot,
  serverTs,
  clipInline,
  toIso,
  recordActivity,
  firestore,
} = require("./common");
const {
  getCourseMeta,
  listCourseMeta,
  computeCourseStanding,
} = require("../course/catalog-meta");

const VALID_LEVELS = new Set(["beginner", "familiar", "experienced"]);

function makeCertId(uid, courseId) {
  const hash = crypto
    .createHash("sha256")
    .update(`${uid}:${courseId}:la-cert-v1`)
    .digest("hex")
    .slice(0, 12)
    .toUpperCase();
  const shortCourse = String(courseId || "CRS").replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase();
  return `LA-${shortCourse}-${hash}`;
}

function serializeCourseDoc(meta, data = {}) {
  const standing = computeCourseStanding(meta, data);
  return {
    courseId: meta.id,
    title: meta.title,
    ...standing,
    assessmentScores: data.assessmentScores && typeof data.assessmentScores === "object" ? data.assessmentScores : {},
    submittedProjects: data.submittedProjects && typeof data.submittedProjects === "object" ? data.submittedProjects : {},
    chapterAttempts: data.chapterAttempts && typeof data.chapterAttempts === "object" ? data.chapterAttempts : {},
    certificateId: data.certificateId || null,
    certificateIssuedAt: toIso(data.certificateIssuedAt),
    lastActivityAt: toIso(data.lastActivityAt || data.updatedAt),
  };
}

function sanitizeOnboarding(raw = {}) {
  const allCourseIds = new Set(listCourseMeta().map((c) => c.id));
  const knownTech = Array.isArray(raw.knownTech)
    ? Array.from(new Set(raw.knownTech.map((x) => String(x || "").trim()).filter((id) => allCourseIds.has(id))))
    : [];
  const levelByTech = {};
  if (raw.levelByTech && typeof raw.levelByTech === "object") {
    for (const id of knownTech) {
      const lvl = String(raw.levelByTech[id] || "familiar").toLowerCase();
      levelByTech[id] = VALID_LEVELS.has(lvl) ? lvl : "familiar";
    }
  }
  const skippedPathIds = Array.isArray(raw.skippedPathIds)
    ? Array.from(new Set(raw.skippedPathIds.map((x) => String(x || "").trim()).filter((id) => allCourseIds.has(id))))
    : [];
  const diagnosticResults = {};
  if (raw.diagnosticResults && typeof raw.diagnosticResults === "object") {
    for (const [k, v] of Object.entries(raw.diagnosticResults)) {
      if (allCourseIds.has(k) && typeof v === "boolean") {
        diagnosticResults[k] = v;
      }
    }
  }
  return {
    completed: true,
    knownTech,
    levelByTech,
    skippedPathIds,
    diagnosticResults,
    goal: clipInline(raw.goal || "", 240),
  };
}

function sanitizeSubmittedProjects(raw, validChapterIds) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [chapterId, info] of Object.entries(raw)) {
    if (!validChapterIds.has(chapterId) || !info || typeof info !== "object") continue;
    const title = clipInline(info.title || "", 140);
    if (!title) continue;
    out[chapterId] = {
      title,
      url: info.url && /^https?:\/\//i.test(String(info.url)) ? clipInline(info.url, 320) : null,
      notes: clipInline(info.notes || "", 320) || null,
      submittedAt: typeof info.submittedAt === "string" ? info.submittedAt.slice(0, 40) : new Date().toISOString(),
    };
  }
  return out;
}

async function handleCourseProgressGet(req, res, decoded) {
  const uid = decoded.uid;
  const [onboardingSnap, progressSnap, certsSnap] = await Promise.all([
    userRoot(uid).collection("courseOnboarding").doc("swdev").get(),
    userRoot(uid).collection("courseProgress").get(),
    firestore().collection("courseCertificates").where("uid", "==", uid).get().catch(() => ({ docs: [] })),
  ]);

  const rawByCourse = {};
  for (const doc of progressSnap.docs || []) {
    rawByCourse[doc.id] = doc.data() || {};
  }

  const courses = {};
  for (const meta of listCourseMeta()) {
    courses[meta.id] = serializeCourseDoc(meta, rawByCourse[meta.id] || {});
  }

  const onboarding = onboardingSnap.exists
    ? {
        ...onboardingSnap.data(),
        updatedAt: toIso(onboardingSnap.data()?.updatedAt),
        completedAt: toIso(onboardingSnap.data()?.completedAt || onboardingSnap.data()?.updatedAt),
      }
    : null;

  const certificates = (certsSnap.docs || []).map((d) => {
    const c = d.data() || {};
    return {
      certificateId: d.id,
      courseId: c.courseId,
      courseTitle: c.courseTitle,
      learnerName: c.learnerName,
      issuedAt: toIso(c.issuedAt),
      completedCount: c.completedCount || 0,
      skippedCount: c.skippedCount || 0,
      totalChapters: c.totalChapters || 0,
      verificationPath: `/verify-certificate/${d.id}`,
    };
  });

  return res.status(200).json({ onboarding, courses, certificates });
}

async function handleCourseProgressPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const db = firestore();
  const action = clipInline(body?.action, 40);

  if (action === "save_onboarding") {
    const clean = sanitizeOnboarding(body?.onboarding || body || {});
    const onbRef = userRoot(uid).collection("courseOnboarding").doc("swdev");
    const batch = db.batch();
    batch.set(
      onbRef,
      {
        ...clean,
        completedAt: serverTs(),
        updatedAt: serverTs(),
      },
      { merge: true }
    );

    // Apply transparent prior-knowledge skips only for beginner chapters of skipped paths
    for (const courseId of clean.skippedPathIds) {
      const meta = getCourseMeta(courseId);
      if (!meta) continue;
      const pRef = userRoot(uid).collection("courseProgress").doc(courseId);
      const snap = await pRef.get();
      const existing = snap.exists ? snap.data() || {} : {};
      const completedSet = new Set(Array.isArray(existing.completedChapterIds) ? existing.completedChapterIds : []);
      const existingSkipped = Array.isArray(existing.skippedChapterIds) ? existing.skippedChapterIds : [];
      const mergedSkipped = Array.from(
        new Set([...existingSkipped, ...meta.beginnerChapterIds.filter((id) => !completedSet.has(id))])
      );
      batch.set(
        pRef,
        {
          courseId,
          skippedChapterIds: mergedSkipped,
          lastActivityAt: serverTs(),
          updatedAt: serverTs(),
        },
        { merge: true }
      );
    }

    await batch.commit();
    return handleCourseProgressGet(req, res, decoded);
  }

  if (action === "migrate_local") {
    const localProgress = body?.progress && typeof body.progress === "object" ? body.progress : {};
    const localOnboarding = body?.onboarding && typeof body.onboarding === "object" ? body.onboarding : null;

    let migratedCourses = 0;
    await db.runTransaction(async (tx) => {
      if (localOnboarding && localOnboarding.completed) {
        const onbRef = userRoot(uid).collection("courseOnboarding").doc("swdev");
        const onbSnap = await tx.get(onbRef);
        if (!onbSnap.exists) {
          tx.set(onbRef, {
            ...sanitizeOnboarding(localOnboarding),
            migratedFromLocal: true,
            completedAt: serverTs(),
            updatedAt: serverTs(),
          });
        }
      }

      for (const [courseId, raw] of Object.entries(localProgress)) {
        const meta = getCourseMeta(courseId);
        if (!meta || !raw || typeof raw !== "object") continue;
        const validSet = new Set(meta.chapterIds);
        const ref = userRoot(uid).collection("courseProgress").doc(meta.id);
        const snap = await tx.get(ref);
        const existing = snap.exists ? snap.data() || {} : {};

        const mergedCompleted = Array.from(
          new Set([
            ...(Array.isArray(existing.completedChapterIds) ? existing.completedChapterIds : []),
            ...(Array.isArray(raw.completedChapterIds) ? raw.completedChapterIds : []),
          ])
        ).filter((id) => validSet.has(id));
        const completedSet = new Set(mergedCompleted);

        const mergedSkipped = Array.from(
          new Set([
            ...(Array.isArray(existing.skippedChapterIds) ? existing.skippedChapterIds : []),
            ...(Array.isArray(raw.skippedChapterIds) ? raw.skippedChapterIds : []),
          ])
        ).filter((id) => validSet.has(id) && !completedSet.has(id));

        const mergedProjects = {
          ...(existing.submittedProjects && typeof existing.submittedProjects === "object" ? existing.submittedProjects : {}),
          ...sanitizeSubmittedProjects(raw.submittedProjects, validSet),
        };

        const standing = computeCourseStanding(meta, {
          completedChapterIds: mergedCompleted,
          skippedChapterIds: mergedSkipped,
        });

        tx.set(
          ref,
          {
            courseId: meta.id,
            completedChapterIds: standing.completedChapterIds,
            skippedChapterIds: standing.skippedChapterIds,
            submittedProjects: mergedProjects,
            masteryPct: standing.masteryPct,
            status: standing.status,
            certificateEligible: standing.certificateEligible,
            migratedFromLocal: true,
            lastActivityAt: serverTs(),
            updatedAt: serverTs(),
          },
          { merge: true }
        );
        migratedCourses += 1;
      }
    });

    const full = await handleCourseProgressGet(req, { status: (c) => ({ json: (d) => ({ status: c, data: d }) }) }, decoded);
    return res.status(200).json({ ...full.data, migratedCourses });
  }

  if (action === "complete_chapter" || action === "skip_chapter" || action === "submit_project") {
    const meta = getCourseMeta(body?.courseId);
    if (!meta) return res.status(400).json({ error: "Unknown course id." });
    const chapterId = String(body?.chapterId || "").trim();
    if (!meta.chapterIds.includes(chapterId)) {
      return res.status(400).json({ error: "Unknown chapter id for this course." });
    }

    const ref = userRoot(uid).collection("courseProgress").doc(meta.id);
    let updatedDoc = null;

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const existing = snap.exists ? snap.data() || {} : {};
      let completedChapterIds = Array.isArray(existing.completedChapterIds) ? [...existing.completedChapterIds] : [];
      let skippedChapterIds = Array.isArray(existing.skippedChapterIds) ? [...existing.skippedChapterIds] : [];
      const assessmentScores = existing.assessmentScores && typeof existing.assessmentScores === "object" ? { ...existing.assessmentScores } : {};
      const submittedProjects = existing.submittedProjects && typeof existing.submittedProjects === "object" ? { ...existing.submittedProjects } : {};
      const chapterAttempts = existing.chapterAttempts && typeof existing.chapterAttempts === "object" ? { ...existing.chapterAttempts } : {};

      if (action === "complete_chapter") {
        completedChapterIds = Array.from(new Set([...completedChapterIds, chapterId]));
        skippedChapterIds = skippedChapterIds.filter((id) => id !== chapterId);
        chapterAttempts[chapterId] = (Number(chapterAttempts[chapterId]) || 0) + 1;
        if (body?.assessmentScore !== undefined && Number.isFinite(Number(body.assessmentScore))) {
          assessmentScores[chapterId] = Math.max(0, Math.min(100, Math.round(Number(body.assessmentScore))));
        }
      } else if (action === "skip_chapter") {
        if (!completedChapterIds.includes(chapterId)) {
          skippedChapterIds = Array.from(new Set([...skippedChapterIds, chapterId]));
        }
      } else if (action === "submit_project") {
        const title = clipInline(body?.title || meta.chapterTitles[chapterId] || "Course Project", 140);
        submittedProjects[chapterId] = {
          title,
          url: body?.url && /^https?:\/\//i.test(String(body.url)) ? clipInline(body.url, 320) : null,
          notes: clipInline(body?.notes || "", 320) || null,
          submittedAt: new Date().toISOString(),
        };
        completedChapterIds = Array.from(new Set([...completedChapterIds, chapterId]));
        skippedChapterIds = skippedChapterIds.filter((id) => id !== chapterId);
      }

      const standing = computeCourseStanding(meta, { completedChapterIds, skippedChapterIds });
      const payload = {
        courseId: meta.id,
        completedChapterIds: standing.completedChapterIds,
        skippedChapterIds: standing.skippedChapterIds,
        assessmentScores,
        submittedProjects,
        chapterAttempts,
        masteryPct: standing.masteryPct,
        status: standing.status,
        certificateEligible: standing.certificateEligible,
        lastActivityAt: serverTs(),
        updatedAt: serverTs(),
      };
      tx.set(ref, payload, { merge: true });
      updatedDoc = serializeCourseDoc(meta, { ...existing, ...payload });
    });

    if (action === "submit_project") {
      await recordActivity(uid, {
        workspace: "course",
        action: "submitted_project",
        entityId: `${meta.id}:${chapterId}`,
        entityTitle: clipInline(body?.title || meta.chapterTitles[chapterId] || meta.title, 120),
        summary: `Submitted assignment in ${meta.title}`,
        href: `/course/software-development/${meta.id}`,
      });
    }

    return res.status(200).json({ course: updatedDoc });
  }

  if (action === "issue_certificate") {
    const meta = getCourseMeta(body?.courseId);
    if (!meta) return res.status(400).json({ error: "Unknown course id." });

    const pRef = userRoot(uid).collection("courseProgress").doc(meta.id);
    const userSnap = await userRoot(uid).get().catch(() => null);
    const userDoc = userSnap && userSnap.exists ? userSnap.data() || {} : {};
    const learnerName =
      clipInline(userDoc.displayName || decoded.name || (decoded.email ? decoded.email.split("@")[0] : "Learner"), 100) ||
      "Learner";

    let certificate = null;
    await db.runTransaction(async (tx) => {
      const pSnap = await tx.get(pRef);
      const data = pSnap.exists ? pSnap.data() || {} : {};
      const standing = computeCourseStanding(meta, data);

      if (!standing.certificateEligible) {
        const err = new Error(
          `Complete or explicitly account for all ${standing.totalChapters} chapters (with at least 1 completed on platform) before issuing a certificate.`
        );
        err.status = 400;
        throw err;
      }

      const certId = data.certificateId || makeCertId(uid, meta.id);
      const certRef = db.collection("courseCertificates").doc(certId);
      const existingCert = await tx.get(certRef);

      const completedChapters = standing.completedChapterIds.map((id) => ({
        id,
        title: meta.chapterTitles[id] || id,
      }));
      const skippedChapters = standing.skippedChapterIds.map((id) => ({
        id,
        title: meta.chapterTitles[id] || id,
      }));
      const submittedProjects = Object.entries(data.submittedProjects || {}).map(([chapterId, proj]) => ({
        chapterId,
        chapterTitle: meta.chapterTitles[chapterId] || chapterId,
        title: proj?.title || "Course Project",
        submittedAt: proj?.submittedAt || null,
      }));

      const certData = {
        certificateId: certId,
        uid,
        courseId: meta.id,
        courseTitle: meta.title,
        categoryName: meta.categoryName,
        learnerName,
        status: "verified",
        completedChapters,
        skippedChapters,
        completedCount: completedChapters.length,
        skippedCount: skippedChapters.length,
        totalChapters: standing.totalChapters,
        masteryPct: standing.masteryPct,
        submittedProjects,
        verificationPath: `/verify-certificate/${certId}`,
        issuedAt: existingCert.exists ? existingCert.data()?.issuedAt || serverTs() : serverTs(),
        updatedAt: serverTs(),
      };

      tx.set(certRef, certData, { merge: true });
      tx.set(
        pRef,
        {
          certificateId: certId,
          certificateIssuedAt: certData.issuedAt,
          updatedAt: serverTs(),
        },
        { merge: true }
      );

      certificate = {
        certificateId: certId,
        courseId: meta.id,
        courseTitle: meta.title,
        categoryName: meta.categoryName,
        learnerName,
        status: "verified",
        completedChapters,
        skippedChapters,
        completedCount: completedChapters.length,
        skippedCount: skippedChapters.length,
        totalChapters: standing.totalChapters,
        masteryPct: standing.masteryPct,
        submittedProjects,
        verificationPath: `/verify-certificate/${certId}`,
        issuedAt: existingCert.exists ? toIso(existingCert.data()?.issuedAt) : new Date().toISOString(),
      };
    });

    await recordActivity(uid, {
      workspace: "course",
      action: "issued_certificate",
      entityId: certificate.certificateId,
      entityTitle: `${meta.title} Certificate`,
      summary: `Issued verified certificate (${certificate.completedCount} completed, ${certificate.skippedCount} skipped)`,
      href: certificate.verificationPath,
    });

    return res.status(200).json({ certificate });
  }

  return res.status(400).json({ error: "Unknown course-progress action." });
}

/**
 * Public read-only certificate lookup (returns ZERO private user fields such as uid or email).
 */
async function getPublicCertificate(certId) {
  const safe = String(certId || "").trim();
  if (!/^LA-[A-Z0-9]{2,6}-[A-F0-9]{12}$/i.test(safe)) return null;
  const snap = await firestore().collection("courseCertificates").doc(safe.toUpperCase()).get();
  if (!snap.exists) return null;
  const d = snap.data() || {};
  return {
    certificateId: snap.id,
    courseId: d.courseId,
    courseTitle: d.courseTitle,
    categoryName: d.categoryName || "Software Development",
    learnerName: d.learnerName || "Learner",
    status: d.status || "verified",
    completedChapters: Array.isArray(d.completedChapters) ? d.completedChapters : [],
    skippedChapters: Array.isArray(d.skippedChapters) ? d.skippedChapters : [],
    completedCount: Number(d.completedCount) || 0,
    skippedCount: Number(d.skippedCount) || 0,
    totalChapters: Number(d.totalChapters) || 0,
    masteryPct: Number(d.masteryPct) || 0,
    submittedProjects: Array.isArray(d.submittedProjects) ? d.submittedProjects : [],
    issuedAt: toIso(d.issuedAt),
    verificationPath: `/verify-certificate/${snap.id}`,
  };
}

module.exports = {
  handleCourseProgressGet,
  handleCourseProgressPost,
  getPublicCertificate,
  makeCertId,
};
