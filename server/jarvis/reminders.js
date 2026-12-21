/**
 * JARVIS Contextual Reminder Engine
 *
 * Supports: one_time, recurring, deadline, project_inactivity, commitment,
 * calendar, and follow_up reminders.
 *
 * Anti-spam intelligence before creating or delivering any reminder:
 *   1. Already communicated (dedupeKey + cooldown)?
 *   2. Related task/milestone already completed?
 *   3. Deadline changed (supersede stale reminder)?
 *   4. User dismissed or snoozed it?
 *   5. Quiet hours respected?
 *   6. Prefer in-chat contextual delivery over external email spam.
 */

const crypto = require("crypto");
const { userRoot, serverTs, isSafeId, clip, clipInline, toIso, newId } = require("../workspace/common");

function ts(db, nowMs = Date.now()) {
  return db ? new Date(nowMs).toISOString() : serverTs();
}

const REMINDER_TYPES = new Set([
  "one_time",
  "recurring",
  "deadline",
  "project_inactivity",
  "commitment",
  "calendar",
  "follow_up",
]);

const DEFAULT_COOLDOWN_MS = 24 * 3600_000;

function computeDedupeKey({ type, entityId = "", title = "", dueDate = "" }) {
  const raw = `${type || "one_time"}:${entityId || ""}:${String(title || "").toLowerCase().trim()}:${dueDate || ""}`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 20);
}

function isQuietHourNow(nowMs = Date.now(), timezone = "UTC", quietStart = 22, quietEnd = 8) {
  let hour = new Date(nowMs).getUTCHours();
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "UTC",
      hour: "numeric",
      hour12: false,
    }).formatToParts(new Date(nowMs));
    const h = Number(parts.find((p) => p.type === "hour")?.value);
    if (Number.isFinite(h)) hour = h === 24 ? 0 : h;
  } catch {}
  if (quietStart === quietEnd) return false;
  return quietStart < quietEnd ? hour >= quietStart && hour < quietEnd : hour >= quietStart || hour < quietEnd;
}

/**
 * Creates a reminder with anti-spam deduplication and completion checks.
 */
async function createReminder(
  uid,
  {
    type = "one_time",
    title,
    reason = "",
    entityType = null,
    entityId = null,
    dueAt = null,
    recurrenceRule = null,
    channel = "in_chat",
    priority = "medium",
    cooldownHours = 24,
    entityCompleted = false,
    db = null,
    nowMs = Date.now(),
  } = {}
) {
  const cleanTitle = clipInline(title || "", 180);
  if (!cleanTitle) {
    throw Object.assign(new Error("Reminder title is required."), { statusCode: 400 });
  }
  if (entityCompleted) {
    return { created: false, skipped: true, reason: "entity_already_completed" };
  }

  const cleanType = REMINDER_TYPES.has(type) ? type : "one_time";
  const dueDateKey = dueAt ? String(dueAt).slice(0, 10) : "";
  const dedupeKey = computeDedupeKey({ type: cleanType, entityId, title: cleanTitle, dueDate: dueDateKey });

  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  const existingSnap = await root
    .collection("jarvisReminders")
    .where("dedupeKey", "==", dedupeKey)
    .limit(5)
    .get()
    .catch(() => ({ docs: [] }));

  for (const d of existingSnap.docs || []) {
    const prev = d.data ? d.data() : d;
    if (prev.status === "dismissed" || prev.status === "completed") {
      return { created: false, skipped: true, reason: `previously_${prev.status}`, existingId: d.id };
    }
    if (prev.status === "pending") {
      return { created: false, skipped: true, reason: "duplicate_pending_reminder", existingId: d.id };
    }
    if (prev.cooldownUntil && Date.parse(prev.cooldownUntil) > nowMs) {
      return { created: false, skipped: true, reason: "cooldown_active", existingId: d.id };
    }
  }

  const id = newId("jrem");
  const cooldownUntil = new Date(nowMs + Math.max(1, Number(cooldownHours) || 24) * 3600_000).toISOString();
  const doc = {
    id,
    uid,
    type: cleanType,
    title: cleanTitle,
    reason: clip(reason || "", 400),
    dedupeKey,
    entityType: entityType ? clipInline(entityType, 40) : null,
    entityId: entityId && isSafeId(entityId) ? entityId : null,
    dueAt: dueAt ? clipInline(String(dueAt), 40) : null,
    recurrenceRule: recurrenceRule ? clipInline(String(recurrenceRule), 40) : null,
    channel: ["in_chat", "email", "both"].includes(channel) ? channel : "in_chat",
    priority: ["low", "medium", "high"].includes(priority) ? priority : "medium",
    status: "pending",
    cooldownUntil,
    lastSentAt: null,
    snoozedUntil: null,
    createdAt: ts(db, nowMs),
    updatedAt: ts(db, nowMs),
  };

  await root.collection("jarvisReminders").doc(id).set(doc);
  return {
    created: true,
    skipped: false,
    reminder: { ...doc, createdAt: new Date(nowMs).toISOString(), updatedAt: new Date(nowMs).toISOString() },
  };
}

/**
 * Cancels/completes pending reminders linked to an entity (e.g., when a task finishes
 * or a deadline changes).
 */
async function resolveRemindersForEntity(uid, entityId, { status = "completed", db = null } = {}) {
  if (!entityId || !isSafeId(entityId)) return { updated: 0 };
  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  const snap = await root
    .collection("jarvisReminders")
    .where("entityId", "==", entityId)
    .where("status", "==", "pending")
    .limit(25)
    .get()
    .catch(() => ({ docs: [] }));

  let updated = 0;
  for (const d of snap.docs || []) {
    await root.collection("jarvisReminders").doc(d.id).set(
      { status, updatedAt: ts(db) },
      { merge: true }
    );
    updated += 1;
  }
  return { updated };
}

/**
 * Evaluates which pending reminders are due and appropriate to surface right now.
 */
async function getDueContextualReminders(
  uid,
  { nowMs = Date.now(), timezone = "UTC", quietHoursStart = 22, quietHoursEnd = 8, maxItems = 3, db = null } = {}
) {
  if (isQuietHourNow(nowMs, timezone, quietHoursStart, quietHoursEnd)) {
    return { reminders: [], suppressedReason: "quiet_hours" };
  }
  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  const snap = await root
    .collection("jarvisReminders")
    .where("status", "==", "pending")
    .limit(30)
    .get()
    .catch(() => ({ docs: [] }));

  const due = [];
  for (const d of snap.docs || []) {
    const r = d.data ? d.data() : d;
    if (r.snoozedUntil && Date.parse(r.snoozedUntil) > nowMs) continue;
    if (r.dueAt && Date.parse(r.dueAt) > nowMs) continue;
    due.push({
      id: d.id,
      ...r,
      createdAt: toIso(r.createdAt),
      updatedAt: toIso(r.updatedAt),
    });
  }

  const priorityRank = { high: 3, medium: 2, low: 1 };
  due.sort((a, b) => (priorityRank[b.priority] || 1) - (priorityRank[a.priority] || 1));

  return { reminders: due.slice(0, maxItems), suppressedReason: null };
}

async function listReminders(uid, { status = "pending", limit = 30, db = null } = {}) {
  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  const snap = await root.collection("jarvisReminders").limit(60).get().catch(() => ({ docs: [] }));
  let items = snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    createdAt: toIso(d.data()?.createdAt),
    updatedAt: toIso(d.data()?.updatedAt),
  }));
  if (status && status !== "all") {
    items = items.filter((r) => r.status === status);
  }
  return { reminders: items.slice(0, limit) };
}

async function updateReminderStatus(uid, reminderId, { status, snoozeHours = 0, db = null } = {}) {
  if (!isSafeId(reminderId)) {
    throw Object.assign(new Error("Invalid reminderId."), { statusCode: 400 });
  }
  const allowed = new Set(["pending", "delivered", "snoozed", "dismissed", "completed"]);
  if (!allowed.has(status)) {
    throw Object.assign(new Error("Invalid reminder status."), { statusCode: 400 });
  }
  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  const ref = root.collection("jarvisReminders").doc(reminderId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw Object.assign(new Error("Reminder not found."), { statusCode: 404 });
  }
  const patch = { status, updatedAt: ts(db) };
  if (status === "snoozed" && snoozeHours > 0) {
    patch.snoozedUntil = new Date(Date.now() + Math.min(720, snoozeHours) * 3600_000).toISOString();
  }
  if (status === "delivered") {
    patch.lastSentAt = new Date().toISOString();
    patch.cooldownUntil = new Date(Date.now() + DEFAULT_COOLDOWN_MS).toISOString();
  }
  await ref.set(patch, { merge: true });
  return { id: reminderId, status, ...(patch.snoozedUntil ? { snoozedUntil: patch.snoozedUntil } : {}) };
}

module.exports = {
  REMINDER_TYPES,
  computeDedupeKey,
  isQuietHourNow,
  createReminder,
  resolveRemindersForEntity,
  getDueContextualReminders,
  listReminders,
  updateReminderStatus,
};
