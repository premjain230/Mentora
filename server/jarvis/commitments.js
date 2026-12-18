/**
 * JARVIS Commitment Tracker
 *
 * Tracks promises, responsibilities, waiting-on-someone items, and pending actions
 * in users/{uid}/jarvisCommitments, linked to existing Plans & Messages.
 * Never auto-sends external messages and never adds Gmail functionality.
 */

const {
  userRoot,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  toIso,
  newId,
} = require("../workspace/common");

const COMMITMENT_STATUSES = new Set([
  "promised",
  "waiting_for",
  "waiting_on_someone",
  "needs_follow_up",
  "completed",
  "requires_attention",
]);

async function createCommitment(
  uid,
  {
    title,
    status = "promised",
    context = "",
    counterparty = null,
    dueAt = null,
    relatedProjectId = null,
    href = null,
    priority = "medium",
    confirmed = true,
  } = {}
) {
  const cleanTitle = clipInline(title || "", 200);
  if (!cleanTitle) {
    throw Object.assign(new Error("Commitment title is required."), { statusCode: 400 });
  }
  const cleanStatus = COMMITMENT_STATUSES.has(status) ? status : "promised";
  const id = newId("jcom");

  const doc = {
    id,
    uid,
    title: cleanTitle,
    status: cleanStatus,
    context: clip(context || "", 500),
    counterparty: counterparty ? clipInline(counterparty, 120) : null,
    dueAt: dueAt ? clipInline(dueAt, 40) : null,
    relatedProjectId: isSafeId(relatedProjectId) ? relatedProjectId : null,
    href: href ? clipInline(href, 200) : relatedProjectId ? `/plan/${relatedProjectId}` : "/jarvis",
    priority: ["low", "medium", "high"].includes(priority) ? priority : "medium",
    confirmed: Boolean(confirmed),
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };

  await userRoot(uid).collection("jarvisCommitments").doc(id).set(doc);
  return { ...doc, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
}

async function listCommitments(uid, { status = null, includeCompleted = false, limit = 30 } = {}) {
  const snap = await userRoot(uid)
    .collection("jarvisCommitments")
    .orderBy("updatedAt", "desc")
    .limit(60)
    .get()
    .catch(() => ({ docs: [] }));

  let items = snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    createdAt: toIso(d.data()?.createdAt),
    updatedAt: toIso(d.data()?.updatedAt),
  }));

  if (status && COMMITMENT_STATUSES.has(status)) {
    items = items.filter((i) => i.status === status);
  } else if (!includeCompleted) {
    items = items.filter((i) => i.status !== "completed");
  }

  return { commitments: items.slice(0, limit) };
}

async function updateCommitmentStatus(uid, commitmentId, status) {
  if (!isSafeId(commitmentId)) {
    throw Object.assign(new Error("Invalid commitmentId."), { statusCode: 400 });
  }
  if (!COMMITMENT_STATUSES.has(status)) {
    throw Object.assign(new Error("Invalid commitment status."), { statusCode: 400 });
  }
  const ref = userRoot(uid).collection("jarvisCommitments").doc(commitmentId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw Object.assign(new Error("Commitment not found."), { statusCode: 404 });
  }
  await ref.set({ status, updatedAt: serverTs() }, { merge: true });
  return { id: commitmentId, status };
}

module.exports = {
  COMMITMENT_STATUSES,
  createCommitment,
  listCommitments,
  updateCommitmentStatus,
};
