/**
 * Learning Allied — Personal Continuity Engine
 *
 * Persistent, cross-platform continuity architecture ("Never lose the thread").
 * Manages UserPlans, Milestones, Decisions, Activity logs, Context References
 * (Research, General AI Chat, Knowledge Library, Skills Hub, Arena),
 * editable Continuity Summaries (strictly separating confirmed facts from AI
 * suggestions), and Reminder Preferences.
 */

const {
  userRoot,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  toIso,
  newId,
  recordActivity,
  firestore,
} = require("./common");
const { aiComplete, generateRequestId } = require("./ai-service");

const VALID_PLAN_STATUSES = new Set([
  "active",
  "upcoming",
  "paused",
  "completed",
  "archived",
]);

const VALID_CATEGORIES = new Set([
  "personal",
  "education",
  "business",
  "professional",
  "creative",
  "development",
  "research",
  "custom",
]);

const VALID_CHECKIN_PREFS = new Set([
  "daily",
  "every_2_days",
  "weekly",
  "as_needed",
  "custom",
]);

const VALID_REMINDER_FREQS = new Set(["48h", "72h", "weekly"]);

const VALID_REFERENCE_TYPES = new Set([
  "research",
  "chat",
  "library",
  "skills",
  "arena",
]);

const CONTINUITY_SUMMARY_SYSTEM_PROMPT = `You are Learning Allied Continuity Engine.
Your ONLY job is to help the user resume an ongoing plan without losing the thread.

STRICT INTEGRITY RULES:
1. NEVER invent, extrapolate, or hallucinate past activities, completed milestones, decisions, or resources.
2. Base your summary strictly on the CONFIRMED DATA provided in the user prompt.
3. Explicitly separate confirmed facts from AI suggestions.
4. Keep tone calm, clear, respectful, and free of guilt, urgency, or hype.
5. Output valid JSON with shape:
{
  "summaryText": "2-4 sentence factual overview of what they are working on, what is done, and what comes next.",
  "confirmedFacts": ["short factual bullet 1", "short factual bullet 2"],
  "aiSuggestions": ["optional practical suggestion 1"]
}`;

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function isValidTimezone(tz) {
  if (typeof tz !== "string" || !tz.trim()) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

function normalizeReminderSettings(raw, existing = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const prev = existing && typeof existing === "object" ? existing : {};
  const enabled =
    typeof src.enabled === "boolean" ? src.enabled : prev.enabled === true;
  const threshold = clampInt(
    src.inactivityThresholdHours ?? prev.inactivityThresholdHours,
    12,
    336,
    48
  );
  const frequency = VALID_REMINDER_FREQS.has(src.frequency)
    ? src.frequency
    : VALID_REMINDER_FREQS.has(prev.frequency)
      ? prev.frequency
      : "48h";
  const preferredHourLocal = clampInt(
    src.preferredHourLocal ?? prev.preferredHourLocal,
    0,
    23,
    9
  );
  const quietHoursStart = clampInt(
    src.quietHoursStart ?? prev.quietHoursStart,
    0,
    23,
    22
  );
  const quietHoursEnd = clampInt(
    src.quietHoursEnd ?? prev.quietHoursEnd,
    0,
    23,
    8
  );
  const tzCandidate = src.timezone ?? prev.timezone ?? "UTC";
  const timezone = isValidTimezone(tzCandidate) ? tzCandidate.trim() : "UTC";
  const snoozedUntil =
    src.snoozedUntil === null
      ? null
      : src.snoozedUntil
        ? toIso(src.snoozedUntil)
        : prev.snoozedUntil
          ? toIso(prev.snoozedUntil)
          : null;
  const includeTitleInEmail =
    typeof src.includeTitleInEmail === "boolean"
      ? src.includeTitleInEmail
      : prev.includeTitleInEmail !== false;

  return {
    enabled,
    inactivityThresholdHours: threshold,
    frequency,
    preferredHourLocal,
    quietHoursStart,
    quietHoursEnd,
    timezone,
    snoozedUntil,
    includeTitleInEmail,
  };
}

function serializePlan(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  const totalMs = Math.max(0, Number(d.milestoneCount) || 0);
  const doneMs = Math.max(0, Math.min(totalMs, Number(d.completedMilestoneCount) || 0));
  const computedPct =
    totalMs > 0
      ? Math.round((doneMs / totalMs) * 100)
      : Math.min(100, Math.max(0, Number(d.progressPct) || 0));

  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    title: d.title || "Untitled Plan",
    description: d.description || "",
    desiredOutcome: d.desiredOutcome || "",
    category: VALID_CATEGORIES.has(d.category) ? d.category : "personal",
    customCategoryLabel: d.customCategoryLabel || "",
    status: VALID_PLAN_STATUSES.has(d.status) ? d.status : "active",
    targetDate: d.targetDate || null,
    nextAction: d.nextAction || "",
    nextActionCompleted: d.nextActionCompleted === true,
    notes: d.notes || "",
    progressPct: d.status === "completed" ? 100 : computedPct,
    milestoneCount: totalMs,
    completedMilestoneCount: doneMs,
    lastCompletedMilestoneTitle: d.lastCompletedMilestoneTitle || null,
    lastMeaningfulActivityAt: toIso(d.lastMeaningfulActivityAt) || toIso(d.updatedAt),
    lastActivitySummary: d.lastActivitySummary || null,
    checkInPreference: VALID_CHECKIN_PREFS.has(d.checkInPreference)
      ? d.checkInPreference
      : "every_2_days",
    reminderSettings: normalizeReminderSettings(d.reminderSettings),
    continuitySummary: d.continuitySummary
      ? {
          text: d.continuitySummary.text || "",
          confirmedFacts: Array.isArray(d.continuitySummary.confirmedFacts)
            ? d.continuitySummary.confirmedFacts
            : [],
          aiSuggestions: Array.isArray(d.continuitySummary.aiSuggestions)
            ? d.continuitySummary.aiSuggestions
            : [],
          editedByUser: d.continuitySummary.editedByUser === true,
          generatedAt: toIso(d.continuitySummary.generatedAt),
        }
      : null,
    resumedAt: toIso(d.resumedAt),
    completedAt: toIso(d.completedAt),
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeMilestone(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    title: d.title || "Milestone",
    description: d.description || "",
    status: d.status === "completed" ? "completed" : "pending",
    dueDate: d.dueDate || null,
    order: Number(d.order) || 0,
    completedAt: toIso(d.completedAt),
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeDecision(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    title: d.title || "",
    rationale: d.rationale || "",
    sourceType: d.sourceType || "plan",
    sourceId: d.sourceId || null,
    createdAt: toIso(d.createdAt),
  };
}

function serializeActivity(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    type: d.type || "update",
    summary: d.summary || "",
    source: d.source || "plan",
    sourceId: d.sourceId || null,
    createdAt: toIso(d.createdAt),
  };
}

function serializeReference(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    sourceType: VALID_REFERENCE_TYPES.has(d.sourceType) ? d.sourceType : "library",
    sourceId: d.sourceId || "",
    title: d.title || "Linked Item",
    subtitle: d.subtitle || "",
    href: d.href || "/",
    attachedAt: toIso(d.attachedAt) || toIso(d.createdAt),
    lastSyncedAt: toIso(d.lastSyncedAt),
  };
}

async function appendPlanActivity(uid, planId, { type, summary, source = "plan", sourceId = null }) {
  const actId = newId("pact");
  await userRoot(uid)
    .collection("continuityPlans")
    .doc(planId)
    .collection("activities")
    .doc(actId)
    .set({
      id: actId,
      uid,
      type: clipInline(type, 40) || "update",
      summary: clip(summary, 320),
      source: clipInline(source, 32) || "plan",
      sourceId: sourceId ? clipInline(sourceId, 120) : null,
      createdAt: serverTs(),
    });
}

async function logContinuityAnalytics(uid, eventType, data = {}) {
  try {
    const id = newId("ca");
    await userRoot(uid)
      .collection("continuityAnalytics")
      .doc(id)
      .set({
        id,
        uid,
        eventType: clipInline(eventType, 48),
        ...data,
        createdAt: serverTs(),
      });
  } catch (err) {
    console.warn("[continuity] analytics log skipped:", err?.message || err);
  }
}

/**
 * Keeps a lightweight top-level index doc `continuityReminderSubscriptions/{uid}`
 * so the background scheduler only scans users who have opted in to reminders.
 */
async function syncReminderSubscriptionIndex(uid) {
  try {
    const snap = await userRoot(uid)
      .collection("continuityPlans")
      .where("status", "==", "active")
      .get();
    const enabledPlanIds = [];
    let timezone = "UTC";
    for (const doc of snap.docs) {
      const d = doc.data() || {};
      if (d.reminderSettings?.enabled === true) {
        enabledPlanIds.push(doc.id);
        if (d.reminderSettings.timezone) timezone = d.reminderSettings.timezone;
      }
    }
    const subRef = firestore().collection("continuityReminderSubscriptions").doc(uid);
    if (enabledPlanIds.length > 0) {
      await subRef.set(
        {
          uid,
          enabled: true,
          planIds: enabledPlanIds.slice(0, 50),
          timezone,
          updatedAt: serverTs(),
        },
        { merge: true }
      );
    } else {
      await subRef.set(
        {
          uid,
          enabled: false,
          planIds: [],
          updatedAt: serverTs(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    console.warn("[continuity] syncReminderSubscriptionIndex error:", err?.message || err);
  }
}

async function recomputeMilestoneStats(uid, planId) {
  const planRef = userRoot(uid).collection("continuityPlans").doc(planId);
  const msSnap = await planRef.collection("milestones").orderBy("order", "asc").get();
  const milestones = msSnap.docs.map(serializeMilestone);
  const total = milestones.length;
  const completed = milestones.filter((m) => m.status === "completed");
  const doneCount = completed.length;
  const progressPct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  let lastCompletedTitle = null;
  let latestCompletedMs = 0;
  for (const m of completed) {
    const ts = m.completedAt ? new Date(m.completedAt).getTime() : 0;
    if (ts >= latestCompletedMs) {
      latestCompletedMs = ts;
      lastCompletedTitle = m.title;
    }
  }

  await planRef.update({
    milestoneCount: total,
    completedMilestoneCount: doneCount,
    progressPct,
    lastCompletedMilestoneTitle: lastCompletedTitle,
    updatedAt: serverTs(),
  });

  return { total, doneCount, progressPct, lastCompletedTitle };
}

/**
 * Checks linked platform records (Research, Chat, Library, Skills, Arena)
 * and returns the latest activity timestamp (ms) across the plan and its
 * connected work, so active connected work is not mistaken for inactivity.
 */
async function getEffectiveActivityContext(uid, plan, references = []) {
  const planActivityMs = plan.lastMeaningfulActivityAt
    ? new Date(plan.lastMeaningfulActivityAt).getTime()
    : 0;
  let latestMs = Number.isFinite(planActivityMs) ? planActivityMs : 0;
  let latestSource = "plan";
  let latestTitle = plan.lastActivitySummary || null;
  const liveReferences = [];

  const root = userRoot(uid);
  for (const ref of references) {
    let refUpdatedAt = ref.lastSyncedAt || ref.attachedAt || null;
    let refTitle = ref.title;
    let refSubtitle = ref.subtitle;

    try {
      if (ref.sourceType === "research" && isSafeId(ref.sourceId)) {
        const doc = await root.collection("researchProjects").doc(ref.sourceId).get();
        if (doc.exists) {
          const d = doc.data() || {};
          refTitle = d.name || refTitle;
          refSubtitle = d.objective || `Research (${d.status || "active"})`;
          refUpdatedAt = toIso(d.updatedAt) || refUpdatedAt;
        }
      } else if (ref.sourceType === "chat" && isSafeId(ref.sourceId)) {
        const doc = await root.collection("workspaceChats").doc(ref.sourceId).get();
        if (doc.exists) {
          const d = doc.data() || {};
          refTitle = d.title || refTitle;
          refSubtitle = `AI Chat (${d.mode || "general"})`;
          refUpdatedAt = toIso(d.updatedAt) || refUpdatedAt;
        }
      } else if (ref.sourceType === "library" && isSafeId(ref.sourceId)) {
        const doc = await root.collection("libraryResources").doc(ref.sourceId).get();
        if (doc.exists) {
          const d = doc.data() || {};
          refTitle = d.title || refTitle;
          refSubtitle = d.resourceType || "Knowledge Library";
          refUpdatedAt = toIso(d.updatedAt) || refUpdatedAt;
        }
      } else if (ref.sourceType === "skills" && isSafeId(ref.sourceId)) {
        const doc = await root.collection("skillProgress").doc(ref.sourceId).get();
        if (doc.exists) {
          const d = doc.data() || {};
          const count = Array.isArray(d.completedLessonIds) ? d.completedLessonIds.length : 0;
          refSubtitle = `${count} lesson${count === 1 ? "" : "s"} completed`;
          refUpdatedAt = toIso(d.updatedAt) || refUpdatedAt;
        }
      } else if (ref.sourceType === "arena" && isSafeId(ref.sourceId)) {
        const doc = await root.collection("arenaProgress").doc(ref.sourceId).get();
        if (doc.exists) {
          const d = doc.data() || {};
          refSubtitle = `Arena (${d.subject || ref.sourceId})`;
          refUpdatedAt = toIso(d.updatedAt) || toIso(d.lastPlayedAt) || refUpdatedAt;
        }
      }
    } catch {
      // Ignore individual lookup errors to keep continuity resilient
    }

    const refMs = refUpdatedAt ? new Date(refUpdatedAt).getTime() : 0;
    if (Number.isFinite(refMs) && refMs > latestMs) {
      latestMs = refMs;
      latestSource = ref.sourceType;
      latestTitle = `Connected ${ref.sourceType} activity: ${refTitle}`;
    }

    liveReferences.push({
      ...ref,
      title: refTitle,
      subtitle: refSubtitle,
      lastSyncedAt: refUpdatedAt,
    });
  }

  return {
    effectiveLastActivityAt: latestMs > 0 ? new Date(latestMs).toISOString() : null,
    effectiveLastActivityMs: latestMs,
    effectiveSource: latestSource,
    effectiveSummary: latestTitle,
    liveReferences,
  };
}

function buildDeterministicSummary({ plan, milestones, decisions, references }) {
  const completed = milestones.filter((m) => m.status === "completed");
  const pending = milestones.filter((m) => m.status !== "completed");

  const confirmedFacts = [];
  if (plan.desiredOutcome) {
    confirmedFacts.push(`Objective: ${plan.desiredOutcome}`);
  } else if (plan.description) {
    confirmedFacts.push(`Focus: ${clipInline(plan.description, 140)}`);
  }
  if (completed.length > 0) {
    const latest = completed[completed.length - 1];
    confirmedFacts.push(
      `${completed.length} of ${milestones.length} milestones completed (latest: "${latest.title}").`
    );
  } else if (milestones.length > 0) {
    confirmedFacts.push(`0 of ${milestones.length} milestones completed yet.`);
  }
  if (decisions.length > 0) {
    confirmedFacts.push(`Latest decision: "${decisions[0].title}".`);
  }
  if (references.length > 0) {
    confirmedFacts.push(`${references.length} connected workspace resource${references.length === 1 ? "" : "s"}.`);
  }
  if (plan.nextAction) {
    confirmedFacts.push(
      plan.nextActionCompleted
        ? `Current next action "${plan.nextAction}" is marked done.`
        : `Next action: ${plan.nextAction}.`
    );
  }

  const parts = [];
  parts.push(`You are working on "${plan.title}"${plan.desiredOutcome ? ` to achieve: ${plan.desiredOutcome}` : ""}.`);
  if (completed.length > 0) {
    parts.push(`You have completed ${completed.length} of ${milestones.length} milestones.`);
  }
  if (pending.length > 0) {
    parts.push(`${pending.length} milestone${pending.length === 1 ? " remains" : "s remain"} unfinished.`);
  }
  if (plan.nextAction && !plan.nextActionCompleted) {
    parts.push(`Your current next action is: ${plan.nextAction}.`);
  }

  const aiSuggestions = [];
  if (!plan.nextAction || plan.nextActionCompleted) {
    if (pending.length > 0) {
      aiSuggestions.push(`Set your next action to advance "${pending[0].title}".`);
    } else {
      aiSuggestions.push("Define one small, concrete next action to keep momentum clear.");
    }
  }

  return {
    text: parts.join(" "),
    confirmedFacts,
    aiSuggestions,
    editedByUser: false,
    generatedAt: new Date().toISOString(),
  };
}

async function fetchLinkableSources(uid) {
  const root = userRoot(uid);
  const [resSnap, chatSnap, libSnap, skillSnap, arenaSnap] = await Promise.all([
    root.collection("researchProjects").orderBy("updatedAt", "desc").limit(20).get().catch(() => ({ docs: [] })),
    root.collection("workspaceChats").orderBy("updatedAt", "desc").limit(20).get().catch(() => ({ docs: [] })),
    root.collection("libraryResources").orderBy("updatedAt", "desc").limit(20).get().catch(() => ({ docs: [] })),
    root.collection("skillProgress").limit(20).get().catch(() => ({ docs: [] })),
    root.collection("arenaProgress").limit(20).get().catch(() => ({ docs: [] })),
  ]);

  return {
    research: resSnap.docs
      .filter((d) => d.data()?.status !== "archived")
      .map((d) => {
        const data = d.data() || {};
        return {
          sourceType: "research",
          sourceId: d.id,
          title: data.name || "Untitled Research",
          subtitle: data.objective || "Research Workspace",
          href: `/research/${d.id}`,
          updatedAt: toIso(data.updatedAt),
        };
      }),
    chat: chatSnap.docs
      .filter((d) => d.data()?.archived !== true)
      .map((d) => {
        const data = d.data() || {};
        return {
          sourceType: "chat",
          sourceId: d.id,
          title: data.title || "AI Chat",
          subtitle: `General AI Chat (${data.mode || "general"})`,
          href: `/chat?chatId=${encodeURIComponent(d.id)}`,
          updatedAt: toIso(data.updatedAt),
        };
      }),
    library: libSnap.docs.map((d) => {
      const data = d.data() || {};
      return {
        sourceType: "library",
        sourceId: d.id,
        title: data.title || "Saved Resource",
        subtitle: data.resourceType || "Knowledge Library",
        href: `/library`,
        updatedAt: toIso(data.updatedAt),
      };
    }),
    skills: skillSnap.docs.map((d) => {
      const data = d.data() || {};
      const count = Array.isArray(data.completedLessonIds) ? data.completedLessonIds.length : 0;
      const cat = data.categoryId || "programming";
      return {
        sourceType: "skills",
        sourceId: d.id,
        title: d.pathId || d.id,
        subtitle: `Skills Hub · ${count} lesson${count === 1 ? "" : "s"} completed`,
        href: `/skills/${encodeURIComponent(cat)}/${encodeURIComponent(d.id)}`,
        updatedAt: toIso(data.updatedAt),
      };
    }),
    arena: arenaSnap.docs.map((d) => {
      const data = d.data() || {};
      return {
        sourceType: "arena",
        sourceId: d.id,
        title: data.subject || d.id,
        subtitle: `Arena · ${Number(data.xp) || 0} XP`,
        href: `/arena`,
        updatedAt: toIso(data.updatedAt) || toIso(data.lastPlayedAt),
      };
    }),
  };
}

async function handleContinuityGet(req, res, decoded) {
  const uid = decoded.uid;
  const root = userRoot(uid);
  const action = clipInline(req.query?.action, 40);
  const planId = clipInline(req.query?.planId, 120);

  if (action === "linkable_sources") {
    const sources = await fetchLinkableSources(uid);
    return res.status(200).json({ sources });
  }

  if (action === "preview_email") {
    const { renderContinuityEmail, EMAIL_TEMPLATES } = require("./continuity-emails");
    const templateType = EMAIL_TEMPLATES.includes(req.query?.template)
      ? req.query.template
      : "plan_inactivity_reminder";

    let targetPlan = null;
    let refs = [];
    let decs = [];
    if (planId && isSafeId(planId)) {
      const pRef = root.collection("continuityPlans").doc(planId);
      const pSnap = await pRef.get();
      if (pSnap.exists) {
        targetPlan = serializePlan(pSnap);
        const [rSnap, dSnap] = await Promise.all([
          pRef.collection("references").limit(5).get(),
          pRef.collection("decisions").orderBy("createdAt", "desc").limit(3).get(),
        ]);
        refs = rSnap.docs.map(serializeReference);
        decs = dSnap.docs.map(serializeDecision);
      }
    }

    const userDoc = await root.get().catch(() => null);
    const recipientName = userDoc?.exists ? userDoc.data()?.displayName || "Learner" : "Learner";
    const rendered = renderContinuityEmail({
      templateType,
      recipientName,
      plan: targetPlan,
      plans: targetPlan ? [targetPlan] : [],
      references: refs,
      decisions: decs,
      milestoneTitle: targetPlan?.lastCompletedMilestoneTitle || "Initial milestone",
    });
    return res.status(200).json({
      templateType: rendered.templateType,
      subject: rendered.subject,
      preheader: rendered.preheader,
      htmlContent: rendered.htmlContent,
    });
  }

  if (action === "reminder_logs") {
    const logsSnap = await root
      .collection("continuityReminderLogs")
      .orderBy("sentAt", "desc")
      .limit(20)
      .get()
      .catch(() => ({ docs: [] }));
    return res.status(200).json({
      logs: logsSnap.docs.map((d) => {
        const data = d.data() || {};
        return {
          id: d.id,
          planId: data.planId || null,
          planIds: Array.isArray(data.planIds) ? data.planIds : [],
          status: data.status || "sent",
          reason: data.reason || null,
          sentAt: toIso(data.sentAt),
        };
      }),
    });
  }

  if (planId) {
    if (!isSafeId(planId)) {
      return res.status(400).json({ error: "Invalid planId." });
    }
    const planRef = root.collection("continuityPlans").doc(planId);
    const planSnap = await planRef.get();
    if (!planSnap.exists) {
      return res.status(404).json({ error: "Plan not found." });
    }

    const [msSnap, decSnap, actSnap, refSnap] = await Promise.all([
      planRef.collection("milestones").orderBy("order", "asc").get(),
      planRef.collection("decisions").orderBy("createdAt", "desc").limit(50).get(),
      planRef.collection("activities").orderBy("createdAt", "desc").limit(50).get(),
      planRef.collection("references").orderBy("attachedAt", "desc").limit(40).get(),
    ]);

    const plan = serializePlan(planSnap);
    const milestones = msSnap.docs.map(serializeMilestone);
    const decisions = decSnap.docs.map(serializeDecision);
    const activities = actSnap.docs.map(serializeActivity);
    const references = refSnap.docs.map(serializeReference);

    const activityCtx = await getEffectiveActivityContext(uid, plan, references);
    const lastMs = activityCtx.effectiveLastActivityMs;
    const hoursSinceActivity =
      lastMs > 0 ? Math.max(0, (Date.now() - lastMs) / (1000 * 60 * 60)) : 0;

    return res.status(200).json({
      plan: {
        ...plan,
        effectiveLastActivityAt: activityCtx.effectiveLastActivityAt,
        effectiveActivitySource: activityCtx.effectiveSource,
        effectiveActivitySummary: activityCtx.effectiveSummary,
        hoursSinceActivity: Math.round(hoursSinceActivity * 10) / 10,
      },
      milestones,
      decisions,
      activities,
      references: activityCtx.liveReferences,
    });
  }

  // List all plans
  const includeArchived = req.query?.includeArchived === "true";
  const statusFilter = clipInline(req.query?.status, 32);
  const categoryFilter = clipInline(req.query?.category, 32);

  const snap = await root
    .collection("continuityPlans")
    .orderBy("updatedAt", "desc")
    .limit(100)
    .get();

  let plans = snap.docs.map(serializePlan);
  if (!includeArchived && statusFilter !== "archived") {
    plans = plans.filter((p) => p.status !== "archived");
  }
  if (statusFilter && statusFilter !== "all" && VALID_PLAN_STATUSES.has(statusFilter)) {
    plans = plans.filter((p) => p.status === statusFilter);
  }
  if (categoryFilter && categoryFilter !== "all" && VALID_CATEGORIES.has(categoryFilter)) {
    plans = plans.filter((p) => p.category === categoryFilter);
  }

  return res.status(200).json({ plans });
}

async function handleContinuityPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const root = userRoot(uid);
  const action = clipInline(body?.action, 48);

  if (!action) {
    return res.status(400).json({ error: "Missing action." });
  }

  if (action === "create_plan") {
    const title = clipInline(body?.title, 160);
    if (!title) {
      return res.status(400).json({ error: "Plan name is required." });
    }
    const description = clip(body?.description, 2000);
    const desiredOutcome = clip(body?.desiredOutcome, 500);
    const category = VALID_CATEGORIES.has(body?.category) ? body.category : "personal";
    const customCategoryLabel =
      category === "custom" ? clipInline(body?.customCategoryLabel, 60) : "";
    const status = body?.status === "upcoming" ? "upcoming" : "active";
    const targetDate = body?.targetDate ? clipInline(body.targetDate, 32) : null;
    const nextAction = clip(body?.nextAction, 300);
    const notes = clip(body?.notes, 6000);
    const checkInPreference = VALID_CHECKIN_PREFS.has(body?.checkInPreference)
      ? body.checkInPreference
      : "every_2_days";
    const reminderSettings = normalizeReminderSettings(body?.reminderSettings);

    const rawMilestones = Array.isArray(body?.milestones) ? body.milestones : [];
    const cleanMilestones = rawMilestones
      .map((m, idx) => {
        const mTitle = clipInline(typeof m === "string" ? m : m?.title, 200);
        if (!mTitle) return null;
        return {
          id: newId("pms"),
          uid,
          title: mTitle,
          description: typeof m === "object" ? clip(m?.description, 500) : "",
          status: "pending",
          dueDate: typeof m === "object" && m?.dueDate ? clipInline(m.dueDate, 32) : null,
          order: idx,
          completedAt: null,
          createdAt: serverTs(),
          updatedAt: serverTs(),
        };
      })
      .filter(Boolean)
      .slice(0, 30);

    const planId = newId("cplan");
    const planRef = root.collection("continuityPlans").doc(planId);

    const initialSummary = buildDeterministicSummary({
      plan: {
        title,
        description,
        desiredOutcome,
        nextAction,
        nextActionCompleted: false,
      },
      milestones: cleanMilestones,
      decisions: [],
      references: [],
    });

    await planRef.set({
      id: planId,
      uid,
      title,
      description,
      desiredOutcome,
      category,
      customCategoryLabel,
      status,
      targetDate,
      nextAction,
      nextActionCompleted: false,
      notes,
      progressPct: 0,
      milestoneCount: cleanMilestones.length,
      completedMilestoneCount: 0,
      lastCompletedMilestoneTitle: null,
      lastMeaningfulActivityAt: serverTs(),
      lastActivitySummary: `Created plan "${title}"`,
      checkInPreference,
      reminderSettings,
      continuitySummary: {
        ...initialSummary,
        generatedAt: serverTs(),
      },
      resumedAt: null,
      completedAt: null,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });

    for (const ms of cleanMilestones) {
      await planRef.collection("milestones").doc(ms.id).set(ms);
    }

    await appendPlanActivity(uid, planId, {
      type: "plan_created",
      summary: `Created plan "${title}"${cleanMilestones.length ? ` with ${cleanMilestones.length} milestone(s)` : ""}.`,
      source: "plan",
      sourceId: planId,
    });

    await recordActivity(uid, {
      workspace: "planning",
      action: "created",
      entityId: planId,
      entityTitle: title,
      summary: desiredOutcome || description || "Created personal continuity plan",
      href: `/plan/${planId}`,
    });

    await logContinuityAnalytics(uid, "plan_created", {
      planId,
      category,
      reminderOptIn: reminderSettings.enabled,
    });
    if (reminderSettings.enabled) {
      await logContinuityAnalytics(uid, "reminder_opt_in", { planId });
    }
    await syncReminderSubscriptionIndex(uid);

    const createdSnap = await planRef.get();
    return res.status(201).json({ plan: serializePlan(createdSnap) });
  }

  // All subsequent actions require planId
  const planId = clipInline(body?.planId, 120);
  if (!isSafeId(planId)) {
    return res.status(400).json({ error: "Valid planId is required." });
  }
  const planRef = root.collection("continuityPlans").doc(planId);
  const planSnap = await planRef.get();
  if (!planSnap.exists) {
    return res.status(404).json({ error: "Plan not found." });
  }
  const existingPlan = serializePlan(planSnap);

  if (action === "update_plan") {
    const patch = { updatedAt: serverTs() };
    let meaningful = false;

    if (typeof body.title === "string" && body.title.trim()) {
      patch.title = clipInline(body.title, 160);
    }
    if (typeof body.description === "string") {
      patch.description = clip(body.description, 2000);
    }
    if (typeof body.desiredOutcome === "string") {
      patch.desiredOutcome = clip(body.desiredOutcome, 500);
    }
    if (VALID_CATEGORIES.has(body.category)) {
      patch.category = body.category;
      patch.customCategoryLabel =
        body.category === "custom" ? clipInline(body.customCategoryLabel, 60) : "";
    }
    if (body.targetDate !== undefined) {
      patch.targetDate = body.targetDate ? clipInline(body.targetDate, 32) : null;
    }
    if (typeof body.nextAction === "string") {
      patch.nextAction = clip(body.nextAction, 300);
      patch.nextActionCompleted = false;
      patch.lastActivitySummary = `Updated next action: ${patch.nextAction || "cleared"}`;
      meaningful = true;
    }
    if (typeof body.nextActionCompleted === "boolean") {
      patch.nextActionCompleted = body.nextActionCompleted;
      patch.lastActivitySummary = body.nextActionCompleted
        ? `Completed next action: ${existingPlan.nextAction || "action"}`
        : `Reopened next action`;
      meaningful = true;
    }
    if (typeof body.notes === "string") {
      patch.notes = clip(body.notes, 6000);
      patch.lastActivitySummary = "Updated plan notes";
      meaningful = true;
    }
    if (VALID_CHECKIN_PREFS.has(body.checkInPreference)) {
      patch.checkInPreference = body.checkInPreference;
    }
    if (body.reminderSettings && typeof body.reminderSettings === "object") {
      patch.reminderSettings = normalizeReminderSettings(
        body.reminderSettings,
        existingPlan.reminderSettings
      );
      if (
        patch.reminderSettings.enabled !== existingPlan.reminderSettings.enabled
      ) {
        await logContinuityAnalytics(
          uid,
          patch.reminderSettings.enabled ? "reminder_opt_in" : "reminder_opt_out",
          { planId }
        );
      }
    }
    if (VALID_PLAN_STATUSES.has(body.status)) {
      patch.status = body.status;
      if (body.status === "completed") {
        patch.completedAt = serverTs();
        patch.progressPct = 100;
      }
      meaningful = true;
    }

    if (meaningful) {
      patch.lastMeaningfulActivityAt = serverTs();
    }

    await planRef.update(patch);
    if (patch.lastActivitySummary) {
      await appendPlanActivity(uid, planId, {
        type: "plan_updated",
        summary: patch.lastActivitySummary,
      });
    }
    if (body.reminderSettings || body.status) {
      await syncReminderSubscriptionIndex(uid);
    }

    const updated = await planRef.get();
    return res.status(200).json({ plan: serializePlan(updated) });
  }

  if (
    action === "pause_plan" ||
    action === "resume_plan" ||
    action === "complete_plan" ||
    action === "archive_plan" ||
    action === "activate_plan"
  ) {
    const statusMap = {
      pause_plan: "paused",
      resume_plan: "active",
      activate_plan: "active",
      complete_plan: "completed",
      archive_plan: "archived",
    };
    const nextStatus = statusMap[action];
    const patch = {
      status: nextStatus,
      updatedAt: serverTs(),
      lastMeaningfulActivityAt: serverTs(),
      lastActivitySummary: `Plan marked as ${nextStatus}`,
    };
    if (nextStatus === "completed") {
      patch.completedAt = serverTs();
      patch.progressPct = 100;
    }
    if (action === "resume_plan") {
      patch.resumedAt = serverTs();
      const timeToResumeMs = body?.timeToResumeMs != null ? clampInt(body.timeToResumeMs, 0, 86400000, 0) : null;
      await logContinuityAnalytics(uid, "plan_resumed", {
        planId,
        timeToResumeMs,
        fromStatus: existingPlan.status,
      });
    }

    await planRef.update(patch);
    await appendPlanActivity(uid, planId, {
      type: action,
      summary: patch.lastActivitySummary,
    });
    await syncReminderSubscriptionIndex(uid);

    const updated = await planRef.get();
    return res.status(200).json({ plan: serializePlan(updated) });
  }

  if (action === "delete_plan") {
    await planRef.delete();
    await syncReminderSubscriptionIndex(uid);
    return res.status(200).json({ deleted: true, planId });
  }

  if (action === "add_milestone") {
    const title = clipInline(body?.title, 200);
    if (!title) {
      return res.status(400).json({ error: "Milestone title is required." });
    }
    const msId = newId("pms");
    const order = Number.isFinite(Number(body?.order))
      ? Number(body.order)
      : existingPlan.milestoneCount;
    await planRef.collection("milestones").doc(msId).set({
      id: msId,
      uid,
      title,
      description: clip(body?.description, 500),
      status: "pending",
      dueDate: body?.dueDate ? clipInline(body.dueDate, 32) : null,
      order,
      completedAt: null,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });
    await recomputeMilestoneStats(uid, planId);
    await planRef.update({
      lastMeaningfulActivityAt: serverTs(),
      lastActivitySummary: `Added milestone: ${title}`,
      updatedAt: serverTs(),
    });
    await appendPlanActivity(uid, planId, {
      type: "milestone_added",
      summary: `Added milestone "${title}"`,
    });
    const msSnap = await planRef.collection("milestones").doc(msId).get();
    return res.status(201).json({ milestone: serializeMilestone(msSnap) });
  }

  if (action === "toggle_milestone") {
    const milestoneId = clipInline(body?.milestoneId, 120);
    if (!isSafeId(milestoneId)) {
      return res.status(400).json({ error: "Valid milestoneId is required." });
    }
    const msRef = planRef.collection("milestones").doc(milestoneId);
    const msSnap = await msRef.get();
    if (!msSnap.exists) {
      return res.status(404).json({ error: "Milestone not found." });
    }
    const current = serializeMilestone(msSnap);
    const nextStatus =
      body?.status === "completed" || body?.status === "pending"
        ? body.status
        : current.status === "completed"
          ? "pending"
          : "completed";

    await msRef.update({
      status: nextStatus,
      completedAt: nextStatus === "completed" ? serverTs() : null,
      updatedAt: serverTs(),
    });

    const stats = await recomputeMilestoneStats(uid, planId);
    const summaryText =
      nextStatus === "completed"
        ? `Completed milestone: ${current.title}`
        : `Reopened milestone: ${current.title}`;
    await planRef.update({
      lastMeaningfulActivityAt: serverTs(),
      lastActivitySummary: summaryText,
      updatedAt: serverTs(),
    });
    await appendPlanActivity(uid, planId, {
      type: nextStatus === "completed" ? "milestone_completed" : "milestone_reopened",
      summary: summaryText,
    });
    if (nextStatus === "completed") {
      await logContinuityAnalytics(uid, "milestone_completed", {
        planId,
        milestoneId,
      });
      if (isSafeId(body?.reminderLogId)) {
        await root
          .collection("continuityReminderLogs")
          .doc(body.reminderLogId)
          .set({ milestoneCompletedAfterReturnAt: serverTs() }, { merge: true })
          .catch(() => {});
      }
    }

    const updatedMs = await msRef.get();
    return res.status(200).json({
      milestone: serializeMilestone(updatedMs),
      stats,
    });
  }

  if (action === "delete_milestone") {
    const milestoneId = clipInline(body?.milestoneId, 120);
    if (!isSafeId(milestoneId)) {
      return res.status(400).json({ error: "Valid milestoneId is required." });
    }
    await planRef.collection("milestones").doc(milestoneId).delete();
    const stats = await recomputeMilestoneStats(uid, planId);
    return res.status(200).json({ deleted: true, milestoneId, stats });
  }

  if (action === "add_decision") {
    const title = clipInline(body?.title, 200);
    if (!title) {
      return res.status(400).json({ error: "Decision title is required." });
    }
    const decId = newId("pdec");
    await planRef.collection("decisions").doc(decId).set({
      id: decId,
      uid,
      title,
      rationale: clip(body?.rationale, 1000),
      sourceType: clipInline(body?.sourceType || "plan", 32),
      sourceId: body?.sourceId ? clipInline(body.sourceId, 120) : null,
      createdAt: serverTs(),
    });
    await planRef.update({
      lastMeaningfulActivityAt: serverTs(),
      lastActivitySummary: `Recorded decision: ${title}`,
      updatedAt: serverTs(),
    });
    await appendPlanActivity(uid, planId, {
      type: "decision_recorded",
      summary: `Decision: ${title}`,
    });
    const decSnap = await planRef.collection("decisions").doc(decId).get();
    return res.status(201).json({ decision: serializeDecision(decSnap) });
  }

  if (action === "delete_decision") {
    const decisionId = clipInline(body?.decisionId, 120);
    if (!isSafeId(decisionId)) {
      return res.status(400).json({ error: "Valid decisionId is required." });
    }
    await planRef.collection("decisions").doc(decisionId).delete();
    return res.status(200).json({ deleted: true, decisionId });
  }

  if (action === "attach_reference") {
    const sourceType = clipInline(body?.sourceType, 32);
    const sourceId = clipInline(body?.sourceId, 120);
    const title = clipInline(body?.title, 200);
    if (!VALID_REFERENCE_TYPES.has(sourceType) || !isSafeId(sourceId) || !title) {
      return res.status(400).json({ error: "Valid sourceType, sourceId, and title are required." });
    }
    const refDocId = `${sourceType}_${sourceId}`.slice(0, 120);
    const hrefMap = {
      research: `/research/${sourceId}`,
      chat: `/chat?chatId=${encodeURIComponent(sourceId)}`,
      library: `/library`,
      skills: body?.href ? clipInline(body.href, 200) : `/skills`,
      arena: `/arena`,
    };
    const safeHref =
      typeof body?.href === "string" && body.href.startsWith("/")
        ? clipInline(body.href, 200)
        : hrefMap[sourceType];

    await planRef.collection("references").doc(refDocId).set({
      id: refDocId,
      uid,
      sourceType,
      sourceId,
      title,
      subtitle: clipInline(body?.subtitle, 180),
      href: safeHref,
      attachedAt: serverTs(),
      lastSyncedAt: serverTs(),
    });
    await planRef.update({
      lastMeaningfulActivityAt: serverTs(),
      lastActivitySummary: `Linked ${sourceType}: ${title}`,
      updatedAt: serverTs(),
    });
    await appendPlanActivity(uid, planId, {
      type: "reference_attached",
      summary: `Linked ${sourceType}: "${title}"`,
      source: sourceType,
      sourceId,
    });
    const refSnap = await planRef.collection("references").doc(refDocId).get();
    return res.status(201).json({ reference: serializeReference(refSnap) });
  }

  if (action === "detach_reference") {
    const referenceId = clipInline(body?.referenceId, 120);
    if (!isSafeId(referenceId)) {
      return res.status(400).json({ error: "Valid referenceId is required." });
    }
    await planRef.collection("references").doc(referenceId).delete();
    return res.status(200).json({ deleted: true, referenceId });
  }

  if (action === "save_summary") {
    const text = clip(body?.text, 3000);
    if (!text) {
      return res.status(400).json({ error: "Summary text cannot be empty." });
    }
    const confirmedFacts = Array.isArray(body?.confirmedFacts)
      ? body.confirmedFacts.map((f) => clipInline(f, 240)).filter(Boolean).slice(0, 12)
      : existingPlan.continuitySummary?.confirmedFacts || [];
    const aiSuggestions = Array.isArray(body?.aiSuggestions)
      ? body.aiSuggestions.map((s) => clipInline(s, 240)).filter(Boolean).slice(0, 8)
      : existingPlan.continuitySummary?.aiSuggestions || [];

    const summaryObj = {
      text,
      confirmedFacts,
      aiSuggestions,
      editedByUser: true,
      generatedAt: serverTs(),
    };
    await planRef.update({
      continuitySummary: summaryObj,
      updatedAt: serverTs(),
    });
    const updated = await planRef.get();
    return res.status(200).json({ plan: serializePlan(updated) });
  }

  if (action === "generate_summary") {
    const [msSnap, decSnap, refSnap, actSnap] = await Promise.all([
      planRef.collection("milestones").orderBy("order", "asc").get(),
      planRef.collection("decisions").orderBy("createdAt", "desc").limit(15).get(),
      planRef.collection("references").orderBy("attachedAt", "desc").limit(15).get(),
      planRef.collection("activities").orderBy("createdAt", "desc").limit(15).get(),
    ]);

    const milestones = msSnap.docs.map(serializeMilestone);
    const decisions = decSnap.docs.map(serializeDecision);
    const references = refSnap.docs.map(serializeReference);
    const activities = actSnap.docs.map(serializeActivity);

    let summary = buildDeterministicSummary({
      plan: existingPlan,
      milestones,
      decisions,
      references,
    });

    if (body?.useAi === true) {
      try {
        const prompt = [
          `PLAN TITLE: ${existingPlan.title}`,
          `DESIRED OUTCOME: ${existingPlan.desiredOutcome || "Not specified"}`,
          `DESCRIPTION: ${existingPlan.description || "Not specified"}`,
          `NEXT ACTION: ${existingPlan.nextAction || "None set"} (completed: ${existingPlan.nextActionCompleted})`,
          `COMPLETED MILESTONES: ${milestones.filter((m) => m.status === "completed").map((m) => m.title).join("; ") || "None"}`,
          `PENDING MILESTONES: ${milestones.filter((m) => m.status !== "completed").map((m) => m.title).join("; ") || "None"}`,
          `DECISIONS: ${decisions.map((d) => `${d.title}${d.rationale ? ` (${d.rationale})` : ""}`).join("; ") || "None"}`,
          `LINKED RESOURCES: ${references.map((r) => `[${r.sourceType}] ${r.title}`).join("; ") || "None"}`,
          `RECENT ACTIVITY: ${activities.slice(0, 6).map((a) => a.summary).join("; ") || "None"}`,
        ].join("\n");

        const aiResult = await aiComplete({
          messages: [
            { role: "system", content: CONTINUITY_SUMMARY_SYSTEM_PROMPT },
            { role: "user", content: prompt },
          ],
          json: true,
          temperature: 0.25,
          maxTokens: 700,
          requestId: generateRequestId(),
        });

        if (aiResult && typeof aiResult.summaryText === "string" && aiResult.summaryText.trim()) {
          summary = {
            text: clip(aiResult.summaryText, 2500),
            confirmedFacts: Array.isArray(aiResult.confirmedFacts)
              ? aiResult.confirmedFacts.map((f) => clipInline(f, 220)).filter(Boolean).slice(0, 10)
              : summary.confirmedFacts,
            aiSuggestions: Array.isArray(aiResult.aiSuggestions)
              ? aiResult.aiSuggestions.map((s) => clipInline(s, 220)).filter(Boolean).slice(0, 5)
              : summary.aiSuggestions,
            editedByUser: false,
            generatedAt: new Date().toISOString(),
          };
        }
      } catch (err) {
        console.warn("[continuity] AI summary fallback to deterministic:", err?.message || err);
      }
    }

    await planRef.update({
      continuitySummary: {
        ...summary,
        generatedAt: serverTs(),
      },
      updatedAt: serverTs(),
    });
    const updated = await planRef.get();
    return res.status(200).json({ plan: serializePlan(updated) });
  }

  if (action === "record_resumption") {
    const timeToResumeMs =
      body?.timeToResumeMs != null ? clampInt(body.timeToResumeMs, 0, 86400000, 0) : null;
    const fromReminder = body?.fromReminder === true;
    await planRef.update({
      resumedAt: serverTs(),
      lastMeaningfulActivityAt: serverTs(),
      lastActivitySummary: "Resumed plan session",
      updatedAt: serverTs(),
    });
    await appendPlanActivity(uid, planId, {
      type: "plan_resumed",
      summary: "Resumed plan session",
    });
    await logContinuityAnalytics(uid, "plan_resumed", {
      planId,
      timeToResumeMs,
      fromReminder,
    });
    if (isSafeId(body?.reminderLogId)) {
      await root
        .collection("continuityReminderLogs")
        .doc(body.reminderLogId)
        .set({ resumedAfterReminderAt: serverTs() }, { merge: true })
        .catch(() => {});
    }
    const updated = await planRef.get();
    return res.status(200).json({ plan: serializePlan(updated) });
  }

  if (action === "snooze_reminders") {
    const hours = clampInt(body?.hours, 1, 720, 72);
    const snoozedUntilIso = new Date(Date.now() + hours * 3600 * 1000).toISOString();
    const nextSettings = normalizeReminderSettings(
      { snoozedUntil: snoozedUntilIso },
      existingPlan.reminderSettings
    );
    await planRef.update({
      reminderSettings: nextSettings,
      updatedAt: serverTs(),
    });
    const updated = await planRef.get();
    return res.status(200).json({ plan: serializePlan(updated) });
  }

  if (action === "usefulness_feedback") {
    const score = clampInt(body?.score, 1, 5, 4);
    const note = clip(body?.note, 400);
    await logContinuityAnalytics(uid, "usefulness_feedback", {
      planId,
      usefulnessScore: score,
      note,
    });
    return res.status(200).json({ ok: true });
  }

  return res.status(400).json({ error: `Unsupported action: ${action}` });
}

module.exports = {
  VALID_PLAN_STATUSES,
  VALID_CATEGORIES,
  VALID_CHECKIN_PREFS,
  VALID_REMINDER_FREQS,
  VALID_REFERENCE_TYPES,
  normalizeReminderSettings,
  serializePlan,
  serializeMilestone,
  serializeDecision,
  serializeActivity,
  serializeReference,
  getEffectiveActivityContext,
  buildDeterministicSummary,
  syncReminderSubscriptionIndex,
  recomputeMilestoneStats,
  appendPlanActivity,
  logContinuityAnalytics,
  handleContinuityGet,
  handleContinuityPost,
};
