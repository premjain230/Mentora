/**
 * JARVIS Daily Intelligence Briefing
 *
 * Answers three core questions using ONLY real user records:
 *   1. What matters today?
 *   2. Why does it matter?
 *   3. What should I do next?
 *
 * Supports daily, weekly, and user-requested briefings, plus
 * user-configurable schedule & quiet-hours preferences.
 */

const { userRoot, serverTs, toIso, clipInline } = require("../workspace/common");
const dashboardAdapter = require("./adapters/dashboard");
const plansAdapter = require("./adapters/plans");
const intelligence = require("./intelligence");
const { listCommitments } = require("./commitments");

async function getBriefingPreferences(uid) {
  const snap = await userRoot(uid).collection("jarvisPreferences").doc("briefing").get().catch(() => null);
  const data = snap?.exists ? snap.data() || {} : {};
  return {
    enabled: data.enabled !== false,
    frequency: ["daily", "weekly", "off"].includes(data.frequency) ? data.frequency : "daily",
    quietHoursStart: data.quietHoursStart || "22:00",
    quietHoursEnd: data.quietHoursEnd || "07:00",
    timeZone: data.timeZone || "UTC",
  };
}

async function updateBriefingPreferences(uid, patch = {}) {
  const current = await getBriefingPreferences(uid);
  const next = {
    uid,
    enabled: typeof patch.enabled === "boolean" ? patch.enabled : current.enabled,
    frequency: ["daily", "weekly", "off"].includes(patch.frequency) ? patch.frequency : current.frequency,
    quietHoursStart: clipInline(patch.quietHoursStart || current.quietHoursStart, 10),
    quietHoursEnd: clipInline(patch.quietHoursEnd || current.quietHoursEnd, 10),
    timeZone: clipInline(patch.timeZone || current.timeZone, 64),
    updatedAt: serverTs(),
  };
  await userRoot(uid).collection("jarvisPreferences").doc("briefing").set(next, { merge: true });
  return next;
}

async function generateBriefing(uid, { period = "daily", timeZone, forceRefresh = false } = {}) {
  const cleanPeriod = period === "weekly" ? "weekly" : "daily";
  const dateKey = `${cleanPeriod}_${new Date().toISOString().slice(0, 10)}`;

  if (!forceRefresh) {
    const cachedSnap = await userRoot(uid).collection("jarvisBriefings").doc(dateKey).get().catch(() => null);
    if (cachedSnap?.exists) {
      const cached = cachedSnap.data();
      return { ...cached, cached: true, createdAt: toIso(cached.createdAt) };
    }
  }

  const daysAhead = cleanPeriod === "weekly" ? 7 : 3;
  const [dashboard, deadlinesRes, watcher, commitmentsRes, catchUp] = await Promise.all([
    dashboardAdapter.getDashboardSummary(uid, { timeZone }).catch(() => null),
    plansAdapter.getUpcomingDeadlines(uid, { daysAhead }).catch(() => ({ deadlines: [] })),
    intelligence.getProjectWatcherReport(uid).catch(() => ({ projects: [], delayed: [], stalled: [] })),
    listCommitments(uid, { includeCompleted: false, limit: 10 }).catch(() => ({ commitments: [] })),
    intelligence.generateCatchUpSummary(uid, { period: cleanPeriod === "weekly" ? "week" : "today" }).catch(() => null),
  ]);

  const deadlines = deadlinesRes.deadlines || [];
  const activeProjects = (watcher.projects || []).filter((p) => p.status === "active");
  const commitments = commitmentsRes.commitments || [];

  const whatMattersToday = [];
  const whyItMatters = [];
  const nextActions = [];

  for (const dl of deadlines.slice(0, 3)) {
    const label = dl.milestoneTitle ? `${dl.milestoneTitle} (${dl.planTitle})` : dl.planTitle;
    whatMattersToday.push({
      title: label,
      type: dl.overdue ? "overdue_deadline" : "upcoming_deadline",
      dueDate: dl.dueDate,
      href: dl.href,
    });
    whyItMatters.push(
      dl.overdue
        ? `"${label}" passed its ${dl.dueDate} target date and may block downstream milestones.`
        : `"${label}" is due on ${dl.dueDate}.`
    );
    nextActions.push({
      title: `Complete or review "${label}"`,
      href: dl.href,
      priority: dl.overdue ? "high" : "medium",
    });
  }

  for (const st of (watcher.stalled || []).slice(0, 2)) {
    whatMattersToday.push({
      title: `Stalled: ${st.title}`,
      type: "stalled_project",
      href: st.href,
    });
    whyItMatters.push(`"${st.title}" has had no updates for ${st.daysSinceUpdate} days (${st.progressPct}% done).`);
    nextActions.push({
      title: st.nextAction || `Take one small step on "${st.title}"`,
      href: st.href,
      priority: "medium",
    });
  }

  for (const c of commitments.slice(0, 2)) {
    whatMattersToday.push({
      title: `Commitment: ${c.title}`,
      type: c.status,
      href: c.href || "/jarvis",
    });
    whyItMatters.push(`Tracked commitment (${c.status.replace(/_/g, " ")})${c.dueAt ? ` due ${c.dueAt}` : ""}.`);
    nextActions.push({
      title: c.nextStep || `Follow up on "${c.title}"`,
      href: c.href || "/jarvis",
      priority: c.priority || "medium",
    });
  }

  if (whatMattersToday.length === 0 && activeProjects.length > 0) {
    const top = activeProjects[0];
    whatMattersToday.push({ title: top.title, type: "active_goal", href: top.href });
    whyItMatters.push(`"${top.title}" is your active focus (${top.progressPct}% complete).`);
    nextActions.push({
      title: top.nextAction || `Continue "${top.title}"`,
      href: top.href,
      priority: "medium",
    });
  }

  const briefing = {
    id: dateKey,
    uid,
    period: cleanPeriod,
    date: new Date().toISOString().slice(0, 10),
    whatMattersToday,
    whyItMatters,
    nextActions,
    stats: {
      activeGoalsCount: activeProjects.length,
      upcomingDeadlinesCount: deadlines.length,
      pendingCommitmentsCount: commitments.length,
      delayedCount: watcher.delayed?.length || 0,
      streakDays: dashboard?.streak?.currentStreak || 0,
      recentUpdatesCount:
        (catchUp?.changes?.updatedPlans?.length || 0) + (catchUp?.changes?.updatedResearch?.length || 0),
    },
    createdAt: serverTs(),
  };

  await userRoot(uid).collection("jarvisBriefings").doc(dateKey).set(briefing, { merge: true });
  return { ...briefing, cached: false, createdAt: new Date().toISOString() };
}

module.exports = {
  getBriefingPreferences,
  updateBriefingPreferences,
  generateBriefing,
};
