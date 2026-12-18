/**
 * JARVIS Predictive Intelligence, Project Watcher, Follow-ups,
 * Situation Awareness, Catch-up ("What Did I Miss?"), and Goal-to-Action Engine.
 *
 * All outputs are strictly grounded in verified Firestore records for the
 * authenticated user. Never fabricates data and never mutates external state
 * without explicit user authorization.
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
const dashboardAdapter = require("./adapters/dashboard");
const plansAdapter = require("./adapters/plans");
const planningAdapter = require("./adapters/planning");
const researchAdapter = require("./adapters/research");
const messagesAdapter = require("./adapters/messages");
const sharedSpaceAdapter = require("./adapters/sharedSpace");
const memoryAdapter = require("./adapters/memory");

const STALLED_DAYS_THRESHOLD = 7;

function daysBetween(isoA, nowMs = Date.now()) {
  if (!isoA) return null;
  const ms = Date.parse(isoA);
  if (!Number.isFinite(ms)) return null;
  return Math.floor((nowMs - ms) / 86400_000);
}

/**
 * Project Watcher: Monitors active continuityPlans, planningProjects, and researchProjects.
 */
async function getProjectWatcherReport(uid, { stalledDays = STALLED_DAYS_THRESHOLD } = {}) {
  const [plansRes, planningRes, researchRes] = await Promise.all([
    plansAdapter.listPlans(uid, { limit: 30 }).catch(() => ({ plans: [] })),
    planningAdapter.listPlanningProjects(uid, { limit: 20 }).catch(() => ({ projects: [] })),
    researchAdapter.listResearchProjects(uid, { limit: 20 }).catch(() => ({ projects: [] })),
  ]);

  const nowMs = Date.now();
  const todayIso = new Date(nowMs).toISOString().slice(0, 10);
  const projects = [];
  const delayed = [];
  const stalled = [];

  for (const p of plansRes.plans || []) {
    if (p.status === "completed" || p.status === "archived") continue;
    const daysSinceUpdate = daysBetween(p.updatedAt, nowMs);
    const isOverdue = Boolean(p.targetDate && p.targetDate < todayIso && p.progressPct < 100);
    const overdueMilestones = (p.milestones || []).filter(
      (m) => m.status !== "completed" && m.dueDate && m.dueDate < todayIso
    );
    const isStalled = daysSinceUpdate !== null && daysSinceUpdate >= stalledDays && p.status === "active";

    const entry = {
      id: p.id,
      type: "plan",
      title: p.title,
      status: p.status,
      progressPct: p.progressPct || 0,
      targetDate: p.targetDate || null,
      incompleteMilestones: p.incompleteMilestonesCount || 0,
      nextAction: p.nextAction || null,
      daysSinceUpdate,
      isOverdue: isOverdue || overdueMilestones.length > 0,
      overdueMilestoneCount: overdueMilestones.length,
      isStalled,
      href: p.href,
      updatedAt: p.updatedAt,
    };
    projects.push(entry);
    if (entry.isOverdue) delayed.push(entry);
    if (entry.isStalled) stalled.push(entry);
  }

  for (const pp of planningRes.projects || []) {
    if (pp.status === "completed" || pp.status === "archived") continue;
    const daysSinceUpdate = daysBetween(pp.updatedAt, nowMs);
    const isOverdue = Boolean(pp.targetDate && pp.targetDate < todayIso && pp.progressPct < 100);
    const isStalled = daysSinceUpdate !== null && daysSinceUpdate >= stalledDays && pp.status === "active";
    const entry = {
      id: pp.id,
      type: "planning_project",
      title: pp.name,
      status: pp.status,
      progressPct: pp.progressPct || 0,
      targetDate: pp.targetDate || null,
      incompleteTasks: Math.max(0, (pp.taskCount || 0) - (pp.completedTaskCount || 0)),
      daysSinceUpdate,
      isOverdue,
      isStalled,
      href: pp.href,
      updatedAt: pp.updatedAt,
    };
    projects.push(entry);
    if (entry.isOverdue) delayed.push(entry);
    if (entry.isStalled) stalled.push(entry);
  }

  for (const rp of researchRes.projects || []) {
    if (rp.status === "completed" || rp.status === "archived") continue;
    const daysSinceUpdate = daysBetween(rp.updatedAt, nowMs);
    const isStalled = daysSinceUpdate !== null && daysSinceUpdate >= stalledDays && rp.status === "active";
    const entry = {
      id: rp.id,
      type: "research_project",
      title: rp.name,
      status: rp.status,
      progressPct: rp.progressPct || 0,
      sourceCount: rp.sourceCount || 0,
      noteCount: rp.noteCount || 0,
      daysSinceUpdate,
      isOverdue: false,
      isStalled,
      href: rp.href,
      updatedAt: rp.updatedAt,
    };
    projects.push(entry);
    if (entry.isStalled) stalled.push(entry);
  }

  return {
    totalActive: projects.length,
    delayedCount: delayed.length,
    stalledCount: stalled.length,
    projects,
    delayed,
    stalled,
  };
}

/**
 * Predictive Jarvis: Generates deduplicated, cooldown-aware proactive suggestions.
 */
async function generatePredictiveInsights(uid, { timeZone, respectDismissals = true } = {}) {
  const [watcher, deadlinesRes, dismissedSnap, followUps] = await Promise.all([
    getProjectWatcherReport(uid),
    plansAdapter.getUpcomingDeadlines(uid, { daysAhead: 14 }).catch(() => ({ deadlines: [] })),
    respectDismissals
      ? userRoot(uid).collection("jarvisSuggestions").limit(50).get().catch(() => ({ docs: [] }))
      : Promise.resolve({ docs: [] }),
    listFollowUps(uid, { status: "pending", limit: 15 }).catch(() => ({ followUps: [] })),
  ]);

  const dismissedMap = new Map();
  const nowMs = Date.now();
  for (const d of dismissedSnap.docs) {
    const data = d.data() || {};
    if (data.dismissedAt) dismissedMap.set(d.id, "dismissed");
    if (data.snoozedUntil && Date.parse(data.snoozedUntil) > nowMs) {
      dismissedMap.set(d.id, "snoozed");
    }
  }

  const candidates = [];

  // 1. Overdue or upcoming deadlines
  for (const dl of (deadlinesRes.deadlines || []).slice(0, 4)) {
    const id = `pred_deadline_${dl.planId}_${dl.milestoneId || "plan"}`;
    candidates.push({
      id,
      type: dl.overdue ? "overdue_deadline" : "upcoming_deadline",
      priority: dl.overdue ? "high" : "medium",
      module: "plans",
      title: dl.milestoneTitle
        ? `${dl.overdue ? "Overdue" : "Upcoming"}: ${dl.milestoneTitle}`
        : `${dl.overdue ? "Overdue" : "Target date"}: ${dl.planTitle}`,
      reason: dl.overdue
        ? `"${dl.milestoneTitle || dl.planTitle}" was due on ${dl.dueDate}.`
        : `"${dl.milestoneTitle || dl.planTitle}" is due on ${dl.dueDate}.`,
      href: dl.href,
      suggestedAction: `Review "${dl.planTitle}" and complete the next milestone.`,
    });
  }

  // 2. Stalled / inactive projects (> 7 days without update)
  for (const st of watcher.stalled.slice(0, 3)) {
    const id = `pred_stalled_${st.type}_${st.id}`;
    candidates.push({
      id,
      type: "stalled_project",
      priority: "medium",
      module: st.type === "research_project" ? "research" : "plans",
      title: `Inactive project: ${st.title}`,
      reason: `No updates recorded for ${st.daysSinceUpdate} days (${st.progressPct}% complete).`,
      href: st.href,
      suggestedAction: st.nextAction
        ? `Resume with next action: "${st.nextAction}"`
        : `Open "${st.title}" and set a concrete next step.`,
    });
  }

  // 3. Pending follow-ups
  for (const fu of (followUps.followUps || []).slice(0, 2)) {
    const id = `pred_followup_${fu.id}`;
    candidates.push({
      id,
      type: "pending_followup",
      priority: fu.priority || "medium",
      module: fu.module || "follow_ups",
      title: `Follow-up: ${fu.title}`,
      reason: fu.reason || (fu.waitingOn ? `Waiting on ${fu.waitingOn}.` : "Pending follow-up action."),
      href: fu.href || "/jarvis",
      suggestedAction: fu.suggestedAction || "Review and decide whether to follow up.",
    });
  }

  const filtered = candidates.filter((c) => !dismissedMap.has(c.id));

  return {
    suggestions: filtered.slice(0, 6),
    totalCandidates: candidates.length,
    suppressedCount: candidates.length - filtered.length,
  };
}

async function dismissSuggestion(uid, suggestionId, { snoozeHours = 0 } = {}) {
  if (!isSafeId(suggestionId)) {
    throw Object.assign(new Error("Invalid suggestionId."), { statusCode: 400 });
  }
  const ref = userRoot(uid).collection("jarvisSuggestions").doc(suggestionId);
  if (snoozeHours > 0) {
    const snoozedUntil = new Date(Date.now() + Math.min(720, snoozeHours) * 3600_000).toISOString();
    await ref.set({ id: suggestionId, uid, snoozedUntil, updatedAt: serverTs() }, { merge: true });
    return { id: suggestionId, status: "snoozed", snoozedUntil };
  }
  await ref.set({ id: suggestionId, uid, dismissedAt: new Date().toISOString(), updatedAt: serverTs() }, { merge: true });
  return { id: suggestionId, status: "dismissed" };
}

/**
 * Automatic Follow-ups (server-persisted, never auto-sends messages without permission)
 */
async function listFollowUps(uid, { status = "pending", limit = 20 } = {}) {
  const snap = await userRoot(uid)
    .collection("jarvisFollowUps")
    .orderBy("createdAt", "desc")
    .limit(40)
    .get()
    .catch(() => ({ docs: [] }));

  let items = snap.docs.map((d) => {
    const data = d.data() || {};
    return {
      id: d.id,
      title: data.title || "Follow-up",
      reason: data.reason || "",
      waitingOn: data.waitingOn || null,
      module: data.module || "plans",
      relatedId: data.relatedId || null,
      href: data.href || null,
      dueAt: data.dueAt || null,
      priority: data.priority || "medium",
      status: data.status || "pending",
      suggestedAction: data.suggestedAction || "",
      createdAt: toIso(data.createdAt),
      updatedAt: toIso(data.updatedAt),
    };
  });

  if (status && status !== "all") {
    items = items.filter((i) => i.status === status);
  }

  // Also detect implicit unread message follow-ups without writing duplicates
  if (status === "pending" || status === "all") {
    const threadsRes = await messagesAdapter.getMessageThreads(uid, { limit: 6 }).catch(() => ({ threads: [] }));
    for (const t of threadsRes.threads || []) {
      if (t.unreadCount > 0 && t.partner?.displayName) {
        const implicitId = `implicit_msg_${t.id}`;
        if (!items.some((x) => x.id === implicitId)) {
          items.push({
            id: implicitId,
            title: `Unread message from ${t.partner.displayName}`,
            reason: `${t.unreadCount} unread message${t.unreadCount === 1 ? "" : "s"} awaiting your reply.`,
            waitingOn: t.partner.displayName,
            module: "messages",
            relatedId: t.id,
            href: "/messages",
            dueAt: null,
            priority: "medium",
            status: "pending",
            suggestedAction: `Reply to ${t.partner.displayName} (requires your confirmation).`,
            createdAt: t.lastMessageAt || null,
            updatedAt: t.lastMessageAt || null,
            implicit: true,
          });
        }
      }
    }
  }

  return { followUps: items.slice(0, limit) };
}

async function createFollowUp(uid, input = {}) {
  const title = clipInline(input.title || "", 180);
  if (!title) {
    throw Object.assign(new Error("Follow-up title is required."), { statusCode: 400 });
  }
  const id = newId("jfu");
  const doc = {
    id,
    uid,
    title,
    reason: clip(input.reason || "", 500),
    waitingOn: input.waitingOn ? clipInline(input.waitingOn, 120) : null,
    module: clipInline(input.module || "plans", 40),
    relatedId: input.relatedId ? clipInline(input.relatedId, 120) : null,
    href: input.href ? clipInline(input.href, 200) : null,
    dueAt: input.dueAt ? clipInline(input.dueAt, 40) : null,
    priority: ["low", "medium", "high"].includes(input.priority) ? input.priority : "medium",
    status: "pending",
    suggestedAction: clipInline(input.suggestedAction || "", 240),
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };
  await userRoot(uid).collection("jarvisFollowUps").doc(id).set(doc);
  return { ...doc, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
}

async function updateFollowUpStatus(uid, followUpId, status) {
  if (!isSafeId(followUpId)) {
    throw Object.assign(new Error("Invalid followUpId."), { statusCode: 400 });
  }
  const allowed = new Set(["pending", "completed", "dismissed", "snoozed"]);
  if (!allowed.has(status)) {
    throw Object.assign(new Error("Invalid follow-up status."), { statusCode: 400 });
  }
  const ref = userRoot(uid).collection("jarvisFollowUps").doc(followUpId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw Object.assign(new Error("Follow-up not found."), { statusCode: 404 });
  }
  await ref.set({ status, updatedAt: serverTs() }, { merge: true });
  return { id: followUpId, status };
}

/**
 * Situation Awareness: Real-time situational brief for "What should I do next?"
 */
async function buildSituationAwareness(uid, { timeZone } = {}) {
  const [dashboard, watcher, deadlinesRes, memoriesRes, followUpsRes] = await Promise.all([
    dashboardAdapter.getDashboardSummary(uid, { timeZone }).catch(() => null),
    getProjectWatcherReport(uid).catch(() => ({ projects: [], delayed: [], stalled: [] })),
    plansAdapter.getUpcomingDeadlines(uid, { daysAhead: 7 }).catch(() => ({ deadlines: [] })),
    memoryAdapter.listJarvisMemories(uid, { limit: 12 }).catch(() => ({ memories: [] })),
    listFollowUps(uid, { status: "pending", limit: 8 }).catch(() => ({ followUps: [] })),
  ]);

  const recentDecisions = (memoriesRes.memories || [])
    .filter((m) => m.factType === "decision" || m.category === "decision")
    .slice(0, 5);

  const activeGoals = (watcher.projects || []).filter((p) => p.status === "active").slice(0, 6);

  return {
    generatedAt: new Date().toISOString(),
    streak: dashboard?.streak || null,
    activeGoals,
    upcomingDeadlines: (deadlinesRes.deadlines || []).slice(0, 5),
    delayedProjects: (watcher.delayed || []).slice(0, 4),
    stalledProjects: (watcher.stalled || []).slice(0, 4),
    pendingFollowUps: (followUpsRes.followUps || []).slice(0, 5),
    recentDecisions,
    skillsCompleted: dashboard?.skillsSummary?.completedLessonsCount || 0,
  };
}

/**
 * What Did I Miss?: Catch-up summary for today, week, or since_last_checkin.
 */
async function generateCatchUpSummary(uid, { period = "since_last_checkin" } = {}) {
  const validPeriod = ["today", "week", "since_last_checkin"].includes(period) ? period : "since_last_checkin";
  const nowMs = Date.now();
  let cutoffMs = nowMs - 24 * 3600_000;
  if (validPeriod === "week") {
    cutoffMs = nowMs - 7 * 86400_000;
  } else if (validPeriod === "since_last_checkin") {
    const sessSnap = await userRoot(uid)
      .collection("jarvisSessions")
      .orderBy("updatedAt", "desc")
      .limit(2)
      .get()
      .catch(() => ({ docs: [] }));
    const prevDoc = sessSnap.docs[1] || sessSnap.docs[0];
    const prevIso = prevDoc ? toIso(prevDoc.data()?.updatedAt) : null;
    if (prevIso && Number.isFinite(Date.parse(prevIso))) {
      cutoffMs = Math.min(nowMs - 3600_000, Date.parse(prevIso));
    }
  }
  const cutoffIso = new Date(cutoffMs).toISOString();

  const [plansRes, researchRes, spacesRes, threadsRes, deadlinesRes, memoriesRes, followUpsRes] =
    await Promise.all([
      plansAdapter.listPlans(uid, { limit: 20 }).catch(() => ({ plans: [] })),
      researchAdapter.listResearchProjects(uid, { limit: 15 }).catch(() => ({ projects: [] })),
      sharedSpaceAdapter.getSharedSpaces(uid).catch(() => ({ spaces: [] })),
      messagesAdapter.getMessageThreads(uid, { limit: 10 }).catch(() => ({ threads: [] })),
      plansAdapter.getUpcomingDeadlines(uid, { daysAhead: 7 }).catch(() => ({ deadlines: [] })),
      memoryAdapter.listJarvisMemories(uid, { limit: 15 }).catch(() => ({ memories: [] })),
      listFollowUps(uid, { status: "pending", limit: 10 }).catch(() => ({ followUps: [] })),
    ]);

  const recentPlans = (plansRes.plans || []).filter((p) => p.updatedAt && p.updatedAt >= cutoffIso);
  const recentResearch = (researchRes.projects || []).filter((r) => r.updatedAt && r.updatedAt >= cutoffIso);
  const recentSpaces = (spacesRes.spaces || []).filter((s) => s.updatedAt && s.updatedAt >= cutoffIso);
  const unreadThreads = (threadsRes.threads || []).filter((t) => t.unreadCount > 0);
  const recentDecisions = (memoriesRes.memories || []).filter(
    (m) => (m.factType === "decision" || m.category === "decision") && (!m.updatedAt || m.updatedAt >= cutoffIso)
  );

  return {
    period: validPeriod,
    since: cutoffIso,
    changes: {
      updatedPlans: recentPlans.slice(0, 6),
      updatedResearch: recentResearch.slice(0, 5),
      updatedSharedSpaces: recentSpaces.slice(0, 5),
      unreadMessages: unreadThreads.slice(0, 5),
      upcomingDeadlines: (deadlinesRes.deadlines || []).slice(0, 5),
      recentDecisions: recentDecisions.slice(0, 5),
      pendingFollowUps: (followUpsRes.followUps || []).slice(0, 5),
    },
  };
}

module.exports = {
  getProjectWatcherReport,
  generatePredictiveInsights,
  dismissSuggestion,
  listFollowUps,
  createFollowUp,
  updateFollowUpStatus,
  buildSituationAwareness,
  generateCatchUpSummary,
};
