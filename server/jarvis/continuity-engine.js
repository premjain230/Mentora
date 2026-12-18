/**
 * JARVIS Continuity Engine — The Central Intelligence Layer
 *
 * "JARVIS — Never lose the thread. Never start over."
 *
 * Maintains ongoing understanding across sessions:
 *   - What the user is working on & trying to achieve
 *   - What was completed vs. what remains unfinished
 *   - Key decisions & WHY they were made
 *   - What changed since the previous session
 *   - What the next practical action should be
 *   - Incremental continuity snapshots (users/{uid}/jarvisContinuitySnapshots)
 */

const {
  userRoot,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  toIso,
} = require("../workspace/common");
const { tokenize, scoreOverlap } = require("../workspace/retrieval");
const plansAdapter = require("./adapters/plans");
const planningAdapter = require("./adapters/planning");
const researchAdapter = require("./adapters/research");
const memoryAdapter = require("./adapters/memory");

function snapshotDocId(entityType, entityId) {
  return `${String(entityType || "project").replace(/[^a-z0-9_]/gi, "_")}_${String(entityId || "").replace(/[^a-zA-Z0-9_-]/g, "_")}`.slice(0, 120);
}

/**
 * Incrementally updates a continuity snapshot when meaningful activity occurs.
 */
async function updateContinuitySnapshot(
  uid,
  { entityId, entityType = "plan", title, summary, completedItems = [], unfinishedItems = [], nextAction = "", relatedDecisionIds = [], sessionId = null } = {}
) {
  if (!isSafeId(entityId)) return null;
  const id = snapshotDocId(entityType, entityId);
  const ref = userRoot(uid).collection("jarvisContinuitySnapshots").doc(id);
  const payload = {
    id,
    uid,
    entityId,
    entityType: clipInline(entityType, 40),
    title: clipInline(title || "Untitled", 160),
    summary: clip(summary || "", 800),
    completedItems: Array.isArray(completedItems) ? completedItems.slice(0, 12) : [],
    unfinishedItems: Array.isArray(unfinishedItems) ? unfinishedItems.slice(0, 12) : [],
    nextAction: clipInline(nextAction || "", 240),
    relatedDecisionIds: Array.isArray(relatedDecisionIds) ? relatedDecisionIds.slice(0, 10) : [],
    lastSessionId: sessionId ? clipInline(sessionId, 120) : null,
    updatedAt: serverTs(),
  };
  await ref.set(payload, { merge: true });
  return payload;
}

/**
 * Lists top resumable projects/goals/research with continuity context.
 */
async function listResumeItems(uid, { limit = 10 } = {}) {
  const [plansRes, planningRes, researchRes, snapRes] = await Promise.all([
    plansAdapter.listPlans(uid, { limit: 20 }).catch(() => ({ plans: [] })),
    planningAdapter.listPlanningProjects(uid, { limit: 15 }).catch(() => ({ projects: [] })),
    researchAdapter.listResearchProjects(uid, { limit: 15 }).catch(() => ({ projects: [] })),
    userRoot(uid)
      .collection("jarvisContinuitySnapshots")
      .orderBy("updatedAt", "desc")
      .limit(20)
      .get()
      .catch(() => ({ docs: [] })),
  ]);

  const snapshots = new Map();
  for (const d of snapRes.docs) {
    const data = d.data() || {};
    if (data.entityId) snapshots.set(`${data.entityType}:${data.entityId}`, data);
  }

  const items = [];

  for (const p of plansRes.plans || []) {
    if (p.status === "completed" || p.status === "archived") continue;
    const snap = snapshots.get(`plan:${p.id}`);
    const completed = (p.milestones || []).filter((m) => m.status === "completed").map((m) => m.title);
    const unfinished = (p.milestones || []).filter((m) => m.status !== "completed").map((m) => m.title);
    items.push({
      entityId: p.id,
      entityType: "plan",
      title: p.title,
      goal: p.desiredOutcome || p.description || "",
      status: p.status,
      progressPct: p.progressPct || 0,
      completedCount: completed.length,
      unfinishedCount: unfinished.length,
      completedPreview: completed.slice(0, 3),
      unfinishedPreview: unfinished.slice(0, 3),
      nextAction: p.nextAction && !p.nextActionCompleted ? p.nextAction : unfinished[0] || snap?.nextAction || "Review next milestone",
      lastSummary: snap?.summary || null,
      href: p.href,
      updatedAt: p.updatedAt || null,
    });
  }

  for (const pp of planningRes.projects || []) {
    if (pp.status === "completed" || pp.status === "archived") continue;
    const snap = snapshots.get(`planning:${pp.id}`);
    items.push({
      entityId: pp.id,
      entityType: "planning",
      title: pp.name,
      goal: pp.objective || pp.overview || "",
      status: pp.status,
      progressPct: pp.progressPct || 0,
      completedCount: pp.completedTaskCount || 0,
      unfinishedCount: Math.max(0, (pp.taskCount || 0) - (pp.completedTaskCount || 0)),
      completedPreview: [],
      unfinishedPreview: [],
      nextAction: snap?.nextAction || "Review open tasks in Planning Workspace",
      lastSummary: snap?.summary || null,
      href: pp.href,
      updatedAt: pp.updatedAt || null,
    });
  }

  for (const rp of researchRes.projects || []) {
    if (rp.status === "completed" || rp.status === "archived") continue;
    const snap = snapshots.get(`research:${rp.id}`);
    items.push({
      entityId: rp.id,
      entityType: "research",
      title: rp.name,
      goal: rp.objective || rp.overview || "",
      status: rp.status,
      progressPct: rp.progressPct || 0,
      completedCount: rp.sourceCount || 0,
      unfinishedCount: rp.noteCount === 0 ? 1 : 0,
      completedPreview: [],
      unfinishedPreview: [],
      nextAction: snap?.nextAction || "Continue research notes & source synthesis",
      lastSummary: snap?.summary || null,
      href: rp.href,
      updatedAt: rp.updatedAt || null,
    });
  }

  items.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  return { items: items.slice(0, limit) };
}

/**
 * "Resume Anything": Reconstructs full working context for a user's query or entity.
 * Strictly grounded in accessible user records.
 */
async function resumeWork(uid, { query = "", entityId = null, entityType = null } = {}) {
  const cleanQuery = clipInline(query || "", 240);
  const [{ items }, decisionsSnap, memoriesRes, commitmentsSnap] = await Promise.all([
    listResumeItems(uid, { limit: 25 }),
    userRoot(uid)
      .collection("jarvisDecisions")
      .orderBy("createdAt", "desc")
      .limit(20)
      .get()
      .catch(() => ({ docs: [] })),
    memoryAdapter.getRelevantMemoriesForJarvis(uid, cleanQuery || "current project", { maxItems: 8 }).catch(() => ({ memories: [] })),
    userRoot(uid)
      .collection("jarvisCommitments")
      .where("status", "in", ["promised", "waiting_for", "waiting_on_someone", "needs_follow_up", "requires_attention"])
      .limit(15)
      .get()
      .catch(() => ({ docs: [] })),
  ]);

  let target = null;
  if (entityId) {
    target = items.find((i) => i.entityId === entityId && (!entityType || i.entityType === entityType)) || null;
  }
  if (!target && cleanQuery) {
    const qTokens = tokenize(cleanQuery);
    const scored = items
      .map((i) => ({ item: i, score: scoreOverlap(qTokens, `${i.title} ${i.goal} ${i.nextAction}`) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    target = scored[0]?.item || items[0] || null;
  } else if (!target) {
    target = items[0] || null;
  }

  if (!target) {
    return {
      found: false,
      message: "No active plans, planning projects, or research projects found yet.",
      decisions: [],
      commitments: [],
      memories: memoriesRes.memories || [],
    };
  }

  // Enrich target with full details from its source module
  let detail = null;
  if (target.entityType === "plan") {
    detail = await plansAdapter.getPlanDetails(uid, target.entityId).catch(() => null);
  } else if (target.entityType === "planning") {
    detail = await planningAdapter.getPlanningProjectDetail(uid, target.entityId).catch(() => null);
  } else if (target.entityType === "research") {
    detail = await researchAdapter.getResearchProjectDetail(uid, target.entityId).catch(() => null);
  }

  const allDecisions = decisionsSnap.docs.map((d) => ({ id: d.id, ...d.data(), createdAt: toIso(d.data()?.createdAt) }));
  const tTokens = tokenize(`${target.title} ${target.goal} ${cleanQuery}`);
  const relatedDecisions = allDecisions
    .filter(
      (dec) =>
        dec.relatedProjectId === target.entityId ||
        scoreOverlap(tTokens, `${dec.title || ""} ${dec.context || ""} ${dec.reasoning || ""} ${dec.selectedOption || ""}`) > 0
    )
    .slice(0, 5);

  const relatedCommitments = commitmentsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((c) => c.relatedProjectId === target.entityId || scoreOverlap(tTokens, `${c.title || ""} ${c.context || ""}`) > 0)
    .slice(0, 5);

  const completed =
    target.entityType === "plan" && detail?.milestones
      ? detail.milestones.filter((m) => m.status === "completed").map((m) => m.title)
      : target.entityType === "planning" && detail?.tasks
      ? detail.tasks.filter((t) => t.status === "completed").map((t) => t.title)
      : target.completedPreview;

  const unfinished =
    target.entityType === "plan" && detail?.milestones
      ? detail.milestones.filter((m) => m.status !== "completed").map((m) => m.title)
      : target.entityType === "planning" && detail?.tasks
      ? detail.tasks.filter((t) => t.status !== "completed").map((t) => t.title)
      : target.unfinishedPreview;

  return {
    found: true,
    target: {
      ...target,
      completed,
      unfinished,
      notesCount: detail?.notes?.length || 0,
      sourcesCount: detail?.sources?.length || 0,
    },
    relatedDecisions,
    relatedCommitments,
    relevantMemories: (memoriesRes.memories || []).slice(0, 5),
    recommendedNextAction: target.nextAction,
  };
}

/**
 * Structured Continuity State: Unified live view of user's world.
 */
async function getContinuityState(uid) {
  const [{ items }, decisionsSnap, commitmentsSnap] = await Promise.all([
    listResumeItems(uid, { limit: 12 }),
    userRoot(uid)
      .collection("jarvisDecisions")
      .orderBy("createdAt", "desc")
      .limit(10)
      .get()
      .catch(() => ({ docs: [] })),
    userRoot(uid)
      .collection("jarvisCommitments")
      .orderBy("updatedAt", "desc")
      .limit(15)
      .get()
      .catch(() => ({ docs: [] })),
  ]);

  const activeDecisions = decisionsSnap.docs.map((d) => ({
    id: d.id,
    title: d.data()?.title || d.data()?.selectedOption || "Decision",
    selectedOption: d.data()?.selectedOption || "",
    reasoning: d.data()?.reasoning || "",
    relatedProjectId: d.data()?.relatedProjectId || null,
    needsReconsideration: Boolean(d.data()?.needsReconsideration),
    date: d.data()?.date || toIso(d.data()?.createdAt),
  }));

  const commitments = commitmentsSnap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    createdAt: toIso(d.data()?.createdAt),
    updatedAt: toIso(d.data()?.updatedAt),
  }));

  return {
    generatedAt: new Date().toISOString(),
    resumableWork: items,
    recentDecisions: activeDecisions,
    outstandingCommitments: commitments.filter((c) => c.status !== "completed"),
  };
}

module.exports = {
  updateContinuitySnapshot,
  listResumeItems,
  resumeWork,
  getContinuityState,
};
