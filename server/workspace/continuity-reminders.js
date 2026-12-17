/**
 * Learning Allied — Personal Continuity Email Reminder Scheduler
 *
 * Enforces:
 * - Opt-in only (reminderSettings.enabled === true)
 * - Verified email addresses only & bounce/spam suppression checks
 * - Default 48-hour inactivity threshold (configurable per plan)
 * - Connected-work awareness (Research, Chat, Library, Skills, Arena)
 * - Time-zone & quiet-hours awareness
 * - Cooldowns: max 1 reminder per plan per 7 days; max 2 reminder emails per user per 7 days
 * - Multi-plan digest combining & segmented template selection (A-G)
 * - Idempotent delivery via emailLogs + continuityReminderLogs
 * - Signed one-click unsubscribe tokens & RFC 8058 List-Unsubscribe headers
 * - Signed click-through / resumption attribution (no open-tracking pixels)
 * - Deterministic A/B experimentation & 10% control-group holdout
 */

const crypto = require("crypto");
const {
  adminSdk,
  firestore,
  userRoot,
  serverTs,
  toIso,
  newId,
} = require("./common");
const { dispatchBrevoEmail } = require("./email");
const {
  assignEmailExperimentVariants,
  renderContinuityEmail,
} = require("./continuity-emails");
const {
  serializePlan,
  serializeReference,
  serializeDecision,
  getEffectiveActivityContext,
} = require("./continuity");
const { timingSafeEqualStr } = require("../_security");

const APP_ORIGIN = "https://www.learningallied.world";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_THRESHOLD_HOURS = 48;

function getTokenSecret() {
  return (
    process.env.CONTINUITY_UNSUB_SECRET ||
    process.env.CRON_SECRET ||
    process.env.FIREBASE_PROJECT_ID ||
    "learning-allied-continuity-dev"
  );
}

function createUnsubscribeToken({ uid, planId = "all" }) {
  const payload = Buffer.from(
    JSON.stringify({
      uid: String(uid),
      planId: String(planId || "all"),
      iat: Date.now(),
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getTokenSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyUnsubscribeToken(token) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getTokenSecret())
    .update(payload)
    .digest("base64url");
  if (!timingSafeEqualStr(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.uid !== "string" || !parsed.uid) return null;
    if (typeof parsed.iat === "number" && Date.now() - parsed.iat > 90 * 24 * 3600 * 1000) {
      return null;
    }
    return {
      uid: parsed.uid,
      planId: parsed.planId || "all",
    };
  } catch {
    return null;
  }
}

function signTrackingPayload({ logId, uid, planId }) {
  return crypto
    .createHmac("sha256", getTokenSecret())
    .update(`trk:${logId}:${uid}:${planId}`)
    .digest("base64url")
    .slice(0, 24);
}

function createTrackingLink({ logId, uid, planId }) {
  const sig = signTrackingPayload({ logId, uid, planId });
  const params = new URLSearchParams({
    lid: String(logId),
    uid: String(uid),
    pid: String(planId),
    sig,
  });
  return `${APP_ORIGIN}/api/continuity/r?${params.toString()}`;
}

function verifyTrackingParams({ logId, uid, planId, sig }) {
  if (!logId || !uid || !planId || !sig) return false;
  const expected = signTrackingPayload({ logId, uid, planId });
  return timingSafeEqualStr(String(sig), expected);
}

function getLocalHourInTimezone(dateInput, timezone = "UTC") {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || "UTC",
      hour: "numeric",
      hour12: false,
    }).formatToParts(date);
    const hourPart = parts.find((p) => p.type === "hour");
    const h = Number(hourPart?.value);
    if (Number.isFinite(h)) return h === 24 ? 0 : h;
  } catch {
    // fallback to UTC
  }
  return date.getUTCHours();
}

function isInQuietHours(localHour, quietStart = 22, quietEnd = 8) {
  const h = ((Number(localHour) % 24) + 24) % 24;
  const start = ((Number(quietStart) % 24) + 24) % 24;
  const end = ((Number(quietEnd) % 24) + 24) % 24;
  if (start === end) return false;
  if (start < end) {
    return h >= start && h < end;
  }
  return h >= start || h < end;
}

function getExperimentGroup(uid) {
  const hash = crypto.createHash("sha256").update(String(uid)).digest();
  return hash[0] % 10 === 0 ? "control" : "treatment";
}

function evaluatePlanEligibility(
  plan,
  {
    nowMs = Date.now(),
    effectiveLastActivityMs = null,
    userEmailVerified = false,
    userDisabledNonEssential = false,
    userSuppressed = false,
    recentUserLogs = [],
    enforceHourWindow = false,
  } = {}
) {
  if (userSuppressed) {
    return { eligible: false, reason: "email_suppressed_bounce_or_spam" };
  }
  if (!userEmailVerified) {
    return { eligible: false, reason: "email_unverified" };
  }
  if (userDisabledNonEssential) {
    return { eligible: false, reason: "user_disabled_non_essential" };
  }
  if (!plan || plan.status !== "active") {
    return { eligible: false, reason: `plan_status_${plan?.status || "unknown"}` };
  }
  const rs = plan.reminderSettings || {};
  if (rs.enabled !== true) {
    return { eligible: false, reason: "reminders_disabled" };
  }
  if (!plan.nextAction || !String(plan.nextAction).trim() || plan.nextActionCompleted === true) {
    return { eligible: false, reason: "no_unfinished_next_action" };
  }
  if (rs.snoozedUntil) {
    const snoozeMs = new Date(rs.snoozedUntil).getTime();
    if (Number.isFinite(snoozeMs) && snoozeMs > nowMs) {
      return { eligible: false, reason: "snoozed" };
    }
  }

  const tz = rs.timezone || "UTC";
  const localHour = getLocalHourInTimezone(new Date(nowMs), tz);
  if (isInQuietHours(localHour, rs.quietHoursStart ?? 22, rs.quietHoursEnd ?? 8)) {
    return { eligible: false, reason: "quiet_hours" };
  }
  if (enforceHourWindow && typeof rs.preferredHourLocal === "number") {
    const diff = (localHour - rs.preferredHourLocal + 24) % 24;
    if (diff > 3) {
      return { eligible: false, reason: "outside_preferred_hour_window" };
    }
  }

  const thresholdHours = Number(rs.inactivityThresholdHours) || DEFAULT_THRESHOLD_HOURS;
  const freqMinHours = rs.frequency === "weekly" ? 168 : rs.frequency === "72h" ? 72 : 48;
  const requiredHours = Math.max(thresholdHours, freqMinHours);

  const lastMs =
    effectiveLastActivityMs != null
      ? effectiveLastActivityMs
      : plan.lastMeaningfulActivityAt
        ? new Date(plan.lastMeaningfulActivityAt).getTime()
        : 0;
  const inactiveHours = lastMs > 0 ? (nowMs - lastMs) / (1000 * 60 * 60) : 0;
  if (inactiveHours < requiredHours) {
    return {
      eligible: false,
      reason: "below_inactivity_threshold",
      inactiveHours: Math.round(inactiveHours * 10) / 10,
    };
  }

  const sentLast7Days = recentUserLogs.filter(
    (l) => l.status === "sent" && l.sentAtMs && nowMs - l.sentAtMs < SEVEN_DAYS_MS
  );
  if (sentLast7Days.length >= 2) {
    return { eligible: false, reason: "user_weekly_cap_reached" };
  }

  const planSentRecently = sentLast7Days.some(
    (l) => l.planId === plan.id || (Array.isArray(l.planIds) && l.planIds.includes(plan.id))
  );
  if (planSentRecently) {
    return { eligible: false, reason: "plan_weekly_cooldown" };
  }

  return {
    eligible: true,
    inactiveHours: Math.round(inactiveHours * 10) / 10,
  };
}

function selectTemplateForEligiblePlans(eligiblePlans, nowMs = Date.now()) {
  if (eligiblePlans.length > 1) {
    return "weekly_progress_digest";
  }
  const p = eligiblePlans[0];
  if (p?.targetDate) {
    const targetMs = new Date(p.targetDate).getTime();
    const hoursUntil = (targetMs - nowMs) / (1000 * 60 * 60);
    if (Number.isFinite(hoursUntil) && hoursUntil > 0 && hoursUntil <= 72) {
      return "upcoming_deadline_reminder";
    }
  }
  if ((p?.references?.length || 0) > 0 || (p?.decisions?.length || 0) > 0) {
    return "project_continuation_reminder";
  }
  if (p?.reminderSettings?.frequency === "weekly") {
    return "weekly_progress_digest";
  }
  return "plan_inactivity_reminder";
}

function buildPlanReminderEmail({
  recipientName,
  plans,
  unsubscribeUrl,
  manageUrl,
  logId = null,
  uid = null,
  variant = null,
  nowMs = Date.now(),
}) {
  const primary = plans[0] || {};
  const templateType = selectTemplateForEligiblePlans(plans, nowMs);
  const ctaHrefBuilder =
    logId && uid
      ? (p) => createTrackingLink({ logId, uid, planId: p.id })
      : (p) => `${APP_ORIGIN}/plan/${encodeURIComponent(p.id)}?fromReminder=1`;

  return renderContinuityEmail({
    templateType,
    recipientName,
    plan: primary,
    plans,
    references: primary.references || [],
    decisions: primary.decisions || [],
    ctaHrefBuilder,
    unsubscribeUrl,
    manageUrl,
    variant,
  });
}

async function processDueContinuityReminders({
  limit = 50,
  dryRun = false,
  nowMs = Date.now(),
  enforceHourWindow = false,
} = {}) {
  const db = firestore();
  const subsSnap = await db
    .collection("continuityReminderSubscriptions")
    .where("enabled", "==", true)
    .limit(limit)
    .get();

  const summary = {
    scannedUsers: subsSnap.size,
    emailsSent: 0,
    skippedControl: 0,
    skippedIneligible: 0,
    failed: 0,
    details: [],
  };

  const weekBucket = Math.floor(nowMs / SEVEN_DAYS_MS);

  for (const subDoc of subsSnap.docs) {
    const uid = subDoc.id;
    try {
      const root = userRoot(uid);

      const [authUser, userDoc, suppressionDoc] = await Promise.all([
        adminSdk().auth().getUser(uid).catch(() => null),
        root.get().catch(() => null),
        db.collection("continuityEmailSuppressions").doc(uid).get().catch(() => null),
      ]);

      const toEmail = authUser?.email || null;
      const emailVerified = authUser?.emailVerified === true;
      const userData = userDoc?.exists ? userDoc.data() || {} : {};
      const userDisabledNonEssential =
        userData?.emailPreferences?.disableNonEssential === true;
      const userSuppressed = suppressionDoc?.exists && suppressionDoc.data()?.suppressed === true;
      const recipientName =
        userData?.displayName || authUser?.displayName || "Learner";

      if (!toEmail || !emailVerified || userSuppressed) {
        summary.skippedIneligible++;
        continue;
      }

      const sinceDate = new Date(nowMs - SEVEN_DAYS_MS);
      const logsSnap = await root
        .collection("continuityReminderLogs")
        .where("sentAt", ">=", sinceDate)
        .get()
        .catch(() => ({ docs: [] }));

      const recentUserLogs = logsSnap.docs.map((d) => {
        const data = d.data() || {};
        const sentIso = toIso(data.sentAt);
        return {
          id: d.id,
          planId: data.planId || null,
          planIds: Array.isArray(data.planIds) ? data.planIds : [],
          status: data.status || "sent",
          sentAtMs: sentIso ? new Date(sentIso).getTime() : 0,
        };
      });

      const plansSnap = await root
        .collection("continuityPlans")
        .where("status", "==", "active")
        .get();

      const eligiblePlans = [];
      for (const pDoc of plansSnap.docs) {
        const plan = serializePlan(pDoc);
        if (plan.reminderSettings?.enabled !== true) continue;

        const [refsSnap, decSnap] = await Promise.all([
          pDoc.ref.collection("references").limit(20).get(),
          pDoc.ref.collection("decisions").orderBy("createdAt", "desc").limit(5).get(),
        ]);
        const refs = refsSnap.docs.map(serializeReference);
        const decs = decSnap.docs.map(serializeDecision);
        const actCtx = await getEffectiveActivityContext(uid, plan, refs);

        const check = evaluatePlanEligibility(plan, {
          nowMs,
          effectiveLastActivityMs: actCtx.effectiveLastActivityMs,
          userEmailVerified: emailVerified,
          userDisabledNonEssential,
          userSuppressed,
          recentUserLogs,
          enforceHourWindow,
        });

        if (check.eligible) {
          eligiblePlans.push({
            ...plan,
            references: actCtx.liveReferences,
            decisions: decs,
            effectiveActivitySummary: actCtx.effectiveSummary,
            inactiveHours: check.inactiveHours,
          });
        }
      }

      if (eligiblePlans.length === 0) {
        summary.skippedIneligible++;
        continue;
      }

      const experimentGroup = getExperimentGroup(uid);
      const variant = assignEmailExperimentVariants({ uid, bucket: weekBucket });
      const planIds = eligiblePlans.map((p) => p.id).sort();
      const logId = newId("crl");

      if (experimentGroup === "control") {
        summary.skippedControl++;
        if (!dryRun) {
          await root.collection("continuityReminderLogs").doc(logId).set({
            id: logId,
            uid,
            planId: planIds[0],
            planIds,
            status: "skipped_control",
            experimentGroup: "control",
            variant,
            sentAt: serverTs(),
          });
        }
        continue;
      }

      const planIdsHash = crypto
        .createHash("sha256")
        .update(planIds.join(","))
        .digest("hex")
        .slice(0, 12);
      const idempotencyKey = `plan_rem_${uid}_${weekBucket}_${planIdsHash}`;

      const token = createUnsubscribeToken({ uid, planId: "all" });
      const unsubscribeUrl = `${APP_ORIGIN}/api/continuity/unsubscribe?token=${encodeURIComponent(token)}`;
      const manageUrl = `${APP_ORIGIN}/plan?manageReminders=1`;

      const rendered = buildPlanReminderEmail({
        recipientName,
        plans: eligiblePlans,
        unsubscribeUrl,
        manageUrl,
        logId,
        uid,
        variant,
        nowMs,
      });

      if (dryRun) {
        summary.emailsSent++;
        summary.details.push({
          uid,
          planIds,
          dryRun: true,
          templateType: rendered.templateType,
          subject: rendered.subject,
          variant,
        });
        continue;
      }

      const result = await dispatchBrevoEmail({
        toEmail,
        toName: recipientName,
        subject: rendered.subject,
        htmlContent: rendered.htmlContent,
        textContent: rendered.textContent,
        idempotencyKey,
        eventType: rendered.templateType,
        recipientUid: uid,
        unsubscribeUrl,
      });

      await root.collection("continuityReminderLogs").doc(logId).set({
        id: logId,
        uid,
        planId: planIds[0],
        planIds,
        templateType: rendered.templateType,
        variant,
        subject: rendered.subject,
        status: result.sent ? "sent" : "failed",
        reason: result.reason || null,
        brevoMessageId: result.messageId || null,
        experimentGroup: "treatment",
        clickedAt: null,
        resumedAfterReminderAt: null,
        milestoneCompletedAfterReturnAt: null,
        sentAt: serverTs(),
      });

      if (result.sent) {
        summary.emailsSent++;
        summary.details.push({
          uid,
          planIds,
          sent: true,
          templateType: rendered.templateType,
        });
      } else if (result.reason === "duplicate_suppressed") {
        summary.skippedIneligible++;
      } else {
        summary.failed++;
        summary.details.push({
          uid,
          planIds,
          sent: false,
          reason: result.reason,
        });
      }
    } catch (err) {
      summary.failed++;
      console.warn("[continuity-reminders] error for user", uid, err?.message || err);
    }
  }

  return summary;
}

module.exports = {
  SEVEN_DAYS_MS,
  DEFAULT_THRESHOLD_HOURS,
  createUnsubscribeToken,
  verifyUnsubscribeToken,
  createTrackingLink,
  verifyTrackingParams,
  getLocalHourInTimezone,
  isInQuietHours,
  getExperimentGroup,
  evaluatePlanEligibility,
  selectTemplateForEligiblePlans,
  buildPlanReminderEmail,
  processDueContinuityReminders,
};
