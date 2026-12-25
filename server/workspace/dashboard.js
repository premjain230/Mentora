const { userRoot, toIso } = require("./common");
const { serializeProject } = require("./research");
const { serializePlan } = require("./planning");
const { serializeChat } = require("./chat");
const { serializeResource } = require("./library");
const { serializeSkillProject } = require("../skills/projects");
const { serializeProgress } = require("../skills/progress");
const { serializeStudio } = require("./studio");
const { getUserStreakState, sanitizeTimeZone } = require("./streaks");
const { getVerifiedCrucibleStats } = require("./social");

async function handleDashboardGet(req, res, decoded) {
  const uid = decoded.uid;
  const root = userRoot(uid);
  const tzParam = req.query?.tz ? sanitizeTimeZone(req.query.tz) : undefined;

  const [
    researchSnap,
    plansSnap,
    chatsSnap,
    librarySnap,
    notebooksSnap,
    activitySnap,
    skillProjectsSnap,
    skillProgressSnap,
    skillStudiosSnap,
    studyMasteryCount,
    studyPlansCount,
    prefsSnap,
    userDocSnap,
  ] = await Promise.all([
    root.collection("researchProjects").orderBy("updatedAt", "desc").limit(8).get(),
    root.collection("planningProjects").orderBy("updatedAt", "desc").limit(8).get(),
    root.collection("workspaceChats").orderBy("updatedAt", "desc").limit(8).get(),
    root.collection("libraryResources").orderBy("updatedAt", "desc").limit(8).get(),
    root.collection("notebooks").orderBy("updatedAt", "desc").limit(6).get().catch(() => ({ docs: [] })),
    root.collection("workspaceActivity").orderBy("createdAt", "desc").limit(12).get(),
    root.collection("skillProjects").orderBy("updatedAt", "desc").limit(6).get().catch(() => ({ docs: [] })),
    root.collection("skillProgress").get().catch(() => ({ docs: [] })),
    root.collection("skillStudios").orderBy("updatedAt", "desc").limit(6).get().catch(() => ({ docs: [] })),
    root.collection("mastery").count().get().catch(() => ({ data: () => ({ count: 0 }) })),
    root.collection("learning").doc("profile").get().catch(() => null),
    root.collection("preferences").doc("workspace").get().catch(() => null),
    root.get().catch(() => null),
  ]);

  const recentResearch = researchSnap.docs
    .map(serializeProject)
    .filter((p) => p.status !== "archived")
    .slice(0, 5);

  const recentPlans = plansSnap.docs
    .map(serializePlan)
    .filter((p) => p.status !== "archived")
    .slice(0, 5);

  const recentChats = chatsSnap.docs
    .map(serializeChat)
    .filter((c) => !c.archived)
    .slice(0, 5);

  const recentLibrary = librarySnap.docs
    .map((d) => serializeResource(d, false))
    .filter((r) => !r.archived)
    .slice(0, 6);

  const recentNotebooks = (notebooksSnap?.docs || [])
    .map((d) => {
      const data = d.data() || {};
      return {
        id: data.id || d.id,
        title: data.title || "Untitled Notebook",
        summary: data.summary || String(data.content || "").replace(/[#*_`>-]+/g, " ").trim().slice(0, 140),
        paperStyle: data.paperStyle || "clean",
        nodeCount: Array.isArray(data.nodes) ? data.nodes.length : 0,
        linkedPlanId: data.linkedPlanId || null,
        archived: data.archived === true,
        updatedAt: toIso(data.updatedAt),
      };
    })
    .filter((n) => !n.archived)
    .slice(0, 4);

  const recentActivity = activitySnap.docs.map((d) => {
    const data = d.data();
    return {
      id: data.id || d.id,
      uid: data.uid,
      workspace: data.workspace || "research",
      action: data.action || "updated",
      entityId: data.entityId || "",
      entityTitle: data.entityTitle || "",
      summary: data.summary || "",
      href: data.href || "/home",
      createdAt: toIso(data.createdAt),
    };
  });

  const userDoc = userDocSnap?.exists ? userDocSnap.data() : {};
  const studyProfile = studyPlansCount?.exists ? studyPlansCount.data() : null;

  const recentSkillProjects = (skillProjectsSnap.docs || [])
    .map((d) => serializeSkillProject(d))
    .filter((p) => p.status !== "archived")
    .slice(0, 5);

  const skillsProgress = (skillProgressSnap.docs || []).map(serializeProgress);
  const completedLessonsCount = skillsProgress.reduce(
    (sum, p) => sum + (p.completedLessonIds?.length || 0),
    0
  );

  const recentStudios = (skillStudiosSnap?.docs || []).map(serializeStudio).slice(0, 6);

  const [streakState, crucibleStats] = await Promise.all([
    getUserStreakState(uid, tzParam || userDoc.timezone),
    getVerifiedCrucibleStats(uid, userDoc),
  ]);

  return res.status(200).json({
    recentResearch,
    recentPlans,
    recentChats,
    recentLibrary,
    recentNotebooks,
    recentActivity,
    recentSkillProjects,
    recentStudios,
    skillsSummary: {
      completedLessonsCount,
      activeProjectsCount: recentSkillProjects.length,
    },
    streak: streakState,
    crucibleStats,
    preferences: prefsSnap?.exists ? prefsSnap.data() : null,
    profile: {
      displayName: userDoc.displayName || null,
      occupationRole: userDoc.occupationRole || userDoc.role || null,
      primaryGoal: userDoc.primaryGoal || userDoc.goal || null,
      headline: userDoc.headline || null,
    },
    studySummary: {
      masteredConceptsCount: studyMasteryCount.data().count || 0,
      hasStudyProfile: Boolean(studyProfile?.onboardingComplete || studyProfile?.trackId),
      trackName: studyProfile?.trackName || userDoc.exam || null,
    },
  });
}

module.exports = {
  handleDashboardGet,
};
