/**
 * JARVIS Event Outbox & Deterministic Background Dispatcher
 *
 * Supported events:
 *   task_created, task_completed, task_overdue, deadline_changed,
 *   project_inactive, milestone_completed, calendar_conflict_detected,
 *   email_received, commitment_detected, plan_updated
 *
 * Principles:
 *   - Emit idempotent events into users/{uid}/jarvisEvents (dedupeKey).
 *   - Handle simple cascades deterministically (zero LLM tokens).
 *   - Retry transient failures up to maxAttempts with exponential backoff.
 *   - Respect Vercel time-budget guards during cron draining.
 */

const crypto = require("crypto");
const { userRoot, serverTs, isSafeId, clipInline, toIso, newId } = require("../workspace/common");
const { resolveRemindersForEntity, createReminder } = require("./reminders");

function ts(db, nowMs = Date.now()) {
  return db ? new Date(nowMs).toISOString() : serverTs();
}

const SUPPORTED_EVENTS = new Set([
  "task_created",
  "task_completed",
  "task_overdue",
  "deadline_changed",
  "project_inactive",
  "milestone_completed",
  "calendar_conflict_detected",
  "email_received",
  "commitment_detected",
  "plan_updated",
]);

const MAX_ATTEMPTS = 3;

function eventDedupeKey(eventType, entityId = "", discriminator = "") {
  const raw = `${eventType}:${entityId}:${discriminator}`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 20);
}

async function emitDomainEvent(
  uid,
  {
    eventType,
    entityType = "plan",
    entityId = null,
    payload = {},
    discriminator = "",
    db = null,
    nowMs = Date.now(),
  } = {}
) {
  if (!SUPPORTED_EVENTS.has(eventType)) {
    throw Object.assign(new Error(`Unsupported eventType: ${eventType}`), { statusCode: 400 });
  }
  const dedupeKey = eventDedupeKey(eventType, entityId || "", discriminator || String(payload?.dueAt || payload?.targetDate || ""));
  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  const existing = await root
    .collection("jarvisEvents")
    .where("dedupeKey", "==", dedupeKey)
    .limit(1)
    .get()
    .catch(() => ({ docs: [] }));

  if ((existing.docs || []).length > 0) {
    return { emitted: false, duplicate: true, eventId: existing.docs[0].id };
  }

  const id = newId("jevt");
  const doc = {
    id,
    uid,
    eventType,
    entityType: clipInline(entityType || "plan", 40),
    entityId: entityId && isSafeId(entityId) ? entityId : null,
    payload: payload && typeof payload === "object" ? payload : {},
    dedupeKey,
    status: "pending",
    attempts: 0,
    nextRetryAt: new Date(nowMs).toISOString(),
    error: null,
    createdAt: ts(db, nowMs),
    updatedAt: ts(db, nowMs),
  };

  await root.collection("jarvisEvents").doc(id).set(doc);
  return { emitted: true, duplicate: false, eventId: id, event: doc };
}

/**
 * Deterministic event processor (zero LLM cost for standard cascades).
 */
async function handleSingleEvent(uid, event, { db = null, customHandlers = {}, nowMs = Date.now() } = {}) {
  const { eventType, entityId, payload = {} } = event;

  if (typeof customHandlers[eventType] === "function") {
    return customHandlers[eventType](uid, event, { db, nowMs });
  }

  if (eventType === "task_completed" || eventType === "milestone_completed") {
    const resolved = entityId ? await resolveRemindersForEntity(uid, entityId, { status: "completed", db }) : { updated: 0 };
    return {
      handled: true,
      action: "resolved_reminders_on_completion",
      remindersResolved: resolved.updated,
      nextMilestoneReady: Boolean(payload.nextMilestoneTitle),
    };
  }

  if (eventType === "deadline_changed") {
    // Supersede stale pending reminders for the old deadline
    const resolved = entityId ? await resolveRemindersForEntity(uid, entityId, { status: "dismissed", db }) : { updated: 0 };
    let newRem = null;
    if (payload.newDueDate && payload.title) {
      newRem = await createReminder(uid, {
        type: "deadline",
        title: `Updated deadline: ${payload.title}`,
        reason: `Deadline moved to ${payload.newDueDate}.`,
        entityType: event.entityType,
        entityId,
        dueAt: payload.newDueDate,
        channel: "in_chat",
        db,
        nowMs,
      });
    }
    return {
      handled: true,
      action: "rescheduled_deadline_reminders",
      staleSuperseded: resolved.updated,
      newReminderCreated: Boolean(newRem?.created),
    };
  }

  if (eventType === "project_inactive") {
    const res = await createReminder(uid, {
      type: "project_inactivity",
      title: `Check in on ${payload.title || "your active project"}`,
      reason: `No activity for ${payload.daysSinceUpdate || 7} days.`,
      entityType: event.entityType || "plan",
      entityId,
      channel: "in_chat",
      cooldownHours: 72,
      db,
      nowMs,
    });
    return { handled: true, action: "inactivity_reminder", created: Boolean(res.created), skippedReason: res.reason || null };
  }

  if (eventType === "commitment_detected") {
    const res = await createReminder(uid, {
      type: "commitment",
      title: payload.title || "Upcoming commitment",
      reason: payload.context || "Detected from your conversation.",
      entityType: "commitment",
      entityId,
      dueAt: payload.dueAt || null,
      channel: "in_chat",
      db,
      nowMs,
    });
    return { handled: true, action: "commitment_reminder", created: Boolean(res.created), skippedReason: res.reason || null };
  }

  if (eventType === "calendar_conflict_detected") {
    const res = await createReminder(uid, {
      type: "calendar",
      title: `Schedule conflict: ${payload.title || "Project deadline"}`,
      reason: payload.conflictReason || "Calendar event overlaps with a deadline.",
      entityType: event.entityType || "plan",
      entityId,
      priority: "high",
      channel: "in_chat",
      db,
      nowMs,
    });
    return { handled: true, action: "conflict_alert", created: Boolean(res.created) };
  }

  return { handled: true, action: "acknowledged", eventType };
}

/**
 * Drains pending events for a user with retry backoff and a time-budget guard.
 */
async function drainPendingEvents(
  uid,
  { limit = 15, timeBudgetMs = 8000, db = null, customHandlers = {}, nowMs = Date.now() } = {}
) {
  const startMs = Date.now();
  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  const snap = await root
    .collection("jarvisEvents")
    .where("status", "==", "pending")
    .limit(Math.min(30, limit))
    .get()
    .catch(() => ({ docs: [] }));

  const stats = { processed: 0, succeeded: 0, retried: 0, failed: 0, skippedBackoff: 0 };

  for (const d of snap.docs || []) {
    if (Date.now() - startMs >= timeBudgetMs) break;
    const ev = { id: d.id, ...(d.data ? d.data() : d) };
    if (ev.nextRetryAt && Date.parse(ev.nextRetryAt) > nowMs) {
      stats.skippedBackoff += 1;
      continue;
    }

    stats.processed += 1;
    const nextAttempts = (Number(ev.attempts) || 0) + 1;
    const ref = root.collection("jarvisEvents").doc(ev.id);

    try {
      const result = await handleSingleEvent(uid, ev, { db, customHandlers, nowMs });
      await ref.set(
        {
          status: "done",
          attempts: nextAttempts,
          result,
          error: null,
          processedAt: new Date(nowMs).toISOString(),
          updatedAt: ts(db, nowMs),
        },
        { merge: true }
      );
      stats.succeeded += 1;
    } catch (err) {
      const errMsg = clipInline(err?.message || "Event handler failed", 240);
      if (nextAttempts >= MAX_ATTEMPTS) {
        await ref.set(
          { status: "failed", attempts: nextAttempts, error: errMsg, updatedAt: ts(db, nowMs) },
          { merge: true }
        );
        stats.failed += 1;
      } else {
        const backoffMs = Math.pow(2, nextAttempts) * 60_000;
        await ref.set(
          {
            status: "pending",
            attempts: nextAttempts,
            nextRetryAt: new Date(nowMs + backoffMs).toISOString(),
            error: errMsg,
            updatedAt: ts(db, nowMs),
          },
          { merge: true }
        );
        stats.retried += 1;
      }
    }
  }

  return stats;
}

module.exports = {
  SUPPORTED_EVENTS,
  MAX_ATTEMPTS,
  eventDedupeKey,
  emitDomainEvent,
  handleSingleEvent,
  drainPendingEvents,
};
