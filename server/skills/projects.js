const {
  userRoot,
  firestore,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  toIso,
  newId,
  getVerifiedEntitlement,
  recordActivity,
} = require("../workspace/common");
const curriculumIndex = require("../../lib/skills/curriculum-index.json");

const MAX_FREE_PROJECTS = 15;
const MAX_FILES_PER_PROJECT = 15;
const MAX_SINGLE_FILE_BYTES = 200 * 1024;
const MAX_TOTAL_PROJECT_BYTES = 512 * 1024;

const VALID_CATEGORIES = new Set([
  "programming",
  "artificial-intelligence",
  "data-science",
  "cybersecurity",
  "ai-productivity",
  "no-code-automation",
  "ui-ux-design",
  "graphic-design",
  "video-editing",
  "digital-marketing",
  "business-entrepreneurship",
  ...Object.keys(curriculumIndex || {}),
]);
const VALID_RUNTIMES = new Set(["web", "python", "javascript", "sql"]);
const VALID_STATUSES = new Set(["active", "completed", "archived"]);
const VALID_LANGS = new Set(["html", "css", "javascript", "python", "sql", "json", "markdown"]);

function sanitizeFiles(rawFiles) {
  if (!Array.isArray(rawFiles) || rawFiles.length === 0) {
    throw Object.assign(new Error("Project must include at least one file."), { statusCode: 400 });
  }
  if (rawFiles.length > MAX_FILES_PER_PROJECT) {
    throw Object.assign(
      new Error(`Maximum ${MAX_FILES_PER_PROJECT} files per project allowed.`),
      { statusCode: 400 }
    );
  }

  const seen = new Set();
  const cleanFiles = [];
  let totalBytes = 0;

  for (const f of rawFiles) {
    const rawPath = clipInline(f?.path, 120).replace(/^\/+/, "");
    if (!rawPath || rawPath.includes("..") || !/^[A-Za-z0-9._/-]+$/.test(rawPath)) {
      throw Object.assign(new Error(`Invalid file path: ${rawPath || "empty"}`), {
        statusCode: 400,
      });
    }
    if (seen.has(rawPath)) continue;
    seen.add(rawPath);

    const content = typeof f?.content === "string" ? f.content.replace(/\r/g, "") : "";
    const bytes = Buffer.byteLength(content, "utf8");
    if (bytes > MAX_SINGLE_FILE_BYTES) {
      throw Object.assign(new Error(`File ${rawPath} exceeds 200 KB limit.`), {
        statusCode: 400,
      });
    }
    totalBytes += bytes;
    if (totalBytes > MAX_TOTAL_PROJECT_BYTES) {
      throw Object.assign(new Error("Total project size exceeds 512 KB limit."), {
        statusCode: 400,
      });
    }

    const lang = VALID_LANGS.has(f?.language) ? f.language : "markdown";
    cleanFiles.push({ path: rawPath, language: lang, content });
  }

  if (cleanFiles.length === 0) {
    throw Object.assign(new Error("Project must include at least one valid file."), {
      statusCode: 400,
    });
  }

  return { files: cleanFiles, totalBytes };
}

function serializeSkillProject(docSnap, files) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    title: d.title || "Untitled Project",
    description: d.description || "",
    categoryId: d.categoryId || "programming",
    pathId: d.pathId || null,
    lessonId: d.lessonId || null,
    runtimeType: VALID_RUNTIMES.has(d.runtimeType) ? d.runtimeType : "python",
    entryFile: d.entryFile || "main.py",
    status: VALID_STATUSES.has(d.status) ? d.status : "active",
    fileCount: Number(d.fileCount) || (files ? files.length : 0),
    totalBytes: Number(d.totalBytes) || 0,
    isPublicPortfolio: Boolean(d.isPublicPortfolio),
    ...(files ? { files } : {}),
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

async function readProjectFiles(projectRef) {
  const snap = await projectRef.collection("files").get();
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      path: data.path,
      language: data.language || "markdown",
      content: data.content || "",
    };
  });
}

async function writeProjectFiles(projectRef, uid, files) {
  const col = projectRef.collection("files");
  const existing = await col.get();
  const keepIds = new Set();

  const writes = files.map((f, idx) => {
    const docId = `f_${idx}_${f.path.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60)}`;
    keepIds.add(docId);
    return col.doc(docId).set({
      uid,
      path: f.path,
      language: f.language,
      content: f.content,
      updatedAt: serverTs(),
    });
  });

  const deletes = existing.docs
    .filter((d) => !keepIds.has(d.id))
    .map((d) => d.ref.delete());

  await Promise.all([...writes, ...deletes]);
}

async function handleSkillsProjectsGet(req, res, decoded) {
  const uid = decoded.uid;
  const root = userRoot(uid);
  const projectId = clipInline(req.query?.projectId, 120);

  if (projectId) {
    if (!isSafeId(projectId)) {
      return res.status(400).json({ error: "Invalid projectId." });
    }
    const ref = root.collection("skillProjects").doc(projectId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.uid !== uid) {
      return res.status(404).json({ error: "Project not found." });
    }
    const files = await readProjectFiles(ref);
    return res.status(200).json({ project: serializeSkillProject(snap, files) });
  }

  const entitlement = await getVerifiedEntitlement(uid, decoded);
  const isPro = entitlement.plan === "pro";

  const snap = await root
    .collection("skillProjects")
    .orderBy("updatedAt", "desc")
    .limit(20)
    .get();

  const projects = await Promise.all(
    snap.docs
      .filter((d) => d.data().uid === uid && d.data().status !== "archived")
      .map(async (d) => serializeSkillProject(d, await readProjectFiles(d.ref)))
  );

  return res.status(200).json({
    projects,
    limits: { maxFreeProjects: MAX_FREE_PROJECTS, isPro },
  });
}

async function handleSkillsProjectsPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const root = userRoot(uid);
  const db = firestore();
  const action = clipInline(body?.action, 40);

  if (action === "delete") {
    const projectId = clipInline(body?.projectId, 120);
    if (!isSafeId(projectId)) {
      return res.status(400).json({ error: "Invalid projectId." });
    }
    const ref = root.collection("skillProjects").doc(projectId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.uid !== uid) {
      return res.status(404).json({ error: "Project not found." });
    }
    const filesSnap = await ref.collection("files").get();
    await Promise.all(filesSnap.docs.map((d) => d.ref.delete()));
    await ref.delete();
    return res.status(200).json({ deleted: true, projectId });
  }

  if (action === "set_status") {
    const projectId = clipInline(body?.projectId, 120);
    const nextStatus = clipInline(body?.status, 24);
    if (!isSafeId(projectId) || !VALID_STATUSES.has(nextStatus)) {
      return res.status(400).json({ error: "Invalid projectId or status." });
    }
    const ref = root.collection("skillProjects").doc(projectId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.uid !== uid) {
      return res.status(404).json({ error: "Project not found." });
    }
    await ref.update({
      status: nextStatus,
      updatedAt: serverTs(),
    });
    if (nextStatus === "completed") {
      await recordActivity(uid, {
        workspace: "skills",
        action: "completed_project",
        entityId: projectId,
        entityTitle: snap.data()?.title || "Completed Project",
        summary: "Marked project completed for portfolio showcase.",
        href: "/skills/portfolio",
      });
    }
    const updated = await ref.get();
    const files = await readProjectFiles(ref);
    return res.status(200).json({ project: serializeSkillProject(updated, files) });
  }

  if (action === "set_portfolio_visibility") {
    const projectId = clipInline(body?.projectId, 120);
    const nextPublic = Boolean(body?.isPublicPortfolio);
    if (!isSafeId(projectId)) {
      return res.status(400).json({ error: "Invalid projectId." });
    }
    if (nextPublic && body?.explicitConsent !== true) {
      return res.status(400).json({
        error: "Explicit user permission is required before marking a project public.",
      });
    }
    const ref = root.collection("skillProjects").doc(projectId);
    const snap = await ref.get();
    if (!snap.exists || snap.data()?.uid !== uid) {
      return res.status(404).json({ error: "Project not found." });
    }
    await ref.update({
      isPublicPortfolio: nextPublic,
      updatedAt: serverTs(),
    });
    const updated = await ref.get();
    const files = await readProjectFiles(ref);
    return res.status(200).json({ project: serializeSkillProject(updated, files) });
  }

  if (action !== "create" && action !== "update_files") {
    return res.status(400).json({ error: "Unknown project action." });
  }

  const title = clipInline(body?.title, 160) || "Untitled Project";
  const description = clip(body?.description, 1000);
  const rawCategory = clipInline(body?.categoryId, 60).toLowerCase() || "programming";
  if (!VALID_CATEGORIES.has(rawCategory)) {
    return res.status(400).json({ error: "Invalid skill categoryId." });
  }
  const pathId = body?.pathId ? clipInline(body.pathId, 80) : null;
  const lessonId = body?.lessonId ? clipInline(body.lessonId, 100) : null;
  if ((pathId && !isSafeId(pathId)) || (lessonId && !isSafeId(lessonId))) {
    return res.status(400).json({ error: "Invalid path or lesson identifier." });
  }
  const runtimeType = VALID_RUNTIMES.has(body?.runtimeType) ? body.runtimeType : "python";
  const { files, totalBytes } = sanitizeFiles(body?.files);
  const requestedEntry = clipInline(body?.entryFile, 120).replace(/^\/+/, "");
  const entryFile = files.some((f) => f.path === requestedEntry)
    ? requestedEntry
    : files[0].path;

  if (action === "create") {
    const entitlement = await getVerifiedEntitlement(uid, decoded);
    const isPro = entitlement.plan === "pro";
    const id = newId("skproj");
    const ref = root.collection("skillProjects").doc(id);

    let quotaExceeded = false;
    await db.runTransaction(async (tx) => {
      if (!isPro) {
        const activeSnap = await tx.get(
          root.collection("skillProjects").where("status", "==", "active")
        );
        const count = Array.isArray(activeSnap.docs) ? activeSnap.docs.length : 0;
        if (count >= MAX_FREE_PROJECTS) {
          quotaExceeded = true;
          return;
        }
      }

      tx.set(ref, {
        id,
        uid,
        title,
        description,
        categoryId: rawCategory,
        pathId,
        lessonId,
        runtimeType,
        entryFile,
        status: "active",
        fileCount: files.length,
        totalBytes,
        isPublicPortfolio: false,
        createdAt: serverTs(),
        updatedAt: serverTs(),
      });
    });

    if (quotaExceeded) {
      return res.status(403).json({
        error: `Free plan supports up to ${MAX_FREE_PROJECTS} saved active projects. Delete an older project or upgrade to Pro for unlimited projects.`,
      });
    }

    await writeProjectFiles(ref, uid, files);
    await recordActivity(uid, {
      workspace: "skills",
      action: "created_project",
      entityId: id,
      entityTitle: title,
      summary: `Saved ${runtimeType} project (${files.length} file${files.length > 1 ? "s" : ""}).`,
      href: `/skills/studio?project=${id}`,
    });

    const saved = await ref.get();
    return res.status(201).json({ project: serializeSkillProject(saved, files) });
  }

  // update_files
  const projectId = clipInline(body?.projectId, 120);
  if (!isSafeId(projectId)) {
    return res.status(400).json({ error: "Invalid projectId." });
  }
  const ref = root.collection("skillProjects").doc(projectId);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.uid !== uid) {
    return res.status(404).json({ error: "Project not found." });
  }

  await ref.update({
    title,
    description,
    entryFile,
    fileCount: files.length,
    totalBytes,
    isPublicPortfolio: Boolean(snap.data()?.isPublicPortfolio),
    updatedAt: serverTs(),
  });
  await writeProjectFiles(ref, uid, files);

  const updated = await ref.get();
  return res.status(200).json({ project: serializeSkillProject(updated, files) });
}

module.exports = {
  MAX_FREE_PROJECTS,
  sanitizeFiles,
  serializeSkillProject,
  handleSkillsProjectsGet,
  handleSkillsProjectsPost,
};
