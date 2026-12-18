/**
 * JARVIS Personal Context Engine — Planning Workspace Adapter
 *
 * Owner-isolated adapter over users/{uid}/planningProjects, phases, milestones, and tasks.
 * Reuses server/workspace/planning.js serializers and helpers.
 */

const { userRoot, isSafeId, clipInline, toIso } = require("../../workspace/common");
const { serializePlan, summarizePlanStateForAI } = require("../../workspace/planning");
const { tokenize, scoreOverlap } = require("../../workspace/retrieval");

async function listPlanningProjects(uid, { status, limit = 20 } = {}) {
  const snap = await userRoot(uid)
    .collection("planningProjects")
    .orderBy("updatedAt", "desc")
    .limit(40)
    .get()
    .catch(() => ({ docs: [] }));

  let projects = snap.docs.map((d) => {
    const p = serializePlan(d);
    return {
      ...p,
      href: `/planning/${p.id}`,
    };
  });

  if (status) {
    projects = projects.filter((p) => p.status === status);
  } else {
    projects = projects.filter((p) => p.status !== "archived");
  }

  return {
    total: projects.length,
    projects: projects.slice(0, limit),
  };
}

async function getPlanningProjectDetail(uid, planId) {
  if (!isSafeId(planId)) return null;
  const ref = userRoot(uid).collection("planningProjects").doc(planId);
  const snap = await ref.get();
  if (!snap.exists) return null;

  const project = serializePlan(snap);
  const [milestonesSnap, tasksSnap, phasesSnap] = await Promise.all([
    ref.collection("milestones").orderBy("order", "asc").limit(30).get().catch(() => ({ docs: [] })),
    ref.collection("tasks").orderBy("order", "asc").limit(60).get().catch(() => ({ docs: [] })),
    ref.collection("phases").orderBy("order", "asc").limit(20).get().catch(() => ({ docs: [] })),
  ]);

  const milestones = milestonesSnap.docs.map((d) => ({ id: d.id, ...d.data(), targetDate: d.data()?.targetDate || null }));
  const tasks = tasksSnap.docs.map((d) => ({ id: d.id, ...d.data(), dueDate: d.data()?.dueDate || null }));
  const phases = phasesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    ...project,
    href: `/planning/${project.id}`,
    phases,
    milestones,
    tasks,
    aiSummary: summarizePlanStateForAI(project, phases, milestones, tasks),
  };
}

async function searchPlanningProjects(uid, query, { limit = 10 } = {}) {
  const cleanQuery = clipInline(query || "", 200);
  if (!cleanQuery) return { matches: [] };
  const qTokens = tokenize(cleanQuery);
  const { projects } = await listPlanningProjects(uid, { limit: 30 });

  const matches = projects
    .map((p) => {
      const hay = `${p.name} ${p.objective} ${p.overview} ${p.description} ${p.planType}`;
      return { project: p, score: scoreOverlap(qTokens, hay) };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => ({
      ...item.project,
      matchScore: item.score,
    }));

  return { matches };
}

module.exports = {
  listPlanningProjects,
  getPlanningProjectDetail,
  searchPlanningProjects,
};
