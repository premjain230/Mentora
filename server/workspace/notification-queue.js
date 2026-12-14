/**
 * Learning Allied — Smart Email Notification Queue & 10-Minute Cooldown Engine
 *
 * Enforces:
 * - Per-recipient 10-minute minimum cooldown for normal social notifications
 * - Atomic Firestore transactions & lease locks to prevent duplicate/concurrent digests
 * - Grouped multi-sender digests (never exposing private message content)
 * - Failure preservation (failed sends keep events queued for safe retry)
 * - Separate immediate policy for critical account/security emails
 */

const { firestore, serverTs, clipInline, newId } = require("./common");
const { dispatchBrevoEmail, buildEmailLayout, escapeHtml } = require("./email");

const APP_ORIGIN = "https://www.learningallied.world";
const DEFAULT_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes minimum

const SOCIAL_CATEGORIES = new Set([
  "direct_message",
  "friend_request",
  "friend_accepted",
  "workspace_invite",
  "workspace_activity",
  "project_collaboration",
]);

function normalizeEmailPreferences(raw) {
  const e = raw && typeof raw === "object" ? raw : {};
  const freq = ["10m", "1h", "daily"].includes(e.digestFrequency) ? e.digestFrequency : "10m";
  return {
    friendRequests: e.friendRequests !== false,
    newMessages: e.newMessages !== false,
    sharedSpace: e.sharedSpace !== false,
    projectActivity: e.projectActivity !== false,
    streakLost: e.streakLost !== false,
    workspaceInvites: e.workspaceInvites !== false,
    productUpdates: e.productUpdates !== false,
    disableNonEssential: e.disableNonEssential === true,
    digestFrequency: freq,
  };
}

function cooldownMsForPrefs(prefs) {
  if (prefs.digestFrequency === "daily") return 24 * 60 * 60 * 1000;
  if (prefs.digestFrequency === "1h") return 60 * 60 * 1000;
  return DEFAULT_COOLDOWN_MS;
}

function isCategoryEnabled(category, prefs) {
  if (prefs.disableNonEssential) return false;
  switch (category) {
    case "direct_message":
      return prefs.newMessages;
    case "friend_request":
    case "friend_accepted":
      return prefs.friendRequests;
    case "workspace_invite":
      return prefs.sharedSpace && prefs.workspaceInvites;
    case "workspace_activity":
      return prefs.sharedSpace;
    case "project_collaboration":
      return prefs.projectActivity;
    default:
      return true;
  }
}

function buildDigestContent(recipientName, events) {
  const dmEvents = events.filter((e) => e.category === "direct_message");
  const freqEvents = events.filter((e) => e.category === "friend_request");
  const acceptedEvents = events.filter((e) => e.category === "friend_accepted");
  const inviteEvents = events.filter((e) => e.category === "workspace_invite");
  const collabEvents = events.filter(
    (e) => e.category === "workspace_activity" || e.category === "project_collaboration"
  );

  const totalDmCount = dmEvents.reduce((sum, e) => sum + (Number(e.count) || 1), 0);
  const totalReqCount = freqEvents.length;

  // Group DMs by sender
  const dmBySender = new Map();
  for (const e of dmEvents) {
    const key = e.senderUid || e.senderName || "Friend";
    const prev = dmBySender.get(key) || { name: e.senderName || "A friend", count: 0 };
    prev.count += Number(e.count) || 1;
    dmBySender.set(key, prev);
  }

  // Subject line & CTA
  let subject = "New activity on Learning Allied";
  let ctaLabel = "Open Learning Allied";
  let ctaHref = `${APP_ORIGIN}/home`;

  if (totalDmCount > 0 && totalReqCount === 0 && inviteEvents.length === 0 && collabEvents.length === 0) {
    subject =
      totalDmCount === 1
        ? `You have 1 new message on Learning Allied`
        : `You have ${totalDmCount} new messages on Learning Allied.`;
    ctaLabel = "Open Messages";
    ctaHref = `${APP_ORIGIN}/messages`;
  } else if (totalReqCount > 0 && totalDmCount === 0 && inviteEvents.length === 0) {
    subject =
      totalReqCount === 1
        ? `You have a new friend request on Learning Allied`
        : `You have ${totalReqCount} new friend requests on Learning Allied.`;
    ctaLabel = "View Friend Requests";
    ctaHref = `${APP_ORIGIN}/friends?tab=requests`;
  } else if (inviteEvents.length > 0 && totalDmCount === 0 && totalReqCount === 0) {
    subject =
      inviteEvents.length === 1
        ? `${inviteEvents[0].senderName || "A friend"} invited you to a Shared Space`
        : `You have ${inviteEvents.length} new Shared Space invitations`;
    ctaLabel = "View Shared Spaces";
    ctaHref = `${APP_ORIGIN}/collab`;
  } else {
    const parts = [];
    if (totalDmCount > 0) parts.push(`${totalDmCount} message${totalDmCount === 1 ? "" : "s"}`);
    if (totalReqCount > 0) parts.push(`${totalReqCount} friend request${totalReqCount === 1 ? "" : "s"}`);
    if (inviteEvents.length > 0) parts.push(`${inviteEvents.length} space invite${inviteEvents.length === 1 ? "" : "s"}`);
    if (collabEvents.length > 0) parts.push(`${collabEvents.length} collaboration update${collabEvents.length === 1 ? "" : "s"}`);
    subject = `Learning Allied: ${parts.join(", ")}`;
    if (totalDmCount > 0) {
      ctaLabel = "Open Messages";
      ctaHref = `${APP_ORIGIN}/messages`;
    } else if (totalReqCount > 0) {
      ctaLabel = "View Friend Requests";
      ctaHref = `${APP_ORIGIN}/friends?tab=requests`;
    } else {
      ctaLabel = "Open Shared Spaces";
      ctaHref = `${APP_ORIGIN}/collab`;
    }
  }

  const htmlSections = [];
  const textLines = [`Hi ${recipientName},`, ""];

  if (totalDmCount > 0) {
    const listItems = Array.from(dmBySender.values())
      .map(
        (s) =>
          `<li style="margin-bottom:4px;"><strong>${escapeHtml(s.name)}</strong> sent you ${s.count} message${s.count === 1 ? "" : "s"}.</li>`
      )
      .join("");
    htmlSections.push(
      `<p style="margin:0 0 8px;">You have received <strong>${totalDmCount}</strong> new message${totalDmCount === 1 ? "" : "s"} on Learning Allied:</p>
       <ul style="margin:0 0 14px;padding-left:20px;">${listItems}</ul>`
    );
    textLines.push(`You have received ${totalDmCount} new message(s) on Learning Allied:`);
    for (const s of dmBySender.values()) {
      textLines.push(`- ${s.name} sent you ${s.count} message(s).`);
    }
    textLines.push("");
  }

  if (totalReqCount > 0) {
    const reqItems = freqEvents
      .map((e) => `<li style="margin-bottom:4px;"><strong>${escapeHtml(e.senderName || "A learner")}</strong></li>`)
      .join("");
    htmlSections.push(
      `<p style="margin:0 0 8px;">You have received <strong>${totalReqCount}</strong> new friend request${totalReqCount === 1 ? "" : "s"} from:</p>
       <ul style="margin:0 0 14px;padding-left:20px;">${reqItems}</ul>`
    );
    textLines.push(`You have received friend request(s) from:`);
    freqEvents.forEach((e) => textLines.push(`- ${e.senderName || "A learner"}`));
    textLines.push("");
  }

  if (acceptedEvents.length > 0) {
    const accItems = acceptedEvents
      .map((e) => `<li style="margin-bottom:4px;"><strong>${escapeHtml(e.senderName || "A learner")}</strong> accepted your friend request.</li>`)
      .join("");
    htmlSections.push(`<ul style="margin:0 0 14px;padding-left:20px;">${accItems}</ul>`);
    acceptedEvents.forEach((e) => textLines.push(`- ${e.senderName || "A learner"} accepted your friend request.`));
  }

  if (inviteEvents.length > 0) {
    const invItems = inviteEvents
      .map((e) => `<li style="margin-bottom:4px;">${escapeHtml(e.summary || `${e.senderName} invited you to a Shared Space`)}</li>`)
      .join("");
    htmlSections.push(
      `<p style="margin:0 0 8px;">Shared Space invitations:</p>
       <ul style="margin:0 0 14px;padding-left:20px;">${invItems}</ul>`
    );
    inviteEvents.forEach((e) => textLines.push(`- ${e.summary}`));
  }

  if (collabEvents.length > 0) {
    const cItems = collabEvents
      .slice(0, 8)
      .map((e) => `<li style="margin-bottom:4px;">${escapeHtml(e.summary || "Shared Space update")}</li>`)
      .join("");
    htmlSections.push(
      `<p style="margin:0 0 8px;">Shared Space &amp; project updates:</p>
       <ul style="margin:0 0 14px;padding-left:20px;">${cItems}</ul>`
    );
    collabEvents.slice(0, 8).forEach((e) => textLines.push(`- ${e.summary}`));
  }

  htmlSections.push(`<p style="margin:0;">Open Learning Allied to view and respond.</p>`);
  textLines.push(`Open Learning Allied to view and respond: ${ctaHref}`);

  const htmlContent = buildEmailLayout({
    title: subject,
    preheader: textLines[2] || subject,
    bodyHtml: `<p style="margin:0 0 12px;">Hi ${escapeHtml(recipientName)},</p>${htmlSections.join("")}`,
    ctaLabel,
    ctaHref,
  });

  return {
    subject,
    htmlContent,
    textContent: textLines.join("\n"),
  };
}

/**
 * Enqueues a social notification event for a recipient.
 * - Checks preferences
 * - Enforces dedupeKey
 * - If no active 10-minute cooldown: sends immediately and starts cooldown
 * - If cooldown active: queues event for combined digest at cooldown end
 */
async function enqueueNotificationEvent(
  recipientUid,
  { category, senderUid, senderName, summary, href, dedupeKey, count = 1 },
  opts = {}
) {
  if (!recipientUid || !SOCIAL_CATEGORIES.has(category)) {
    return { queued: false, sentImmediate: false, reason: "invalid_input" };
  }

  const db = opts.db || firestore();
  const now = typeof opts.nowMs === "number" ? opts.nowMs : Date.now();
  const senderFn = opts.sendEmail || dispatchBrevoEmail;
  const tsFn = opts.serverTimestamp || serverTs;

  const userSnap = await db.collection("users").doc(recipientUid).get().catch(() => null);
  if (!userSnap || !userSnap.exists) {
    return { queued: false, sentImmediate: false, reason: "missing_recipient" };
  }
  const userData = userSnap.data() || {};
  const email = typeof userData.email === "string" ? userData.email.trim().toLowerCase() : "";
  if (!email) {
    return { queued: false, sentImmediate: false, reason: "missing_email" };
  }

  const prefs = normalizeEmailPreferences(userData.emailPreferences);
  if (!isCategoryEnabled(category, prefs)) {
    return { queued: false, sentImmediate: false, reason: "opted_out" };
  }

  const cooldownMs = cooldownMsForPrefs(prefs);
  const qRef = db.collection("notification_email_queue").doc(recipientUid);
  const cleanDedupe = dedupeKey ? clipInline(dedupeKey, 140) : null;

  // Deduplicate unchanged events (e.g. same pending friend request)
  if (cleanDedupe) {
    const existing = await qRef
      .collection("events")
      .where("dedupeKey", "==", cleanDedupe)
      .limit(1)
      .get();
    if (!existing.empty) {
      return { queued: false, sentImmediate: false, reason: "duplicate_event" };
    }
  }

  const eventId = newId("nevt");
  const eventPayload = {
    id: eventId,
    recipientUid,
    category,
    senderUid: senderUid || null,
    senderName: clipInline(senderName || "A learner", 80),
    summary: clipInline(summary || "", 200),
    href: clipInline(href || "/home", 200),
    dedupeKey: cleanDedupe,
    count: Math.max(1, Number(count) || 1),
    status: "pending",
    createdAtMs: now,
    createdAt: tsFn(),
  };

  let shouldSendImmediate = false;
  let scheduledForMs = 0;

  await db.runTransaction(async (tx) => {
    const qSnap = await tx.get(qRef);
    const qData = qSnap.exists ? qSnap.data() : {};
    const cooldownUntilMs = Number(qData.cooldownUntilMs) || 0;

    if (!cooldownUntilMs || now >= cooldownUntilMs) {
      // No active cooldown: claim immediate window & start 10-min cooldown
      shouldSendImmediate = true;
      tx.set(
        qRef,
        {
          recipientUid,
          recipientEmail: email,
          recipientName: userData.displayName || userData.name || "Learner",
          cooldownUntilMs: now + cooldownMs,
          lastSentAtMs: now,
          nextFlushAtMs: Number(qData.nextFlushAtMs) || 0,
          pendingCount: Number(qData.pendingCount) || 0,
          updatedAt: tsFn(),
        },
        { merge: true }
      );
      tx.set(qRef.collection("events").doc(eventId), {
        ...eventPayload,
        status: "sending_immediate",
      });
    } else {
      // Active cooldown: queue event for digest at cooldownUntilMs
      scheduledForMs = cooldownUntilMs;
      tx.set(
        qRef,
        {
          recipientUid,
          recipientEmail: email,
          recipientName: userData.displayName || userData.name || "Learner",
          cooldownUntilMs,
          nextFlushAtMs: qData.nextFlushAtMs && qData.nextFlushAtMs > 0 ? Math.min(qData.nextFlushAtMs, cooldownUntilMs) : cooldownUntilMs,
          pendingCount: (Number(qData.pendingCount) || 0) + 1,
          updatedAt: tsFn(),
        },
        { merge: true }
      );
      tx.set(qRef.collection("events").doc(eventId), eventPayload);
    }
  });

  if (shouldSendImmediate) {
    const recipientName = userData.displayName || userData.name || "Learner";
    const digest = buildDigestContent(recipientName, [eventPayload]);
    const sendRes = await senderFn({
      toEmail: email,
      toName: recipientName,
      subject: digest.subject,
      htmlContent: digest.htmlContent,
      textContent: digest.textContent,
      idempotencyKey: `imm_${recipientUid}_${eventId}`,
      eventType: category,
      recipientUid,
    });

    if (sendRes?.sent) {
      await qRef.collection("events").doc(eventId).update({
        status: "delivered",
        deliveredAtMs: now,
      });
      return { queued: false, sentImmediate: true };
    } else {
      // Provider failed: preserve event as pending for retry!
      await db.runTransaction(async (tx) => {
        const qSnap = await tx.get(qRef);
        const qData = qSnap.exists ? qSnap.data() : {};
        tx.update(qRef.collection("events").doc(eventId), { status: "pending" });
        tx.set(
          qRef,
          {
            pendingCount: (Number(qData.pendingCount) || 0) + 1,
            nextFlushAtMs: now + 60_000,
            updatedAt: tsFn(),
          },
          { merge: true }
        );
      });
      return { queued: true, sentImmediate: false, retryScheduled: true };
    }
  }

  return { queued: true, sentImmediate: false, scheduledForMs };
}

/**
 * Atomically flushes all pending events for one recipient into a single digest email.
 * Uses a lease lock so concurrent workers never send duplicate digests.
 */
async function flushRecipientDigest(recipientUid, opts = {}) {
  const db = opts.db || firestore();
  const now = typeof opts.nowMs === "number" ? opts.nowMs : Date.now();
  const senderFn = opts.sendEmail || dispatchBrevoEmail;
  const tsFn = opts.serverTimestamp || serverTs;
  const qRef = db.collection("notification_email_queue").doc(recipientUid);

  // Acquire concurrency lease lock atomically
  let acquired = false;
  let queueMeta = null;

  await db.runTransaction(async (tx) => {
    const qSnap = await tx.get(qRef);
    if (!qSnap.exists) return;
    const qData = qSnap.data();
    const lockUntil = Number(qData.processingLockUntilMs) || 0;
    if (lockUntil > now) return; // Already being processed by another worker
    if ((Number(qData.pendingCount) || 0) <= 0) return;
    if (qData.nextFlushAtMs && now < qData.nextFlushAtMs) return;

    acquired = true;
    queueMeta = qData;
    tx.update(qRef, {
      processingLockUntilMs: now + 60_000,
    });
  });

  if (!acquired || !queueMeta) {
    return { flushed: false, reason: "not_due_or_locked" };
  }

  try {
    const pendingSnap = await qRef
      .collection("events")
      .where("status", "==", "pending")
      .limit(100)
      .get();

    const events = pendingSnap.docs.map((d) => ({ ...d.data(), id: d.id }));
    if (!events.length) {
      await qRef.update({
        pendingCount: 0,
        nextFlushAtMs: 0,
        processingLockUntilMs: 0,
      });
      return { flushed: false, reason: "empty_digest_skipped" };
    }

    const userSnap = await db.collection("users").doc(recipientUid).get().catch(() => null);
    const userData = userSnap?.exists ? userSnap.data() : {};
    const prefs = normalizeEmailPreferences(userData.emailPreferences);
    const email = userData.email || queueMeta.recipientEmail;
    const recipientName = userData.displayName || queueMeta.recipientName || "Learner";

    // Filter events by current preferences in case user opted out while queued
    const allowedEvents = events.filter((e) => isCategoryEnabled(e.category, prefs));
    if (!allowedEvents.length || !email) {
      const b = db.batch();
      pendingSnap.docs.forEach((d) => b.update(d.ref, { status: "skipped_opted_out" }));
      b.update(qRef, { pendingCount: 0, nextFlushAtMs: 0, processingLockUntilMs: 0 });
      await b.commit();
      return { flushed: false, reason: "opted_out" };
    }

    const digest = buildDigestContent(recipientName, allowedEvents);
    const windowBucket = Math.floor(now / 60_000);
    const sendRes = await senderFn({
      toEmail: email,
      toName: recipientName,
      subject: digest.subject,
      htmlContent: digest.htmlContent,
      textContent: digest.textContent,
      idempotencyKey: `digest_${recipientUid}_${windowBucket}_${allowedEvents.length}`,
      eventType: "digest",
      recipientUid,
    });

    if (sendRes?.sent) {
      const cooldownMs = cooldownMsForPrefs(prefs);
      const b = db.batch();
      pendingSnap.docs.forEach((d) =>
        b.update(d.ref, { status: "delivered", deliveredAtMs: now })
      );
      b.update(qRef, {
        cooldownUntilMs: now + cooldownMs,
        lastSentAtMs: now,
        nextFlushAtMs: 0,
        pendingCount: 0,
        processingLockUntilMs: 0,
        updatedAt: tsFn(),
      });
      await b.commit();
      return { flushed: true, eventCount: allowedEvents.length, subject: digest.subject };
    }

    // Provider failed: release lock, keep events pending for retry in 60s
    await qRef.update({
      nextFlushAtMs: now + 60_000,
      processingLockUntilMs: 0,
    });
    return { flushed: false, reason: sendRes?.reason || "provider_failed" };
  } catch (err) {
    await qRef.update({ processingLockUntilMs: 0 }).catch(() => {});
    throw err;
  }
}

async function processDueDigests({ limit = 25, nowMs } = {}) {
  const db = firestore();
  const now = typeof nowMs === "number" ? nowMs : Date.now();
  const dueSnap = await db
    .collection("notification_email_queue")
    .where("pendingCount", ">", 0)
    .limit(limit)
    .get();

  const results = [];
  for (const doc of dueSnap.docs) {
    const d = doc.data();
    if (d.nextFlushAtMs && now >= d.nextFlushAtMs) {
      const r = await flushRecipientDigest(doc.id, { db, nowMs: now }).catch((e) => ({
        flushed: false,
        error: e?.message || "flush_error",
      }));
      results.push({ recipientUid: doc.id, ...r });
    }
  }
  return results;
}

module.exports = {
  DEFAULT_COOLDOWN_MS,
  normalizeEmailPreferences,
  isCategoryEnabled,
  buildDigestContent,
  enqueueNotificationEvent,
  flushRecipientDigest,
  processDueDigests,
};
