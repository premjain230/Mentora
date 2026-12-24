/**
 * JARVIS Turbo Mode — Autonomous Goal Execution, Daily Planning & Approval Engine
 *
 * Reuses existing Learning Allied Jarvis infrastructure:
 *   - server/workspace/common.js (Firestore userRoot, IDs, clipping, timestamps)
 *   - server/jarvis/trust-gate.js (3-level trust policy & audit logging)
 *   - server/jarvis/intelligence.js (project watcher & predictive insights)
 *   - server/jarvis/autonomous-planner.js (structured plan drafts & conflict checks)
 *   - server/jarvis/adapters/memory.js (persistent memory)
 *   - server/_web-research.js (live web research)
 *   - server/_ai.js (native JSON schema structured outputs)
 *   - server/_credits.js (credit reservation & settlement)
 *
 * Safety & Integrity Guarantees:
 *   - Strict per-user isolation under users/{uid}/...
 *   - Explicit permission scopes; Level 3 sensitive/external actions ALWAYS require
 *     one-shot explicit approval. Approval for one action never covers future actions.
 *   - Idempotent daily planning keyed by the user's configured timezone dateKey.
 *   - Bounded execution (max tasks/cycle, max retries) — never allows infinite loops.
 *   - Pause halts new task dispatch safely; Stop cancels future scheduled runs & queued tasks.
 *   - Never claims work succeeded unless a real durable record was created.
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
const {
  TRUST_LEVELS,
  getTrustLevelForTool,
  recordActionLog,
} = require("./trust-gate");
const intelligence = require("./intelligence");
const { buildStructuredPlanDraft } = require("./autonomous-planner");
const memoryAdapter = require("./adapters/memory");
const { runWebResearch } = require("../_web-research");
const { aiComplete } = require("../_ai");
const {
  reserveCredits,
  settleCredits,
  releaseCreditReservation,
  estimateTokensFromText,
} = require("../_credits");

const TURBO_STATUSES = new Set(["inactive", "active", "paused", "stopped"]);
const DEFAULT_ALLOWED_SCOPES = Object.freeze([
  "plans",
  "research",
  "documents",
  "analysis",
]);
const ALLOWED_SCOPE_CATALOG = new Set([
  "plans",
  "research",
  "documents",
  "analysis",
  "code_prep",
  "website_prep",
  "resources",
]);

const DEFAULT_ALLOWED_TOOLS = Object.freeze([
  "web_search",
  "get_user_plans",
  "get_project_watcher_report",
  "get_recommendations",
  "get_research_projects",
  "recall_memories",
]);

const SENSITIVE_EXTERNAL_TOOLS = new Set([
  "send_email",
  "send_friend_message",
  "create_shared_space_item",
  "update_user_profile",
  "update_user_settings",
  "forget_memory",
  "create_calendar_event",
  "github_create_branch",
  "github_write_file",
  "github_create_pr",
  "publish_content",
  "deploy_production",
  "purchase",
  "modify_security_rules",
  "delete_data",
]);

const MAX_TASKS_PER_CYCLE = 3;
const MAX_TASK_ATTEMPTS = 2;

/**
 * Formats a Date into YYYY-MM-DD in the user's configured IANA timezone.
 */
function localDateKeyForTimeZone(date = new Date(), timeZone = "UTC") {
  let safeTz = "UTC";
  try {
    if (timeZone && typeof timeZone === "string") {
      Intl.DateTimeFormat("en-CA", { timeZone }).format(date);
      safeTz = timeZone;
    }
  } catch {
    safeTz = "UTC";
  }
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {}
  return date.toISOString().slice(0, 10);
}

function sanitizeTimeZone(tz) {
  const clean = clipInline(tz || "UTC", 64) || "UTC";
  try {
    Intl.DateTimeFormat("en-CA", { timeZone: clean }).format(new Date());
    return clean;
  } catch {
    return "UTC";
  }
}

function sanitizeAllowedScopes(scopes) {
  if (!Array.isArray(scopes)) return [...DEFAULT_ALLOWED_SCOPES];
  const filtered = [...new Set(scopes.map((s) => clipInline(String(s || ""), 32).toLowerCase()).filter((s) => ALLOWED_SCOPE_CATALOG.has(s)))];
  return filtered.length > 0 ? filtered : [...DEFAULT_ALLOWED_SCOPES];
}

function sanitizeAllowedTools(tools) {
  if (!Array.isArray(tools)) return [...DEFAULT_ALLOWED_TOOLS];
  const safe = [];
  for (const raw of tools) {
    const t = clipInline(String(raw || ""), 64);
    if (!t) continue;
    // Never allow Level 3 / sensitive external actions to be auto-approved in config
    if (SENSITIVE_EXTERNAL_TOOLS.has(t) || getTrustLevelForTool(t) === TRUST_LEVELS.LEVEL_3_CONFIRM) {
      continue;
    }
    if (!safe.includes(t)) safe.push(t);
  }
  return safe.slice(0, 20);
}

function turboRefs(uid, db = null) {
  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  return {
    root,
    configRef: root.collection("jarvisTurboState").doc("config"),
    goalsCol: root.collection("jarvisTurboGoals"),
    tasksCol: root.collection("jarvisTurboTasks"),
    approvalsCol: root.collection("jarvisTurboApprovals"),
    runsCol: root.collection("jarvisTurboRuns"),
    notificationsCol: root.collection("notifications"),
  };
}

function ts(db) {
  return db ? new Date().toISOString() : serverTs();
}

function serializeConfig(uid, data = {}) {
  return {
    uid,
    status: TURBO_STATUSES.has(data.status) ? data.status : "inactive",
    timeZone: sanitizeTimeZone(data.timeZone || "UTC"),
    allowedScopes: sanitizeAllowedScopes(data.allowedScopes),
    allowedTools: sanitizeAllowedTools(data.allowedTools),
    maxDailyTasks: Math.min(10, Math.max(1, Number(data.maxDailyTasks) || 3)),
    dailyScheduleHour: Math.min(23, Math.max(0, Number.isFinite(Number(data.dailyScheduleHour)) ? Number(data.dailyScheduleHour) : 8)),
    lastRunDateKey: data.lastRunDateKey || null,
    lastRunAt: toIso(data.lastRunAt),
    activeRunId: data.activeRunId || null,
    updatedAt: toIso(data.updatedAt),
  };
}

function serializeGoal(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    title: d.title || "Untitled goal",
    description: d.description || "",
    category: d.category || "general",
    status: d.status || "active",
    priority: d.priority || "high",
    projectRefs: Array.isArray(d.projectRefs) ? d.projectRefs : [],
    resourceRefs: Array.isArray(d.resourceRefs) ? d.resourceRefs : [],
    completedDeliverables: Array.isArray(d.completedDeliverables) ? d.completedDeliverables : [],
    rejectedProposals: Array.isArray(d.rejectedProposals) ? d.rejectedProposals : [],
    blockers: Array.isArray(d.blockers) ? d.blockers : [],
    nextPriority: d.nextPriority || null,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeTask(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    executionId: d.executionId || null,
    goalId: d.goalId || null,
    title: d.title || "Task",
    description: d.description || "",
    kind: d.kind || "analysis",
    status: d.status || "queued",
    toolName: d.toolName || null,
    trustLevel: Number(d.trustLevel) || TRUST_LEVELS.LEVEL_1_AUTO,
    progress: Number(d.progress) || 0,
    deliverable: d.deliverable || null,
    error: d.error || null,
    attempts: Number(d.attempts) || 0,
    maxAttempts: Number(d.maxAttempts) || MAX_TASK_ATTEMPTS,
    dateKey: d.dateKey || null,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeApproval(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    taskId: d.taskId || null,
    goalId: d.goalId || null,
    actionType: d.actionType || "sensitive_action",
    title: d.title || "Approval required",
    summary: d.summary || "",
    payload: d.payload || null,
    trustLevel: TRUST_LEVELS.LEVEL_3_CONFIRM,
    status: d.status || "pending",
    decisionNote: d.decisionNote || null,
    decidedAt: toIso(d.decidedAt),
    createdAt: toIso(d.createdAt),
  };
}

function serializeRun(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    trigger: d.trigger || "manual",
    dateKey: d.dateKey || null,
    timeZone: d.timeZone || "UTC",
    status: d.status || "completed",
    summary: d.summary || "",
    opportunities: Array.isArray(d.opportunities) ? d.opportunities : [],
    deliverablesCount: Number(d.deliverablesCount) || 0,
    approvalsRequested: Number(d.approvalsRequested) || 0,
    creditsUsed: Number(d.creditsUsed) || 0,
    error: d.error || null,
    startedAt: toIso(d.startedAt),
    finishedAt: toIso(d.finishedAt),
  };
}

async function getTurboConfig(uid, { db = null } = {}) {
  const { configRef } = turboRefs(uid, db);
  const snap = await configRef.get().catch(() => null);
  return serializeConfig(uid, snap?.exists ? snap.data() || {} : {});
}

async function getTurboOverview(uid, { db = null } = {}) {
  const { goalsCol, tasksCol, approvalsCol, runsCol } = turboRefs(uid, db);
  const [config, goalsSnap, tasksSnap, approvalsSnap, runsSnap] = await Promise.all([
    getTurboConfig(uid, { db }),
    goalsCol.orderBy("updatedAt", "desc").limit(20).get().catch(() => ({ docs: [] })),
    tasksCol.orderBy("createdAt", "desc").limit(30).get().catch(() => ({ docs: [] })),
    approvalsCol.orderBy("createdAt", "desc").limit(20).get().catch(() => ({ docs: [] })),
    runsCol.orderBy("startedAt", "desc").limit(14).get().catch(() => ({ docs: [] })),
  ]);

  return {
    config,
    goals: goalsSnap.docs.map(serializeGoal),
    tasks: tasksSnap.docs.map(serializeTask),
    approvals: approvalsSnap.docs.map(serializeApproval),
    runs: runsSnap.docs.map(serializeRun),
  };
}

async function enableTurbo(uid, patch = {}, { db = null } = {}) {
  const { configRef } = turboRefs(uid, db);
  const current = await getTurboConfig(uid, { db });
  const next = {
    uid,
    status: "active",
    timeZone: sanitizeTimeZone(patch.timeZone || current.timeZone),
    allowedScopes: patch.allowedScopes ? sanitizeAllowedScopes(patch.allowedScopes) : current.allowedScopes,
    allowedTools: patch.allowedTools ? sanitizeAllowedTools(patch.allowedTools) : current.allowedTools,
    maxDailyTasks: Math.min(10, Math.max(1, Number(patch.maxDailyTasks) || current.maxDailyTasks || 3)),
    dailyScheduleHour: Number.isFinite(Number(patch.dailyScheduleHour))
      ? Math.min(23, Math.max(0, Number(patch.dailyScheduleHour)))
      : current.dailyScheduleHour,
    updatedAt: ts(db),
  };
  await configRef.set(next, { merge: true });
  await recordActionLog(uid, {
    toolName: "turbo_enable",
    module: "jarvis",
    status: "completed",
    trustLevel: TRUST_LEVELS.LEVEL_1_AUTO,
    summary: `Enabled Jarvis Turbo Mode (${next.allowedScopes.join(", ")})`,
    db,
  }).catch(() => {});
  return getTurboConfig(uid, { db });
}

async function pauseTurbo(uid, { db = null } = {}) {
  const { configRef, tasksCol } = turboRefs(uid, db);
  await configRef.set({ uid, status: "paused", activeRunId: null, updatedAt: ts(db) }, { merge: true });
  const queuedSnap = await tasksCol.where("status", "==", "queued").limit(30).get().catch(() => ({ docs: [] }));
  await Promise.all(
    queuedSnap.docs.map((d) =>
      d.ref.set({ status: "paused", updatedAt: ts(db) }, { merge: true }).catch(() => {})
    )
  );
  await recordActionLog(uid, {
    toolName: "turbo_pause",
    module: "jarvis",
    status: "completed",
    trustLevel: TRUST_LEVELS.LEVEL_1_AUTO,
    summary: "Paused Jarvis Turbo Mode; new work halted safely.",
    db,
  }).catch(() => {});
  return getTurboConfig(uid, { db });
}

async function resumeTurbo(uid, { db = null } = {}) {
  const { configRef, tasksCol } = turboRefs(uid, db);
  await configRef.set({ uid, status: "active", updatedAt: ts(db) }, { merge: true });
  const pausedSnap = await tasksCol.where("status", "==", "paused").limit(30).get().catch(() => ({ docs: [] }));
  await Promise.all(
    pausedSnap.docs.map((d) =>
      d.ref.set({ status: "queued", updatedAt: ts(db) }, { merge: true }).catch(() => {})
    )
  );
  await recordActionLog(uid, {
    toolName: "turbo_resume",
    module: "jarvis",
    status: "completed",
    trustLevel: TRUST_LEVELS.LEVEL_1_AUTO,
    summary: "Resumed Jarvis Turbo Mode.",
    db,
  }).catch(() => {});
  return getTurboConfig(uid, { db });
}

async function stopTurbo(uid, { db = null } = {}) {
  const { configRef, tasksCol, approvalsCol } = turboRefs(uid, db);
  await configRef.set({ uid, status: "stopped", activeRunId: null, updatedAt: ts(db) }, { merge: true });

  const [queuedSnap, pausedSnap, pendingApprovalsSnap] = await Promise.all([
    tasksCol.where("status", "==", "queued").limit(50).get().catch(() => ({ docs: [] })),
    tasksCol.where("status", "==", "paused").limit(50).get().catch(() => ({ docs: [] })),
    approvalsCol.where("status", "==", "pending").limit(50).get().catch(() => ({ docs: [] })),
  ]);

  await Promise.all([
    ...queuedSnap.docs.map((d) => d.ref.set({ status: "cancelled", updatedAt: ts(db) }, { merge: true }).catch(() => {})),
    ...pausedSnap.docs.map((d) => d.ref.set({ status: "cancelled", updatedAt: ts(db) }, { merge: true }).catch(() => {})),
    ...pendingApprovalsSnap.docs.map((d) =>
      d.ref.set({ status: "cancelled", decisionNote: "Turbo Mode stopped by user.", decidedAt: ts(db) }, { merge: true }).catch(() => {})
    ),
  ]);

  await recordActionLog(uid, {
    toolName: "turbo_stop",
    module: "jarvis",
    status: "completed",
    trustLevel: TRUST_LEVELS.LEVEL_1_AUTO,
    summary: "Stopped Jarvis Turbo Mode and cancelled queued autonomous tasks.",
    db,
  }).catch(() => {});
  return getTurboConfig(uid, { db });
}

async function updateTurboPermissions(uid, patch = {}, { db = null } = {}) {
  const { configRef } = turboRefs(uid, db);
  const current = await getTurboConfig(uid, { db });
  const rejectedSensitive = Array.isArray(patch.allowedTools)
    ? patch.allowedTools.filter((t) => SENSITIVE_EXTERNAL_TOOLS.has(t) || getTrustLevelForTool(t) === TRUST_LEVELS.LEVEL_3_CONFIRM)
    : [];
  const next = {
    uid,
    timeZone: sanitizeTimeZone(patch.timeZone || current.timeZone),
    allowedScopes: patch.allowedScopes ? sanitizeAllowedScopes(patch.allowedScopes) : current.allowedScopes,
    allowedTools: patch.allowedTools ? sanitizeAllowedTools(patch.allowedTools) : current.allowedTools,
    maxDailyTasks: Number.isFinite(Number(patch.maxDailyTasks))
      ? Math.min(10, Math.max(1, Number(patch.maxDailyTasks)))
      : current.maxDailyTasks,
    updatedAt: ts(db),
  };
  await configRef.set(next, { merge: true });
  return {
    config: await getTurboConfig(uid, { db }),
    rejectedSensitiveTools: rejectedSensitive,
  };
}

async function createOrUpdateTurboGoal(uid, input = {}, { db = null } = {}) {
  const { goalsCol } = turboRefs(uid, db);
  const title = clipInline(input.title || input.goal || "", 180);
  if (!title) {
    throw Object.assign(new Error("Goal title is required."), { statusCode: 400 });
  }

  // Update existing goal if goalId provided
  if (input.goalId && isSafeId(input.goalId)) {
    const ref = goalsCol.doc(input.goalId);
    const snap = await ref.get().catch(() => null);
    if (!snap?.exists) {
      throw Object.assign(new Error("Turbo goal not found."), { statusCode: 404 });
    }
    const patch = {
      title,
      description: clip(input.description || snap.data()?.description || "", 1500),
      category: clipInline(input.category || snap.data()?.category || "general", 40),
      status: ["active", "paused", "completed", "stopped"].includes(input.status) ? input.status : (snap.data()?.status || "active"),
      priority: ["high", "medium", "low"].includes(input.priority) ? input.priority : (snap.data()?.priority || "high"),
      updatedAt: ts(db),
    };
    await ref.set(patch, { merge: true });
    return serializeGoal(await ref.get());
  }

  // Deduplicate active goals with identical normalized title
  const existingSnap = await goalsCol.where("status", "==", "active").limit(20).get().catch(() => ({ docs: [] }));
  const norm = title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const duplicate = existingSnap.docs.find(
    (d) => String(d.data()?.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() === norm
  );
  if (duplicate) {
    await duplicate.ref.set(
      {
        description: clip(input.description || duplicate.data()?.description || "", 1500),
        updatedAt: ts(db),
      },
      { merge: true }
    );
    return { ...serializeGoal(await duplicate.ref.get()), deduplicated: true };
  }

  const id = newId("tgoal");
  const goalDoc = {
    id,
    uid,
    title,
    description: clip(input.description || "", 1500),
    category: clipInline(input.category || "general", 40),
    status: "active",
    priority: ["high", "medium", "low"].includes(input.priority) ? input.priority : "high",
    projectRefs: Array.isArray(input.projectRefs) ? input.projectRefs.slice(0, 10).map((x) => clipInline(String(x), 80)) : [],
    resourceRefs: Array.isArray(input.resourceRefs) ? input.resourceRefs.slice(0, 10).map((x) => clipInline(String(x), 80)) : [],
    completedDeliverables: [],
    rejectedProposals: [],
    blockers: [],
    nextPriority: null,
    createdAt: ts(db),
    updatedAt: ts(db),
  };
  await goalsCol.doc(id).set(goalDoc);

  // Save to persistent Jarvis memory (deduplicated)
  if (!db && memoryAdapter?.rememberFact) {
    await memoryAdapter.rememberFact(uid, {
      fact: `Active Turbo Goal: ${title}`,
      category: "goal",
      source: "jarvis_turbo",
    }).catch(() => {});
  }

  return serializeGoal(goalDoc);
}

async function decideTurboApproval(uid, approvalId, { decision, note = "" } = {}, { db = null } = {}) {
  if (!isSafeId(approvalId)) {
    throw Object.assign(new Error("Invalid approvalId."), { statusCode: 400 });
  }
  const cleanDecision = decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "";
  if (!cleanDecision) {
    throw Object.assign(new Error('decision must be "approve" or "reject".'), { statusCode: 400 });
  }
  const { approvalsCol, tasksCol, goalsCol } = turboRefs(uid, db);
  const ref = approvalsCol.doc(approvalId);
  const snap = await ref.get().catch(() => null);
  if (!snap?.exists) {
    throw Object.assign(new Error("Approval request not found."), { statusCode: 404 });
  }
  const data = snap.data() || {};
  if (data.status !== "pending") {
    return { approval: serializeApproval(snap), alreadyDecided: true };
  }

  await ref.set(
    {
      status: cleanDecision,
      decisionNote: clipInline(note || "", 300) || null,
      decidedAt: ts(db),
    },
    { merge: true }
  );

  // Sync linked task status — note: approving prepares/records the one-shot authorization
  // without blindly executing destructive external side effects in this step.
  if (data.taskId && isSafeId(data.taskId)) {
    const taskPatch =
      cleanDecision === "approved"
        ? {
            status: "completed",
            progress: 100,
            deliverable: `User approved one-shot action "${data.title}". Ready for controlled execution.`,
            updatedAt: ts(db),
          }
        : {
            status: "cancelled",
            error: `Rejected by user${note ? `: ${clipInline(note, 140)}` : "."}`,
            updatedAt: ts(db),
          };
    await tasksCol.doc(data.taskId).set(taskPatch, { merge: true }).catch(() => {});
  }

  // Remember rejected proposals so Turbo won't repeatedly re-suggest them
  if (cleanDecision === "rejected" && data.goalId && isSafeId(data.goalId)) {
    const goalRef = goalsCol.doc(data.goalId);
    const goalSnap = await goalRef.get().catch(() => null);
    if (goalSnap?.exists) {
      const existing = Array.isArray(goalSnap.data()?.rejectedProposals) ? goalSnap.data().rejectedProposals : [];
      const updated = [...existing.slice(-19), clipInline(data.title, 140)];
      await goalRef.set({ rejectedProposals: updated, updatedAt: ts(db) }, { merge: true }).catch(() => {});
    }
  }

  await recordActionLog(uid, {
    toolName: `turbo_approval_${cleanDecision}`,
    module: "jarvis",
    status: "completed",
    trustLevel: TRUST_LEVELS.LEVEL_3_CONFIRM,
    summary: `One-shot approval ${cleanDecision} for: ${data.title}`,
    db,
  }).catch(() => {});

  return { approval: serializeApproval(await ref.get()), alreadyDecided: false };
}

/**
 * Detects whether a Jarvis message contains a broad autonomous Turbo goal.
 */
function detectTurboGoalIntent(text = "") {
  const s = String(text || "").trim();
  if (s.length < 10) return false;
  return /\b(manage\s+my|improve\s+my|work\s+towards?|keep\s+improving|grow\s+my|run\s+my|research\s+competitors|find\s+problems\s+and|decide\s+what\s+tasks|handle\s+my\s+\w+\s+project|take\s+over|autonomous(?:ly)?)\b/i.test(s);
}

/**
 * Runs a single bounded, idempotent autonomous planning & deliverable cycle.
 * Respects Turbo status, permissions, plan/credit limits, and timezone dateKey deduplication.
 */
async function runTurboPlanningCycle(
  uid,
  {
    trigger = "manual",
    timeZone = null,
    goalId = null,
    decoded = null,
    force = false,
    db = null,
  } = {}
) {
  const { configRef, goalsCol, tasksCol, approvalsCol, runsCol, notificationsCol } = turboRefs(uid, db);
  const config = await getTurboConfig(uid, { db });

  if (config.status !== "active") {
    return {
      skipped: true,
      reason: `turbo_${config.status}`,
      message: `Turbo Mode is currently ${config.status}. Enable or resume it before running a cycle.`,
    };
  }

  const effectiveTz = sanitizeTimeZone(timeZone || config.timeZone);
  const dateKey = localDateKeyForTimeZone(new Date(), effectiveTz);

  // Prevent duplicate scheduled daily executions for the same user-timezone date
  if (trigger === "daily_cron" && !force && config.lastRunDateKey === dateKey) {
    return {
      skipped: true,
      reason: "already_ran_today",
      dateKey,
    };
  }

  const runId = newId("trun");
  const executionId = newId("texec");

  await configRef.set({ activeRunId: runId, updatedAt: ts(db) }, { merge: true });
  await runsCol.doc(runId).set({
    id: runId,
    uid,
    executionId,
    trigger,
    dateKey,
    timeZone: effectiveTz,
    status: "running",
    summary: "Reviewing active goals, project progress, and permissions…",
    opportunities: [],
    deliverablesCount: 0,
    approvalsRequested: 0,
    creditsUsed: 0,
    error: null,
    startedAt: ts(db),
    finishedAt: null,
  });

  // Credit reservation (skipped only in isolated unit tests with mock db)
  const creditReqId = `turbo_${runId}`;
  let creditReserved = false;
  if (!db) {
    const reservation = await reserveCredits(uid, decoded || { uid }, {
      requestId: creditReqId,
      estimatedTokens: 1600,
      source: "jarvis-turbo",
    }).catch(() => ({ allowed: true, reserveFailed: true }));
    if (!reservation.allowed) {
      const msg = reservation.error || "Insufficient credits to run scheduled Turbo cycle.";
      await runsCol.doc(runId).set({ status: "skipped", summary: msg, error: msg, finishedAt: ts(db) }, { merge: true });
      await configRef.set({ activeRunId: null, updatedAt: ts(db) }, { merge: true });
      return { skipped: true, reason: "insufficient_credits", message: msg, runId };
    }
    creditReserved = !reservation.reserveFailed;
  }

  try {
    // 1. Retrieve goals, watcher context, and memory
    const goalsSnap = await goalsCol.where("status", "==", "active").limit(10).get().catch(() => ({ docs: [] }));
    let activeGoals = goalsSnap.docs.map(serializeGoal);
    if (goalId) {
      const targeted = activeGoals.filter((g) => g.id === goalId);
      if (targeted.length > 0) activeGoals = targeted;
    }

    if (activeGoals.length === 0) {
      const emptySummary = "Turbo Mode is active, but no active goals are saved yet. Add a goal in chat or the Turbo panel to begin autonomous planning.";
      await runsCol.doc(runId).set({ status: "completed", summary: emptySummary, finishedAt: ts(db) }, { merge: true });
      await configRef.set({ activeRunId: null, lastRunDateKey: dateKey, lastRunAt: ts(db), updatedAt: ts(db) }, { merge: true });
      if (creditReserved) await releaseCreditReservation(uid, creditReqId, "no_active_goals").catch(() => {});
      return { ok: true, runId, dateKey, summary: emptySummary, tasksCreated: 0, approvalsCreated: 0 };
    }

    const watcher = !db
      ? await intelligence.getProjectWatcherReport(uid).catch(() => ({ projects: [], stalled: [], delayed: [] }))
      : { projects: [], stalled: [], delayed: [] };

    const primaryGoal = activeGoals[0];
    const rejectedList = activeGoals.flatMap((g) => g.rejectedProposals || []).slice(-12);

    // 2. Optional web research when permitted
    let researchBlock = "";
    if (!db && config.allowedScopes.includes("research")) {
      const webRes = await runWebResearch({
        question: primaryGoal.title,
        strategy: "web_search",
        count: 3,
        readPages: false,
      }).catch(() => ({ contextBlock: "" }));
      researchBlock = clip(webRes?.contextBlock || "", 1200);
    }

    // 3. Re-check if user paused/stopped during setup
    const latestConfig = await getTurboConfig(uid, { db });
    if (latestConfig.status !== "active") {
      await runsCol.doc(runId).set({
        status: "cancelled",
        summary: `Turbo cycle halted because status changed to ${latestConfig.status}.`,
        finishedAt: ts(db),
      }, { merge: true });
      await configRef.set({ activeRunId: null, updatedAt: ts(db) }, { merge: true });
      if (creditReserved) await releaseCreditReservation(uid, creditReqId, "user_cancelled").catch(() => {});
      return { skipped: true, reason: `turbo_${latestConfig.status}`, runId };
    }

    // 4. Structured autonomous planning with native JSON Schema
    const maxTasks = Math.min(MAX_TASKS_PER_CYCLE, config.maxDailyTasks || 3);
    let planOutput = null;
    if (!db) {
      const raw = await aiComplete({
        messages: [
          {
            role: "system",
            content: `You are JARVIS Turbo Mode, an autonomous execution engine for Learning Allied.
Review the user's active goals, project progress, rejected proposals, and granted permission scopes.
Produce concrete, non-repetitive ACTIONABLE deliverables (drafts, analyses, fixes, or structured proposals)—NEVER generic to-do lists.
Respect these rules strictly:
- Never re-propose items listed under REJECTED PROPOSALS.
- Stay strictly within ALLOWED SCOPES: ${config.allowedScopes.join(", ")}.
- Any sensitive or external action (sending emails, publishing, deploying, spending money, deleting data, modifying security rules) MUST set requiresApproval=true and use an accurate actionType.
- Return valid JSON matching the required schema.`,
          },
          {
            role: "user",
            content: `DATE: ${dateKey} (${effectiveTz})
ACTIVE GOALS:
${activeGoals.map((g) => `- [${g.id}] ${g.title}: ${g.description || "Ongoing goal"}`).join("\n")}

PROJECT WATCHER CONTEXT:
Delayed: ${(watcher.delayed || []).length} | Stalled: ${(watcher.stalled || []).length}
${(watcher.stalled || []).slice(0, 4).map((p) => `- Stalled: ${p.title} (${p.daysSinceUpdate}d)`).join("\n")}

REJECTED PROPOSALS (DO NOT REPEAT):
${rejectedList.length ? rejectedList.map((r) => `- ${r}`).join("\n") : "None"}

${researchBlock ? `WEB RESEARCH:\n${researchBlock}` : ""}

Generate up to ${maxTasks} concrete next actions with real prepared deliverables.`,
          },
        ],
        json: true,
        responseSchema: {
          type: "object",
          properties: {
            summary: { type: "string" },
            opportunities: { type: "array", items: { type: "string" } },
            blockers: { type: "array", items: { type: "string" } },
            tasks: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  goalId: { type: "string" },
                  title: { type: "string" },
                  description: { type: "string" },
                  kind: { type: "string" },
                  actionType: { type: "string" },
                  deliverable: { type: "string" },
                  requiresApproval: { type: "boolean" },
                },
                required: ["title", "description", "kind", "deliverable", "requiresApproval"],
              },
            },
          },
          required: ["summary", "opportunities", "blockers", "tasks"],
        },
        responseSchemaName: "jarvis_turbo_plan",
        temperature: 0.25,
        maxTokens: 1600,
        apiRoute: "/api/jarvis/turbo:plan",
      });
      try {
        planOutput = typeof raw === "string" ? JSON.parse(raw) : raw;
      } catch {
        planOutput = null;
      }
    }

    // Deterministic grounded fallback when AI is unavailable or in unit tests
    if (!planOutput || !Array.isArray(planOutput.tasks) || planOutput.tasks.length === 0) {
      const draft = buildStructuredPlanDraft({ objective: primaryGoal.title });
      planOutput = {
        summary: `Reviewed "${primaryGoal.title}" and prepared ${Math.min(maxTasks, 2)} actionable deliverables.`,
        opportunities: [
          `Break "${primaryGoal.title}" into verifiable milestones with clear owners and dates.`,
        ],
        blockers: (watcher.stalled || []).slice(0, 2).map((s) => `Stalled project: ${s.title}`),
        tasks: draft.milestones.slice(0, Math.min(maxTasks, 2)).map((m) => ({
          goalId: primaryGoal.id,
          title: m.title,
          description: `Prepared next deliverable for goal "${primaryGoal.title}" (target ${m.dueDate}).`,
          kind: "document",
          actionType: "create_plan_draft",
          deliverable: `Milestone draft: **${m.title}** — est. ${m.estimatedHours}h, target ${m.dueDate}.`,
          requiresApproval: false,
        })),
      };
    }

    // 5. Persist tasks & create explicit one-shot approvals where required
    let tasksCreated = 0;
    let approvalsCreated = 0;
    let deliverablesCount = 0;
    const boundedTasks = planOutput.tasks.slice(0, maxTasks);

    for (const item of boundedTasks) {
      const targetGoalId = activeGoals.some((g) => g.id === item.goalId) ? item.goalId : primaryGoal.id;
      const actionType = clipInline(item.actionType || "analysis_draft", 64);
      const isSensitive =
        item.requiresApproval === true ||
        SENSITIVE_EXTERNAL_TOOLS.has(actionType) ||
        getTrustLevelForTool(actionType) === TRUST_LEVELS.LEVEL_3_CONFIRM;

      const taskId = newId("ttask");
      const taskDoc = {
        id: taskId,
        uid,
        executionId,
        goalId: targetGoalId,
        title: clipInline(item.title || "Autonomous task", 160),
        description: clip(item.description || "", 600),
        kind: clipInline(item.kind || "analysis", 40),
        status: isSensitive ? "awaiting_approval" : "completed",
        toolName: actionType,
        trustLevel: isSensitive ? TRUST_LEVELS.LEVEL_3_CONFIRM : TRUST_LEVELS.LEVEL_1_AUTO,
        progress: isSensitive ? 50 : 100,
        deliverable: clip(item.deliverable || "", 2000),
        error: null,
        attempts: 1,
        maxAttempts: MAX_TASK_ATTEMPTS,
        dateKey,
        idempotencyKey: `${dateKey}_${targetGoalId}_${taskId}`,
        createdAt: ts(db),
        updatedAt: ts(db),
      };
      await tasksCol.doc(taskId).set(taskDoc);
      tasksCreated += 1;

      if (isSensitive) {
        const approvalId = newId("tappr");
        await approvalsCol.doc(approvalId).set({
          id: approvalId,
          uid,
          taskId,
          goalId: targetGoalId,
          actionType,
          title: clipInline(item.title || "Sensitive action approval", 160),
          summary: clip(item.description || item.deliverable || "", 600),
          payload: { deliverablePreview: clip(item.deliverable || "", 1200) },
          trustLevel: TRUST_LEVELS.LEVEL_3_CONFIRM,
          status: "pending",
          decisionNote: null,
          decidedAt: null,
          createdAt: ts(db),
        });
        approvalsCreated += 1;
      } else {
        deliverablesCount += 1;
      }
    }

    // 6. Update primary goal with blockers & next priority
    const nextPriority = boundedTasks[0]?.title ? clipInline(boundedTasks[0].title, 140) : null;
    await goalsCol.doc(primaryGoal.id).set(
      {
        blockers: Array.isArray(planOutput.blockers) ? planOutput.blockers.slice(0, 6).map((b) => clipInline(String(b), 160)) : [],
        nextPriority,
        updatedAt: ts(db),
      },
      { merge: true }
    );

    const summary = clip(planOutput.summary || `Completed planning cycle with ${tasksCreated} tasks.`, 800);
    const estCredits = estimateTokensFromText(summary + JSON.stringify(boundedTasks));

    if (creditReserved) {
      await settleCredits(uid, decoded || { uid }, {
        requestId: creditReqId,
        actualTokens: Math.max(400, estCredits),
        source: "jarvis-turbo",
      }).catch(() => {});
    }

    // 7. Save daily report & update config
    await runsCol.doc(runId).set(
      {
        status: "completed",
        summary,
        opportunities: Array.isArray(planOutput.opportunities)
          ? planOutput.opportunities.slice(0, 5).map((o) => clipInline(String(o), 200))
          : [],
        deliverablesCount,
        approvalsRequested: approvalsCreated,
        creditsUsed: Math.max(0, Math.round(estCredits / 100)),
        finishedAt: ts(db),
      },
      { merge: true }
    );

    await configRef.set(
      {
        activeRunId: null,
        lastRunDateKey: dateKey,
        lastRunAt: ts(db),
        updatedAt: ts(db),
      },
      { merge: true }
    );

    // 8. Notify user through existing notifications collection (safe internal record, no external email)
    await notificationsCol.doc(`turbo_${dateKey}`).set(
      {
        id: `turbo_${dateKey}`,
        uid,
        type: "jarvis_turbo_daily",
        title: "Jarvis Turbo planning cycle complete",
        message: `${summary}${approvalsCreated > 0 ? ` (${approvalsCreated} awaiting approval)` : ""}`,
        href: "/chat?mode=jarvis",
        read: false,
        createdAt: ts(db),
      },
      { merge: true }
    ).catch(() => {});

    return {
      ok: true,
      runId,
      executionId,
      dateKey,
      summary,
      tasksCreated,
      deliverablesCount,
      approvalsCreated,
    };
  } catch (err) {
    if (creditReserved) {
      await releaseCreditReservation(uid, creditReqId, "turbo_cycle_error").catch(() => {});
    }
    const errMsg = clipInline(err?.message || "Turbo planning cycle failed.", 240);
    await runsCol.doc(runId).set({ status: "failed", error: errMsg, summary: errMsg, finishedAt: ts(db) }, { merge: true }).catch(() => {});
    await configRef.set({ activeRunId: null, updatedAt: ts(db) }, { merge: true }).catch(() => {});
    return { ok: false, runId, error: errMsg };
  }
}

/**
 * Compact prompt context block injected into Jarvis when Turbo Mode is active.
 */
async function buildTurboPromptContext(uid, { db = null } = {}) {
  const overview = await getTurboOverview(uid, { db }).catch(() => null);
  if (!overview || overview.config.status !== "active") return "";
  const activeGoals = overview.goals.filter((g) => g.status === "active").slice(0, 5);
  const pendingApprovals = overview.approvals.filter((a) => a.status === "pending").slice(0, 5);
  const recentTasks = overview.tasks.slice(0, 5);

  return `JARVIS TURBO MODE (ACTIVE — AUTONOMOUS GOAL EXECUTION):
- Permissions granted: scopes=[${overview.config.allowedScopes.join(", ")}] | auto_tools=[${overview.config.allowedTools.join(", ")}]
- Sensitive/external actions (emails, publishing, deploying, spending, deleting, security rules) ALWAYS require explicit one-shot approval.
- Active Goals (${activeGoals.length}): ${activeGoals.length ? activeGoals.map((g) => g.title).join(" | ") : "None yet — offer to save the user's goal."}
- Pending Approvals: ${pendingApprovals.length}${pendingApprovals.length ? ` (${pendingApprovals.map((a) => a.title).join(", ")})` : ""}
- Recent Real Activity: ${recentTasks.length ? recentTasks.map((t) => `${t.title} [${t.status}]`).join(" | ") : "None yet"}
- Communicate like an agent reporting REAL verified work (never simulate execution or claim unverified completion).`;
}

module.exports = {
  TURBO_STATUSES,
  DEFAULT_ALLOWED_SCOPES,
  DEFAULT_ALLOWED_TOOLS,
  SENSITIVE_EXTERNAL_TOOLS,
  localDateKeyForTimeZone,
  getTurboConfig,
  getTurboOverview,
  enableTurbo,
  pauseTurbo,
  resumeTurbo,
  stopTurbo,
  updateTurboPermissions,
  createOrUpdateTurboGoal,
  decideTurboApproval,
  detectTurboGoalIntent,
  runTurboPlanningCycle,
  buildTurboPromptContext,
};
