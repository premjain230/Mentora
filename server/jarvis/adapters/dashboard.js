/**
 * JARVIS Personal Context Engine — Dashboard Adapter
 *
 * Reads real, verified user workspace data across dashboard modules.
 * Never fabricates statistics or activities.
 */

const { userRoot, toIso } = require("../../workspace/common");
const { serializePlan } = require("../../workspace/continuity");
const { serializePlan: serializePlanningProject } = require("../../workspace/planning");
const { serializeProject: serializeResearch } = require("../../workspace/research");
const { serializeChat } = require("../../workspace/chat");
const { serializeProgress } = require("../../skills/progress");
const { serializeSkillProject } = require("../../skills/projects");
const { getUserStreakState, sanitizeTimeZone } = require("../../workspace/streaks");
const { getVerifiedCrucibleStats } = require("../../workspace/social");

async function getDashboardSummary(uid, { timeZone } = {}) {
  const root = userRoot(uid);
  const tz = timeZone ? sanitizeTimeZone(timeZone) : undefined;

  const [
    continuitySnap,
    planningSnap,
    researchSnap,
    chatsSnap,
    activitySnap,
    skillProgressSnap,
    skillProjectsSnap,
    masteryCountSnap,
    learningProfileSnap,
    userSnap,
  ] = await Promise.all([
    root.collection("continuityPlans").orderBy("updatedAt", "desc").limit(15).get().catch(() => ({ docs: [] })),
    root.collection("planningProjects").orderBy("updatedAt", "desc").limit(10).get().catch(() => ({ docs: [] })),
    root.collection("researchProjects").orderBy("updatedAt", "desc").limit(8).get().catch(() => ({ docs: [] })),
    root.collection("workspaceChats").orderBy("updatedAt", "desc").limit(10).get().catch(() => ({ docs: [] })),
    root.collection("workspaceActivity").orderBy("createdAt", "desc").limit(15).get().catch(() => ({ docs: [] })),
    root.collection("skillProgress").get().catch(() => ({ docs: [] })),
    root.collection("skillProjects").orderBy("updatedAt", "desc").limit(8).get().catch(() => ({ docs: [] })),
    root.collection("mastery").count().get().catch(() => ({ data: () => ({ count: 0 }) })),
    root.collection("learning").doc("profile").get().catch(() => null),
    root.get().catch(() => null),
  ]);

  const userDoc = userSnap?.exists ? userSnap.data() || {} : {};
  const studyProfile = learningProfileSnap?.exists ? learningProfileSnap.data() || {} : null;

  const continuityPlans = (continuitySnap.docs || [])
    .map(serializePlan)
    .filter((p) => p.status !== "archived");

  const structuredPlans = (planningSnap.docs || [])
    .map(serializePlanningProject)
    .filter((p) => p.status !== "archived");

  const recentResearch = (researchSnap.docs || [])
    .map(serializeResearch)
    .filter((p) => p.status !== "archived")
    .slice(0, 5);

  const recentChats = (chatsSnap.docs || [])
    .map(serializeChat)
    .filter((c) => !c.archived)
    .slice(0, 5);

  const skillsProgress = (skillProgressSnap.docs || []).map(serializeProgress);
  const completedLessonsCount = skillsProgress.reduce(
    (sum, p) => sum + (p.completedLessonIds?.length || 0),
    0
  );
  const activeSkillProjects = (skillProjectsSnap.docs || [])
    .map((d) => serializeSkillProject(d))
    .filter((p) => p.status !== "archived");

  const recentActivity = (activitySnap.docs || []).map((d) => {
    const data = d.data() || {};
    return {
      id: data.id || d.id,
      workspace: data.workspace || "workspace",
      action: data.action || "updated",
      entityId: data.entityId || "",
      entityTitle: data.entityTitle || "",
      summary: data.summary || "",
      href: data.href || "/home",
      createdAt: toIso(data.createdAt),
    };
  });

  const [streak, crucibleStats] = await Promise.all([
    getUserStreakState(uid, tz || userDoc.timezone, { skipLostEmail: true }).catch(() => null),
    getVerifiedCrucibleStats(uid, userDoc).catch(() => null),
  ]);

  const activeContinuityPlans = continuityPlans.filter((p) => p.status === "active");
  const upcomingContinuityPlans = continuityPlans.filter((p) => p.status === "upcoming");
  const incompleteMilestonesCount = continuityPlans.reduce(
    (sum, p) => sum + Math.max(0, (p.milestoneCount || 0) - (p.completedMilestoneCount || 0)),
    0
  );

  return {
    module: "dashboard",
    profile: {
      displayName: userDoc.displayName || userDoc.name || null,
      occupationRole: userDoc.occupationRole || userDoc.role || null,
      primaryGoal: userDoc.primaryGoal || userDoc.goal || null,
      headline: userDoc.headline || null,
    },
    streak,
    crucibleStats,
    plansSummary: {
      totalPlans: continuityPlans.length + structuredPlans.length,
      activeCount: activeContinuityPlans.length + structuredPlans.filter((p) => p.status === "active").length,
      upcomingCount: upcomingContinuityPlans.length,
      incompleteMilestonesCount,
      plans: continuityPlans.slice(0, 6).map((p) => ({
        id: p.id,
        title: p.title,
        status: p.status,
        progressPct: p.progressPct,
        nextAction: p.nextAction,
        nextActionCompleted: p.nextActionCompleted,
        targetDate: p.targetDate,
        incompleteMilestones: Math.max(0, p.milestoneCount - p.completedMilestoneCount),
        href: `/plan/${p.id}`,
      })),
    },
    skillsSummary: {
      enrolledPathsCount: skillsProgress.length,
      completedLessonsCount,
      activeProjectsCount: activeSkillProjects.length,
      paths: skillsProgress.slice(0, 6).map((p) => ({
        pathId: p.pathId,
        categoryId: p.categoryId,
        completedCount: p.completedLessonIds.length,
        currentLessonId: p.currentLessonId,
        xp: p.xp,
        href: `/skills/${p.categoryId}/${p.pathId}`,
      })),
    },
    studySummary: {
      masteredConceptsCount: masteryCountSnap?.data?.()?.count || 0,
      hasStudyProfile: Boolean(studyProfile?.onboardingComplete || studyProfile?.trackId),
      trackName: studyProfile?.trackName || userDoc.exam || null,
    },
    recentChats: recentChats.map((c) => ({
      id: c.id,
      title: c.title,
      mode: c.mode,
      updatedAt: c.updatedAt,
      href: `/chat?chatId=${encodeURIComponent(c.id)}`,
    })),
    recentResearch: recentResearch.map((r) => ({
      id: r.id,
      name: r.name,
      status: r.status,
      href: `/research/${r.id}`,
    })),
    recentActivity: recentActivity.slice(0, 8),
    sources: [
      { module: "dashboard", label: "Workspace Dashboard", href: "/home" },
      { module: "plans", label: "My Plans", href: "/plan" },
      { module: "skills", label: "Skills Hub", href: "/skills" },
    ],
  };
}

module.exports = {
  getDashboardSummary,
};
