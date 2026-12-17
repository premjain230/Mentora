/**
 * JARVIS Personal Context Engine — Plans Adapter
 *
 * Unified adapter over Learning Allied's Plans services:
 *   - Primary: users/{uid}/continuityPlans (used by /plan "My Plans" page)
 *   - Secondary: users/{uid}/planningProjects (used by /planning workspace)
 *
 * All reads and writes stay scoped to the authenticated user's own collections
 * and reuse the domain serialization, milestone stats, and activity helpers.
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
  findByIdempotencyKey,
} = require("../../workspace/common");
const {
  VALID_PLAN_STATUSES,
  VALID_CATEGORIES,
  VALID_CHECKIN_PREFS,
  normalizeReminderSettings,
  serializePlan,
  serializeMilestone,
  serializeDecision,
  serializeActivity,
  serializeReference,
  buildDeterministicSummary,
  syncReminderSubscriptionIndex,
  recomputeMilestoneStats,
  appendPlanActivity,
  logContinuityAnalytics,
} = require("../../workspace/continuity");
const {
  serializePlan: serializePlanningProject,
  serializeMilestone: serializePlanningMilestone,
  serializeTask: serializePlanningTask,
} = require("../../workspace/planning");

function normalizePlanSummaryFromContinuity(p, milestones = []) {
  return {
    id: p.id,
    sourceCollection: "continuityPlans",
    title: p.title,
    description: p.description,
    desiredOutcome: p.desiredOutcome,
    category: p.category,
    status: p.status,
    targetDate: p.targetDate,
    nextAction: p.nextAction,
    nextActionCompleted: p.nextActionCompleted,
    notes: p.notes,
    progressPct: p.progressPct,
    milestoneCount: p.milestoneCount,
    completedMilestoneCount: p.completedMilestoneCount,
    incompleteMilestonesCount: Math.max(0, p.milestoneCount - p.completedMilestoneCount),
    milestones: milestones.map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      status: m.status,
      dueDate: m.dueDate,
      order: m.order,
    })),
    href: `/plan/${p.id}`,
    updatedAt: p.updatedAt,
    createdAt: p.createdAt,
  };
}

function normalizePlanSummaryFromPlanning(p) {
  return {
    id: p.id,
    sourceCollection: "planningProjects",
    title: p.name,
    description: p.description || p.overview || "",
    desiredOutcome: p.objective || "",
    category: p.category || "personal",
    status: p.status,
    targetDate: p.targetDate,
    nextAction: "",
    nextActionCompleted: false,
    notes: p.projectInstructions || "",
    progressPct: p.progressPct,
    milestoneCount: p.milestoneCount || 0,
    completedMilestoneCount: 0,
    incompleteMilestonesCount: p.milestoneCount || 0,
    milestones: [],
    href: `/planning/${p.id}`,
    updatedAt: p.updatedAt,
    createdAt: p.createdAt,
  };
}

async function listPlans(uid, { status, category, includeArchived = false, limit = 30 } = {}) {
  const root = userRoot(uid);
  const [contSnap, planProjSnap] = await Promise.all([
    root.collection("continuityPlans").orderBy("updatedAt", "desc").limit(80).get().catch(() => ({ docs: [] })),
    root.collection("planningProjects").orderBy("updatedAt", "desc").limit(40).get().catch(() => ({ docs: [] })),
  ]);

  let plans = [
    ...contSnap.docs.map(serializePlan).map((p) => normalizePlanSummaryFromContinuity(p)),
    ...planProjSnap.docs.map(serializePlanningProject).map(normalizePlanSummaryFromPlanning),
  ];

  if (!includeArchived && status !== "archived") {
    plans = plans.filter((p) => p.status !== "archived");
  }
  if (status && status !== "all") {
    plans = plans.filter((p) => p.status === status);
  }
  if (category && category !== "all") {
    plans = plans.filter((p) => p.category === category);
  }

  plans.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));

  // Fetch milestones for top active/upcoming continuity plans so JARVIS sees incomplete milestones cleanly
  const topContinuity = plans.filter((p) => p.sourceCollection === "continuityPlans").slice(0, 8);
  await Promise.all(
    topContinuity.map(async (plan) => {
      const msSnap = await root
        .collection("continuityPlans")
        .doc(plan.id)
        .collection("milestones")
        .orderBy("order", "asc")
        .limit(20)
        .get()
        .catch(() => ({ docs: [] }));
      plan.milestones = msSnap.docs.map(serializeMilestone).map((m) => ({
        id: m.id,
        title: m.title,
        description: m.description,
        status: m.status,
        dueDate: m.dueDate,
        order: m.order,
      }));
    })
  );

  return {
    plans: plans.slice(0, limit),
    total: plans.length,
    sources: [{ module: "plans", label: "My Plans", href: "/plan" }],
  };
}

async function searchPlans(uid, queryText, { includeArchived = false } = {}) {
  const { plans } = await listPlans(uid, { includeArchived, limit: 60 });
  const q = clipInline(queryText || "", 160).toLowerCase();
  if (!q) return { matches: plans.slice(0, 12), total: plans.length };

  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const scored = [];
  for (const plan of plans) {
    const haystack = [
      plan.title,
      plan.desiredOutcome,
      plan.description,
      plan.category,
      plan.nextAction,
      plan.notes,
      ...(plan.milestones || []).map((m) => m.title),
    ]
      .join(" ")
      .toLowerCase();

    let score = 0;
    if (plan.title.toLowerCase() === q) score += 100;
    else if (plan.title.toLowerCase().includes(q)) score += 60;
    else if (haystack.includes(q)) score += 35;

    for (const t of tokens) {
      if (plan.title.toLowerCase().includes(t)) score += 20;
      else if (haystack.includes(t)) score += 8;
    }

    if (score > 0) {
      scored.push({ ...plan, matchScore: score });
    }
  }

  scored.sort((a, b) => b.matchScore - a.matchScore);
  return {
    matches: scored.slice(0, 10),
    total: scored.length,
  };
}

async function getPlanDetails(uid, planId) {
  if (!isSafeId(planId)) {
    throw Object.assign(new Error("Invalid plan ID."), { statusCode: 400 });
  }
  const root = userRoot(uid);
  const contRef = root.collection("continuityPlans").doc(planId);
  const contSnap = await contRef.get();

  if (contSnap.exists) {
    const [msSnap, decSnap, actSnap, refSnap] = await Promise.all([
      contRef.collection("milestones").orderBy("order", "asc").get(),
      contRef.collection("decisions").orderBy("createdAt", "desc").limit(20).get(),
      contRef.collection("activities").orderBy("createdAt", "desc").limit(20).get(),
      contRef.collection("references").orderBy("attachedAt", "desc").limit(20).get(),
    ]);
    const plan = serializePlan(contSnap);
    const milestones = msSnap.docs.map(serializeMilestone);
    return {
      sourceCollection: "continuityPlans",
      plan: normalizePlanSummaryFromContinuity(plan, milestones),
      decisions: decSnap.docs.map(serializeDecision),
      activities: actSnap.docs.map(serializeActivity),
      references: refSnap.docs.map(serializeReference),
      href: `/plan/${planId}`,
    };
  }

  const projRef = root.collection("planningProjects").doc(planId);
  const projSnap = await projRef.get();
  if (projSnap.exists) {
    const [msSnap, tasksSnap] = await Promise.all([
      projRef.collection("milestones").orderBy("order", "asc").get(),
      projRef.collection("tasks").orderBy("order", "asc").limit(60).get(),
    ]);
    const plan = serializePlanningProject(projSnap);
    const milestones = msSnap.docs.map(serializePlanningMilestone);
    const tasks = tasksSnap.docs.map(serializePlanningTask);
    return {
      sourceCollection: "planningProjects",
      plan: {
        ...normalizePlanSummaryFromPlanning(plan),
        milestones: milestones.map((m) => ({
          id: m.id,
          title: m.title,
          description: m.description,
          status: m.status,
          dueDate: m.dueDate,
          order: m.order,
        })),
      },
      tasks,
      href: `/planning/${planId}`,
    };
  }

  return null;
}

async function getUpcomingDeadlines(uid, { daysAhead = 30 } = {}) {
  const { plans } = await listPlans(uid, { limit: 60 });
  const nowMs = Date.now();
  const horizonMs = nowMs + Math.max(1, Number(daysAhead) || 30) * 86400 * 1000;
  const deadlines = [];

  for (const plan of plans) {
    if (plan.status === "completed" || plan.status === "archived") continue;
    if (plan.targetDate) {
      const ts = new Date(plan.targetDate).getTime();
      if (Number.isFinite(ts) && ts <= horizonMs) {
        deadlines.push({
          type: "plan_target",
          planId: plan.id,
          planTitle: plan.title,
          dueDate: plan.targetDate,
          overdue: ts < nowMs - 86400000,
          status: plan.status,
          href: plan.href,
        });
      }
    }
    for (const ms of plan.milestones || []) {
      if (ms.status === "completed" || !ms.dueDate) continue;
      const ts = new Date(ms.dueDate).getTime();
      if (Number.isFinite(ts) && ts <= horizonMs) {
        deadlines.push({
          type: "milestone_due",
          planId: plan.id,
          planTitle: plan.title,
          milestoneId: ms.id,
          milestoneTitle: ms.title,
          dueDate: ms.dueDate,
          overdue: ts < nowMs - 86400000,
          href: plan.href,
        });
      }
    }
  }

  deadlines.sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  return { deadlines };
}

async function createPlan(uid, input = {}, { idempotencyKey } = {}) {
  const title = clipInline(input.title || input.name, 160);
  if (!title) {
    throw Object.assign(new Error("Plan title is required."), { statusCode: 400 });
  }

  const root = userRoot(uid);
  const col = root.collection("continuityPlans");

  if (idempotencyKey) {
    const existing = await findByIdempotencyKey(col, idempotencyKey);
    if (existing) {
      const p = serializePlan(existing);
      return { plan: normalizePlanSummaryFromContinuity(p), deduplicated: true, href: `/plan/${p.id}` };
    }
  }

  const description = clip(input.description || "", 2000);
  const desiredOutcome = clip(input.desiredOutcome || input.objective || "", 500);
  const category = VALID_CATEGORIES.has(input.category) ? input.category : "personal";
  const customCategoryLabel = category === "custom" ? clipInline(input.customCategoryLabel, 60) : "";
  const status = input.status === "upcoming" ? "upcoming" : "active";
  const targetDate = input.targetDate ? clipInline(input.targetDate, 32) : null;
  const nextAction = clip(input.nextAction || "", 300);
  const notes = clip(input.notes || "", 6000);
  const checkInPreference = VALID_CHECKIN_PREFS.has(input.checkInPreference)
    ? input.checkInPreference
    : "every_2_days";
  const reminderSettings = normalizeReminderSettings(input.reminderSettings);

  const rawMilestones = Array.isArray(input.milestones) ? input.milestones : [];
  const cleanMilestones = rawMilestones
    .map((m, idx) => {
      const mTitle = clipInline(typeof m === "string" ? m : m?.title, 200);
      if (!mTitle) return null;
      return {
        id: newId("pms"),
        uid,
        title: mTitle,
        description: typeof m === "object" ? clip(m?.description || "", 500) : "",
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
  const planRef = col.doc(planId);
  const initialSummary = buildDeterministicSummary({
    plan: { title, description, desiredOutcome, nextAction, nextActionCompleted: false },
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
    lastActivitySummary: `Created plan "${title}" via JARVIS`,
    checkInPreference,
    reminderSettings,
    continuitySummary: {
      ...initialSummary,
      generatedAt: serverTs(),
    },
    ...(idempotencyKey ? { idempotencyKey: clipInline(idempotencyKey, 120) } : {}),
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
    summary: `Created plan "${title}"${cleanMilestones.length ? ` with ${cleanMilestones.length} milestone(s)` : ""} via JARVIS.`,
    source: "jarvis",
    sourceId: planId,
  });

  await recordActivity(uid, {
    workspace: "planning",
    action: "created",
    entityId: planId,
    entityTitle: title,
    summary: desiredOutcome || description || "Created plan via JARVIS",
    href: `/plan/${planId}`,
  });

  await logContinuityAnalytics(uid, "plan_created", { planId, category, source: "jarvis" });
  await syncReminderSubscriptionIndex(uid);

  const verifiedSnap = await planRef.get();
  if (!verifiedSnap.exists) {
    throw new Error("Plan creation could not be verified.");
  }
  const verifiedMsSnap = await planRef.collection("milestones").orderBy("order", "asc").get();
  const plan = serializePlan(verifiedSnap);
  return {
    verified: true,
    plan: normalizePlanSummaryFromContinuity(plan, verifiedMsSnap.docs.map(serializeMilestone)),
    href: `/plan/${planId}`,
  };
}

async function updatePlan(uid, planId, patchInput = {}) {
  if (!isSafeId(planId)) {
    throw Object.assign(new Error("Valid planId is required."), { statusCode: 400 });
  }
  const root = userRoot(uid);
  const contRef = root.collection("continuityPlans").doc(planId);
  const contSnap = await contRef.get();

  if (contSnap.exists) {
    const existing = serializePlan(contSnap);
    const patch = { updatedAt: serverTs() };
    let summaryMsg = "";

    if (typeof patchInput.title === "string" && patchInput.title.trim()) {
      patch.title = clipInline(patchInput.title, 160);
    }
    if (typeof patchInput.description === "string") {
      patch.description = clip(patchInput.description, 2000);
    }
    if (typeof patchInput.desiredOutcome === "string") {
      patch.desiredOutcome = clip(patchInput.desiredOutcome, 500);
    }
    if (VALID_CATEGORIES.has(patchInput.category)) {
      patch.category = patchInput.category;
    }
    if (patchInput.targetDate !== undefined) {
      patch.targetDate = patchInput.targetDate ? clipInline(patchInput.targetDate, 32) : null;
    }
    if (typeof patchInput.nextAction === "string") {
      patch.nextAction = clip(patchInput.nextAction, 300);
      patch.nextActionCompleted = false;
      summaryMsg = `Updated next action: ${patch.nextAction || "cleared"}`;
    }
    if (typeof patchInput.nextActionCompleted === "boolean") {
      patch.nextActionCompleted = patchInput.nextActionCompleted;
      summaryMsg = patchInput.nextActionCompleted
        ? `Completed next action: ${existing.nextAction || "action"}`
        : "Reopened next action";
    }
    if (typeof patchInput.notes === "string") {
      patch.notes = clip(patchInput.notes, 6000);
      summaryMsg = "Updated plan notes";
    }
    if (VALID_PLAN_STATUSES.has(patchInput.status) && patchInput.status !== "archived") {
      patch.status = patchInput.status;
      if (patchInput.status === "completed") {
        patch.completedAt = serverTs();
        patch.progressPct = 100;
      }
      summaryMsg = `Marked plan ${patchInput.status}`;
    }

    if (summaryMsg) {
      patch.lastMeaningfulActivityAt = serverTs();
      patch.lastActivitySummary = summaryMsg;
    }

    await contRef.update(patch);
    if (summaryMsg) {
      await appendPlanActivity(uid, planId, {
        type: "plan_updated",
        summary: `${summaryMsg} (via JARVIS)`,
        source: "jarvis",
      });
    }
    await syncReminderSubscriptionIndex(uid);

    const verified = await contRef.get();
    return {
      verified: verified.exists,
      plan: normalizePlanSummaryFromContinuity(serializePlan(verified)),
      href: `/plan/${planId}`,
    };
  }

  // Fallback for planningProjects
  const projRef = root.collection("planningProjects").doc(planId);
  const projSnap = await projRef.get();
  if (!projSnap.exists) {
    throw Object.assign(new Error("Plan not found."), { statusCode: 404 });
  }
  const updates = { updatedAt: serverTs() };
  if (typeof patchInput.title === "string" && patchInput.title.trim()) {
    updates.name = clipInline(patchInput.title, 200);
  }
  if (typeof patchInput.description === "string") updates.description = clip(patchInput.description, 6000);
  if (typeof patchInput.desiredOutcome === "string") updates.objective = clip(patchInput.desiredOutcome, 1200);
  if (patchInput.targetDate !== undefined) {
    updates.targetDate = patchInput.targetDate ? clipInline(patchInput.targetDate, 20) : null;
  }
  if (["active", "paused", "completed"].includes(patchInput.status)) {
    updates.status = patchInput.status;
  }
  await projRef.update(updates);
  const verified = await projRef.get();
  return {
    verified: verified.exists,
    plan: normalizePlanSummaryFromPlanning(serializePlanningProject(verified)),
    href: `/planning/${planId}`,
  };
}

async function addPlanMilestones(uid, planId, milestonesInput = []) {
  if (!isSafeId(planId)) {
    throw Object.assign(new Error("Valid planId is required."), { statusCode: 400 });
  }
  if (!Array.isArray(milestonesInput) || milestonesInput.length === 0) {
    throw Object.assign(new Error("At least one milestone is required."), { statusCode: 400 });
  }

  const root = userRoot(uid);
  const contRef = root.collection("continuityPlans").doc(planId);
  const contSnap = await contRef.get();

  if (contSnap.exists) {
    const existingPlan = serializePlan(contSnap);
    const baseOrder = existingPlan.milestoneCount || 0;
    const added = [];

    for (let i = 0; i < Math.min(milestonesInput.length, 15); i++) {
      const m = milestonesInput[i];
      const title = clipInline(typeof m === "string" ? m : m?.title, 200);
      if (!title) continue;
      const msId = newId("pms");
      await contRef.collection("milestones").doc(msId).set({
        id: msId,
        uid,
        title,
        description: typeof m === "object" ? clip(m?.description || "", 500) : "",
        status: "pending",
        dueDate: typeof m === "object" && m?.dueDate ? clipInline(m.dueDate, 32) : null,
        order: baseOrder + added.length,
        completedAt: null,
        createdAt: serverTs(),
        updatedAt: serverTs(),
      });
      const saved = await contRef.collection("milestones").doc(msId).get();
      if (saved.exists) added.push(serializeMilestone(saved));
    }

    if (added.length === 0) {
      throw Object.assign(new Error("No valid milestone titles were provided."), { statusCode: 400 });
    }

    const stats = await recomputeMilestoneStats(uid, planId);
    await contRef.update({
      lastMeaningfulActivityAt: serverTs(),
      lastActivitySummary: `Added ${added.length} milestone(s) via JARVIS`,
      updatedAt: serverTs(),
    });
    await appendPlanActivity(uid, planId, {
      type: "milestone_added",
      summary: `Added ${added.length} milestone(s): ${added.map((m) => m.title).join(", ")}`,
      source: "jarvis",
    });

    return {
      verified: true,
      planId,
      planTitle: existingPlan.title,
      addedMilestones: added,
      stats,
      href: `/plan/${planId}`,
    };
  }

  // Fallback for planningProjects
  const projRef = root.collection("planningProjects").doc(planId);
  const projSnap = await projRef.get();
  if (!projSnap.exists) {
    throw Object.assign(new Error("Plan not found."), { statusCode: 404 });
  }
  const existing = serializePlanningProject(projSnap);
  const baseOrder = existing.milestoneCount || 0;
  const added = [];
  for (let i = 0; i < Math.min(milestonesInput.length, 15); i++) {
    const m = milestonesInput[i];
    const title = clipInline(typeof m === "string" ? m : m?.title, 240);
    if (!title) continue;
    const msId = newId("ms");
    await projRef.collection("milestones").doc(msId).set({
      id: msId,
      uid,
      phaseId: null,
      title,
      description: typeof m === "object" ? clip(m?.description || "", 1200) : "",
      dueDate: typeof m === "object" && m?.dueDate ? clipInline(m.dueDate, 20) : null,
      status: "pending",
      criteria: null,
      order: baseOrder + added.length + 1,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });
    const saved = await projRef.collection("milestones").doc(msId).get();
    if (saved.exists) added.push(serializePlanningMilestone(saved));
  }
  await projRef.update({
    milestoneCount: (existing.milestoneCount || 0) + added.length,
    updatedAt: serverTs(),
  });
  return {
    verified: added.length > 0,
    planId,
    planTitle: existing.name,
    addedMilestones: added,
    href: `/planning/${planId}`,
  };
}

async function updateMilestone(uid, planId, milestoneId, patchInput = {}) {
  if (!isSafeId(planId) || !isSafeId(milestoneId)) {
    throw Object.assign(new Error("Valid planId and milestoneId are required."), { statusCode: 400 });
  }
  const root = userRoot(uid);
  const contRef = root.collection("continuityPlans").doc(planId);
  const contSnap = await contRef.get();

  if (contSnap.exists) {
    const msRef = contRef.collection("milestones").doc(milestoneId);
    const msSnap = await msRef.get();
    if (!msSnap.exists) {
      throw Object.assign(new Error("Milestone not found."), { statusCode: 404 });
    }
    const current = serializeMilestone(msSnap);
    const patch = { updatedAt: serverTs() };
    if (typeof patchInput.title === "string" && patchInput.title.trim()) {
      patch.title = clipInline(patchInput.title, 200);
    }
    if (typeof patchInput.description === "string") {
      patch.description = clip(patchInput.description, 500);
    }
    if (patchInput.dueDate !== undefined) {
      patch.dueDate = patchInput.dueDate ? clipInline(patchInput.dueDate, 32) : null;
    }
    if (patchInput.status === "completed" || patchInput.status === "pending") {
      patch.status = patchInput.status;
      patch.completedAt = patchInput.status === "completed" ? serverTs() : null;
    }

    await msRef.update(patch);
    const stats = await recomputeMilestoneStats(uid, planId);
    const summaryText =
      patch.status === "completed"
        ? `Completed milestone: ${patch.title || current.title}`
        : patch.status === "pending"
        ? `Reopened milestone: ${patch.title || current.title}`
        : `Updated milestone: ${patch.title || current.title}`;

    await contRef.update({
      lastMeaningfulActivityAt: serverTs(),
      lastActivitySummary: summaryText,
      updatedAt: serverTs(),
    });
    await appendPlanActivity(uid, planId, {
      type: patch.status === "completed" ? "milestone_completed" : "milestone_updated",
      summary: `${summaryText} (via JARVIS)`,
      source: "jarvis",
    });

    const verified = await msRef.get();
    return {
      verified: verified.exists,
      milestone: serializeMilestone(verified),
      stats,
      href: `/plan/${planId}`,
    };
  }

  const projRef = root.collection("planningProjects").doc(planId);
  const msRef = projRef.collection("milestones").doc(milestoneId);
  const msSnap = await msRef.get();
  if (!msSnap.exists) {
    throw Object.assign(new Error("Milestone not found."), { statusCode: 404 });
  }
  const patch = { updatedAt: serverTs() };
  if (typeof patchInput.title === "string" && patchInput.title.trim()) patch.title = clipInline(patchInput.title, 240);
  if (typeof patchInput.description === "string") patch.description = clip(patchInput.description, 1200);
  if (patchInput.dueDate !== undefined) patch.dueDate = patchInput.dueDate ? clipInline(patchInput.dueDate, 20) : null;
  if (["pending", "in_progress", "completed"].includes(patchInput.status)) patch.status = patchInput.status;
  await msRef.update(patch);
  const verified = await msRef.get();
  return {
    verified: verified.exists,
    milestone: serializePlanningMilestone(verified),
    href: `/planning/${planId}`,
  };
}

async function addPlanNote(uid, planId, noteText, { append = true } = {}) {
  const cleanNote = clip(noteText, 3000);
  if (!cleanNote) {
    throw Object.assign(new Error("Note text cannot be empty."), { statusCode: 400 });
  }
  const existing = await getPlanDetails(uid, planId);
  if (!existing) {
    throw Object.assign(new Error("Plan not found."), { statusCode: 404 });
  }
  const nextNotes =
    append && existing.plan.notes
      ? clip(`${existing.plan.notes}\n\n${cleanNote}`, 6000)
      : cleanNote;
  return updatePlan(uid, planId, { notes: nextNotes });
}

module.exports = {
  listPlans,
  searchPlans,
  getPlanDetails,
  getUpcomingDeadlines,
  createPlan,
  updatePlan,
  addPlanMilestones,
  updateMilestone,
  addPlanNote,
};
