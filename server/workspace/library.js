const {
  userRoot,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  cleanStringArray,
  safeHttpsUrl,
  toIso,
  newId,
  recordActivity,
  getVerifiedEntitlement,
  adminSdk,
} = require("./common");

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per resource
const MAX_TEXT_CHARS = 350_000; // Safe within Firestore 1 MB document ceiling
const QUOTA_FREE_BYTES = 10 * 1024 * 1024; // 10 MB Free Library storage allowance
const QUOTA_PRO_BYTES = 50 * 1024 * 1024; // 50 MB Pro Library storage allowance

const ALLOWED_RESOURCE_TYPES = new Set([
  "research_document",
  "uploaded_file",
  "research_note",
  "generated_report",
  "saved_reference",
  "document",
]);

const ALLOWED_MIME_PREFIXES = [
  "text/",
  "application/pdf",
  "application/json",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
  "image/webp",
];

function normalizeMime(mimeType, fileName) {
  const m = String(mimeType || "").toLowerCase().trim();
  const ext = String(fileName || "").split(".").pop()?.toLowerCase() || "";
  if (ext === "csv" && (!m || m === "application/vnd.ms-excel" || m === "application/octet-stream")) {
    return "text/csv";
  }
  if ((ext === "md" || ext === "markdown") && (!m || m === "application/octet-stream")) {
    return "text/markdown";
  }
  if (ext === "txt" && (!m || m === "application/octet-stream")) {
    return "text/plain";
  }
  if (ext === "json" && (!m || m === "application/octet-stream")) {
    return "application/json";
  }
  return m || "text/plain";
}

function isAllowedMime(mimeType) {
  const m = String(mimeType || "text/plain").toLowerCase().trim();
  return ALLOWED_MIME_PREFIXES.some((prefix) =>
    prefix.endsWith("/") ? m.startsWith(prefix) : m === prefix
  );
}

function serializeResource(docSnap, includeFullContent = false) {
  const data = docSnap.data ? docSnap.data() : docSnap;
  const textContent = typeof data.textContent === "string" ? data.textContent : "";
  return {
    id: data.id || docSnap.id,
    uid: data.uid,
    schemaVersion: data.schemaVersion || 1,
    title: data.title || "Untitled resource",
    resourceType: data.resourceType || "document",
    mimeType: data.mimeType || "text/plain",
    fileName: data.fileName || null,
    sizeBytes: Number(data.sizeBytes) || 0,
    storagePath: data.storagePath || null,
    externalUrl: data.externalUrl || null,
    textContent: includeFullContent ? textContent : textContent.slice(0, 600),
    summary: data.summary || textContent.slice(0, 240),
    tags: Array.isArray(data.tags) ? data.tags : [],
    folder: data.folder || "General",
    originWorkspace: data.originWorkspace || "library",
    originEntityId: data.originEntityId || null,
    linkedProjectRefs: Array.isArray(data.linkedProjectRefs) ? data.linkedProjectRefs : [],
    visibility: "private",
    archived: data.archived === true,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

async function computeQuota(uid, decoded) {
  const [entitlement, snap] = await Promise.all([
    getVerifiedEntitlement(uid, decoded).catch(() => ({ plan: "free" })),
    userRoot(uid).collection("libraryResources").select("sizeBytes").get(),
  ]);
  let usedBytes = 0;
  snap.forEach((doc) => {
    const rawSize = Number(doc.data()?.sizeBytes) || 0;
    if (rawSize > 0) usedBytes += rawSize;
  });
  const limitBytes = entitlement?.plan === "pro" ? QUOTA_PRO_BYTES : QUOTA_FREE_BYTES;
  return { usedBytes, limitBytes, plan: entitlement?.plan || "free", count: snap.size };
}

/**
 * Helper used by Research, Planning, and Chat to register or sync a document/note
 * in the central Library without duplicating binary files.
 */
async function upsertLibraryLink(uid, payload) {
  const col = userRoot(uid).collection("libraryResources");
  const existingId = isSafeId(payload.id) ? payload.id : null;
  const id = existingId || newId("lib");
  const ref = col.doc(id);
  const existingSnap = await ref.get();

  const textContent = clip(payload.textContent || "", MAX_TEXT_CHARS);
  const sizeBytes = Math.min(
    MAX_FILE_BYTES,
    Math.max(0, Number(payload.sizeBytes) || Buffer.byteLength(textContent, "utf8"))
  );

  const baseData = {
    id,
    uid,
    schemaVersion: 1,
    title: clipInline(payload.title || "Untitled resource", 300) || "Untitled resource",
    resourceType: ALLOWED_RESOURCE_TYPES.has(payload.resourceType)
      ? payload.resourceType
      : "document",
    mimeType: isAllowedMime(payload.mimeType) ? String(payload.mimeType).slice(0, 120) : "text/plain",
    fileName: payload.fileName ? clipInline(payload.fileName, 200) : null,
    sizeBytes,
    storagePath: payload.storagePath ? clipInline(payload.storagePath, 400) : null,
    externalUrl: safeHttpsUrl(payload.externalUrl),
    textContent,
    summary: clipInline(payload.summary || textContent.slice(0, 260), 320),
    tags: cleanStringArray(payload.tags, { maxItems: 12, maxLen: 48 }),
    folder: clipInline(payload.folder || "General", 80) || "General",
    originWorkspace: payload.originWorkspace || "library",
    originEntityId: payload.originEntityId ? clipInline(payload.originEntityId, 120) : null,
    linkedProjectRefs: Array.isArray(payload.linkedProjectRefs)
      ? payload.linkedProjectRefs.slice(0, 30)
      : existingSnap.exists && Array.isArray(existingSnap.data()?.linkedProjectRefs)
      ? existingSnap.data().linkedProjectRefs
      : [],
    visibility: "private",
    archived: Boolean(payload.archived),
    updatedAt: serverTs(),
  };

  if (!existingSnap.exists) {
    baseData.createdAt = serverTs();
  }

  await ref.set(baseData, { merge: true });
  const fresh = await ref.get();
  return serializeResource(fresh, true);
}

async function handleLibraryGet(req, res, decoded) {
  const uid = decoded.uid;
  const id = req.query?.id ? String(req.query.id).trim() : "";

  if (id) {
    if (!isSafeId(id)) return res.status(400).json({ error: "Invalid resource id." });
    const snap = await userRoot(uid).collection("libraryResources").doc(id).get();
    if (!snap.exists) return res.status(404).json({ error: "Resource not found." });
    return res.status(200).json({ resource: serializeResource(snap, true) });
  }

  const limitNum = Math.min(100, Math.max(1, Number(req.query?.limit) || 40));
  const resourceType = req.query?.type ? String(req.query.type).trim() : "";
  const folder = req.query?.folder ? String(req.query.folder).trim() : "";
  const search = req.query?.q ? String(req.query.q).trim().toLowerCase() : "";
  const includeArchived = req.query?.archived === "true";

  const [snap, quota] = await Promise.all([
    userRoot(uid)
      .collection("libraryResources")
      .orderBy("updatedAt", "desc")
      .limit(150)
      .get(),
    computeQuota(uid, decoded),
  ]);

  let items = snap.docs.map((d) => serializeResource(d, false));
  if (!includeArchived) {
    items = items.filter((item) => !item.archived);
  }
  if (resourceType && ALLOWED_RESOURCE_TYPES.has(resourceType)) {
    items = items.filter((item) => item.resourceType === resourceType);
  }
  if (folder && folder !== "All") {
    items = items.filter((item) => item.folder.toLowerCase() === folder.toLowerCase());
  }
  if (search) {
    items = items.filter(
      (item) =>
        item.title.toLowerCase().includes(search) ||
        item.summary.toLowerCase().includes(search) ||
        item.tags.some((t) => t.toLowerCase().includes(search)) ||
        (item.fileName && item.fileName.toLowerCase().includes(search))
    );
  }

  return res.status(200).json({
    resources: items.slice(0, limitNum),
    totalMatched: items.length,
    quota,
  });
}

async function handleLibraryPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const action = clipInline(body?.action, 40);
  const col = userRoot(uid).collection("libraryResources");

  if (action === "create_resource") {
    const title = clipInline(body.title, 300);
    if (!title) return res.status(400).json({ error: "Resource title is required." });

    const mimeType = normalizeMime(body.mimeType, body.fileName || title);
    if (!isAllowedMime(mimeType)) {
      return res.status(400).json({
        error: "Unsupported file type. Supported: PDF, text, Markdown, CSV, JSON, DOCX, and images.",
      });
    }

    const sizeBytes = Number(body.sizeBytes) || Buffer.byteLength(String(body.textContent || ""), "utf8");
    if (sizeBytes < 0 || sizeBytes > MAX_FILE_BYTES) {
      return res.status(400).json({
        error: "File exceeds the 10 MB per-resource upload limit.",
      });
    }

    const entitlement = await getVerifiedEntitlement(uid, decoded).catch(() => ({ plan: "free" }));
    const limitBytes = entitlement?.plan === "pro" ? QUOTA_PRO_BYTES : QUOTA_FREE_BYTES;

    let storagePath = body.storagePath ? clipInline(body.storagePath, 400) : null;
    if (storagePath && !storagePath.startsWith(`users/${uid}/library/`)) {
      return res.status(403).json({ error: "Invalid storage path ownership." });
    }

    // Transactional quota check prevents concurrent uploads from exceeding 10 MB Free / 50 MB Pro
    const db = userRoot(uid).firestore;
    const textContent = clip(body.textContent || "", MAX_TEXT_CHARS);
    const id = newId("lib");
    const docRef = col.doc(id);

    try {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(col.select("sizeBytes"));
        let usedBytes = 0;
        snap.forEach((d) => {
          const raw = Number(d.data()?.sizeBytes) || 0;
          if (raw > 0) usedBytes += raw;
        });
        if (usedBytes + sizeBytes > limitBytes) {
          const err = new Error(
            `Library storage limit reached (${Math.round(limitBytes / (1024 * 1024))} MB). Delete unused files or upgrade to Pro.`
          );
          err.status = 413;
          throw err;
        }
        tx.set(docRef, {
          id,
          uid,
          schemaVersion: 1,
          title,
          resourceType: ALLOWED_RESOURCE_TYPES.has(body.resourceType) ? body.resourceType : "uploaded_file",
          mimeType,
          fileName: body.fileName ? clipInline(body.fileName, 200) : null,
          sizeBytes,
          storagePath,
          externalUrl: safeHttpsUrl(body.externalUrl),
          textContent,
          summary: clipInline(body.summary || textContent.slice(0, 260), 320),
          tags: cleanStringArray(body.tags, { maxItems: 12, maxLen: 48 }),
          folder: clipInline(body.folder || "General", 80) || "General",
          originWorkspace: "library",
          originEntityId: null,
          linkedProjectRefs: [],
          visibility: "private",
          archived: false,
          createdAt: serverTs(),
          updatedAt: serverTs(),
        });
      });
    } catch (txErr) {
      if (txErr?.status === 413) {
        return res.status(413).json({ error: txErr.message });
      }
      throw txErr;
    }

    const fresh = await docRef.get();
    const resource = serializeResource(fresh, true);

    await recordActivity(uid, {
      workspace: "library",
      action: "added_resource",
      entityId: resource.id,
      entityTitle: resource.title,
      summary: `Saved ${resource.resourceType.replace(/_/g, " ")} to Library`,
      href: `/library?id=${resource.id}`,
    });

    return res.status(201).json({ resource });
  }

  if (action === "update_resource") {
    const id = String(body.id || "").trim();
    if (!isSafeId(id)) return res.status(400).json({ error: "Invalid resource id." });
    const ref = col.doc(id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: "Resource not found." });

    const updates = { updatedAt: serverTs() };
    if (typeof body.title === "string" && body.title.trim()) {
      updates.title = clipInline(body.title, 300);
    }
    if (typeof body.textContent === "string") {
      const nextText = clip(body.textContent, MAX_TEXT_CHARS);
      const oldBytes = Number(snap.data()?.sizeBytes) || Buffer.byteLength(String(snap.data()?.textContent || ""), "utf8");
      const newBytes = snap.data()?.storagePath ? oldBytes : Buffer.byteLength(nextText, "utf8");
      if (newBytes > oldBytes) {
        const quota = await computeQuota(uid, decoded);
        if (quota.usedBytes - oldBytes + newBytes > quota.limitBytes) {
          return res.status(413).json({
            error: `Library storage limit reached (${Math.round(quota.limitBytes / (1024 * 1024))} MB). Delete unused files or upgrade to Pro.`,
          });
        }
      }
      updates.textContent = nextText;
      if (!snap.data()?.storagePath) updates.sizeBytes = newBytes;
      if (!body.summary) updates.summary = clipInline(updates.textContent.slice(0, 260), 320);
    }
    if (typeof body.summary === "string") {
      updates.summary = clipInline(body.summary, 320);
    }
    if (Array.isArray(body.tags)) {
      updates.tags = cleanStringArray(body.tags, { maxItems: 12, maxLen: 48 });
    }
    if (typeof body.folder === "string" && body.folder.trim()) {
      updates.folder = clipInline(body.folder, 80);
    }
    if (typeof body.archived === "boolean") {
      updates.archived = body.archived;
    }

    await ref.update(updates);
    const fresh = await ref.get();
    return res.status(200).json({ resource: serializeResource(fresh, true) });
  }

  if (action === "link_to_project") {
    const id = String(body.id || "").trim();
    const workspace = body.workspace;
    const projectId = String(body.projectId || "").trim();
    const projectName = clipInline(body.projectName || "Project", 200);
    if (!isSafeId(id) || !isSafeId(projectId)) {
      return res.status(400).json({ error: "Invalid resource or project id." });
    }
    if (!["research", "planning", "chat"].includes(workspace)) {
      return res.status(400).json({ error: "Invalid target workspace." });
    }

    const ref = col.doc(id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: "Resource not found." });
    const data = snap.data();

    const refs = Array.isArray(data.linkedProjectRefs) ? [...data.linkedProjectRefs] : [];
    if (!refs.some((r) => r.workspace === workspace && r.projectId === projectId)) {
      refs.push({ workspace, projectId, projectName });
    }
    await ref.update({ linkedProjectRefs: refs.slice(0, 30), updatedAt: serverTs() });

    // If linking to a Research project, add a source reference WITHOUT duplicating the file
    if (workspace === "research") {
      const projRef = userRoot(uid).collection("researchProjects").doc(projectId);
      const projSnap = await projRef.get();
      if (projSnap.exists) {
        const sourceId = `lib_${id}`;
        await projRef.collection("sources").doc(sourceId).set(
          {
            id: sourceId,
            uid,
            title: data.title || "Linked Library Resource",
            type: data.resourceType === "saved_reference" ? "reference" : "upload",
            url: data.externalUrl || null,
            authors: null,
            publication: `Library (${data.folder || "General"})`,
            publishedAt: null,
            doi: null,
            snippet: clipInline(data.summary || data.textContent || "", 380),
            contentExtract: clip(data.textContent || "", 12000),
            libraryResourceId: id,
            credibility: "user_uploaded",
            tags: Array.isArray(data.tags) ? data.tags : [],
            createdAt: serverTs(),
            updatedAt: serverTs(),
          },
          { merge: true }
        );
        const countSnap = await projRef.collection("sources").count().get();
        await projRef.update({
          sourceCount: countSnap.data().count,
          updatedAt: serverTs(),
        });
      }
    }

    const fresh = await ref.get();
    return res.status(200).json({ resource: serializeResource(fresh, true) });
  }

  if (action === "delete_resource") {
    const id = String(body.id || "").trim();
    if (!isSafeId(id)) return res.status(400).json({ error: "Invalid resource id." });
    const ref = col.doc(id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: "Resource not found." });

    const data = snap.data();
    if (data?.storagePath && String(data.storagePath).startsWith(`users/${uid}/library/`)) {
      try {
        const bucket = adminSdk().storage().bucket();
        await bucket.file(data.storagePath).delete({ ignoreNotFound: true });
      } catch (err) {
        console.warn("[library] storage cleanup skipped:", err?.message || err);
      }
    }

    await ref.delete();
    return res.status(200).json({ ok: true, deleted: id });
  }

  return res.status(400).json({ error: "Unknown library action." });
}

module.exports = {
  handleLibraryGet,
  handleLibraryPost,
  upsertLibraryLink,
  serializeResource,
  MAX_FILE_BYTES,
};
