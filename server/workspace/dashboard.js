const { userRoot, toIso } = require("./common");
const { serializeProject } = require("./research");
const { serializePlan } = require("./planning");
const { serializeChat } = require("./chat");
const { serializeResource } = require("./library");

async function handleDashboardGet(req, res, decoded) {
  const uid = decoded.uid;
  const root = userRoot(uid);

  const [
    researchSnap,
    plansSnap,
    chatsSnap,
    librarySnap,
    activitySnap,
    studyMasteryCount,
    studyPlansCount,
    prefsSnap,
    userDocSnap,
  ] = await Promise.all([
    root.collection("researchProjects").orderBy("updatedAt", "desc").limit(8).get(),
    root.collection("planningProjects").orderBy("updatedAt", "desc").limit(8).get(),
    root.collection("workspaceChats").orderBy("updatedAt", "desc").limit(8).get(),
    root.collection("libraryResources").orderBy("updatedAt", "desc").limit(8).get(),
    root.collection("workspaceActivity").orderBy("createdAt", "desc").limit(12).get(),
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

  return res.status(200).json({
    recentResearch,
    recentPlans,
    recentChats,
    recentLibrary,
    recentActivity,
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
