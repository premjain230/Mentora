/**
 * JARVIS 3-Level Trust Gate, Automation Rules & Unified Action Audit Log
 *
 * Classifies every operation into three strict trust tiers:
 *   LEVEL 1 (SAFE AUTOMATIC):      Search, extract candidate, draft private plan/reply.
 *   LEVEL 2 (USER-CONFIGURED):     Auto-reminders, non-destructive updates, focus blocks.
 *                                  Allowed ONLY if an explicit enabled rule matches in
 *                                  users/{uid}/jarvisAutomationRules; else requires confirmation.
 *   LEVEL 3 (EXPLICIT CONFIRM):    Send emails/messages, delete data, share docs, external writes.
 *                                  Always requires explicit confirmation unless narrowly allowed.
 *
 * Never claims success unless a verified result is recorded.
 */

const { userRoot, serverTs, isSafeId, clip, clipInline, toIso, newId } = require("../workspace/common");

function ts(db) {
  return db ? new Date().toISOString() : serverTs();
}

const TRUST_LEVELS = Object.freeze({
  LEVEL_1_AUTO: 1,
  LEVEL_2_RULED: 2,
  LEVEL_3_CONFIRM: 3,
});

const TOOL_TRUST_POLICY = Object.freeze({
  // Level 1 — safe automatic operations (read-only or private drafts)
  get_dashboard_summary: TRUST_LEVELS.LEVEL_1_AUTO,
  get_recommendations: TRUST_LEVELS.LEVEL_1_AUTO,
  get_user_plans: TRUST_LEVELS.LEVEL_1_AUTO,
  search_user_plans: TRUST_LEVELS.LEVEL_1_AUTO,
  get_plan_details: TRUST_LEVELS.LEVEL_1_AUTO,
  get_upcoming_deadlines: TRUST_LEVELS.LEVEL_1_AUTO,
  get_skills_progress: TRUST_LEVELS.LEVEL_1_AUTO,
  search_skills: TRUST_LEVELS.LEVEL_1_AUTO,
  recommend_next_skill_lesson: TRUST_LEVELS.LEVEL_1_AUTO,
  search_conversations: TRUST_LEVELS.LEVEL_1_AUTO,
  get_conversation_summary: TRUST_LEVELS.LEVEL_1_AUTO,
  search_friends: TRUST_LEVELS.LEVEL_1_AUTO,
  get_friend_details: TRUST_LEVELS.LEVEL_1_AUTO,
  get_message_thread: TRUST_LEVELS.LEVEL_1_AUTO,
  get_shared_spaces: TRUST_LEVELS.LEVEL_1_AUTO,
  search_shared_space_content: TRUST_LEVELS.LEVEL_1_AUTO,
  get_user_profile: TRUST_LEVELS.LEVEL_1_AUTO,
  get_user_settings: TRUST_LEVELS.LEVEL_1_AUTO,
  web_search: TRUST_LEVELS.LEVEL_1_AUTO,
  get_google_workspace_status: TRUST_LEVELS.LEVEL_1_AUTO,
  list_emails: TRUST_LEVELS.LEVEL_1_AUTO,
  read_email: TRUST_LEVELS.LEVEL_1_AUTO,
  get_research_projects: TRUST_LEVELS.LEVEL_1_AUTO,
  get_research_project_details: TRUST_LEVELS.LEVEL_1_AUTO,
  get_planning_projects: TRUST_LEVELS.LEVEL_1_AUTO,
  search_knowledge_library: TRUST_LEVELS.LEVEL_1_AUTO,
  recall_memories: TRUST_LEVELS.LEVEL_1_AUTO,
  get_catch_up_summary: TRUST_LEVELS.LEVEL_1_AUTO,
  get_project_watcher_report: TRUST_LEVELS.LEVEL_1_AUTO,
  get_predictive_insights: TRUST_LEVELS.LEVEL_1_AUTO,
  get_situation_awareness: TRUST_LEVELS.LEVEL_1_AUTO,
  list_follow_ups: TRUST_LEVELS.LEVEL_1_AUTO,
  analyze_decision: TRUST_LEVELS.LEVEL_1_AUTO,
  universal_search: TRUST_LEVELS.LEVEL_1_AUTO,
  query_knowledge_graph: TRUST_LEVELS.LEVEL_1_AUTO,
  list_calendar_events: TRUST_LEVELS.LEVEL_1_AUTO,
  search_drive_files: TRUST_LEVELS.LEVEL_1_AUTO,
  read_google_doc: TRUST_LEVELS.LEVEL_1_AUTO,
  get_github_status: TRUST_LEVELS.LEVEL_1_AUTO,
  github_list_repos: TRUST_LEVELS.LEVEL_1_AUTO,
  github_list_files: TRUST_LEVELS.LEVEL_1_AUTO,
  github_read_file: TRUST_LEVELS.LEVEL_1_AUTO,
  resume_work: TRUST_LEVELS.LEVEL_1_AUTO,
  get_daily_briefing: TRUST_LEVELS.LEVEL_1_AUTO,
  build_recovery_plan: TRUST_LEVELS.LEVEL_1_AUTO,
  list_commitments: TRUST_LEVELS.LEVEL_1_AUTO,
  query_decisions: TRUST_LEVELS.LEVEL_1_AUTO,
  list_proof_of_work: TRUST_LEVELS.LEVEL_1_AUTO,

  // Level 2 — user-configured automation (requires enabled rule OR confirmation)
  create_plan: TRUST_LEVELS.LEVEL_2_RULED,
  update_plan: TRUST_LEVELS.LEVEL_2_RULED,
  add_plan_milestones: TRUST_LEVELS.LEVEL_2_RULED,
  update_milestone: TRUST_LEVELS.LEVEL_2_RULED,
  add_plan_note: TRUST_LEVELS.LEVEL_2_RULED,
  remember_fact: TRUST_LEVELS.LEVEL_2_RULED,
  decompose_goal_to_plan: TRUST_LEVELS.LEVEL_2_RULED,
  create_follow_up: TRUST_LEVELS.LEVEL_2_RULED,
  record_decision: TRUST_LEVELS.LEVEL_2_RULED,
  capture_item: TRUST_LEVELS.LEVEL_2_RULED,
  create_commitment: TRUST_LEVELS.LEVEL_2_RULED,
  create_watch: TRUST_LEVELS.LEVEL_2_RULED,
  follow_radar_topic: TRUST_LEVELS.LEVEL_2_RULED,
  create_reminder: TRUST_LEVELS.LEVEL_2_RULED,

  // Level 3 — explicit confirmation mandatory (external, destructive, irreversible)
  send_email: TRUST_LEVELS.LEVEL_3_CONFIRM,
  send_friend_message: TRUST_LEVELS.LEVEL_3_CONFIRM,
  create_shared_space_item: TRUST_LEVELS.LEVEL_3_CONFIRM,
  update_user_profile: TRUST_LEVELS.LEVEL_3_CONFIRM,
  update_user_settings: TRUST_LEVELS.LEVEL_3_CONFIRM,
  forget_memory: TRUST_LEVELS.LEVEL_3_CONFIRM,
  create_calendar_event: TRUST_LEVELS.LEVEL_3_CONFIRM,
  github_create_branch: TRUST_LEVELS.LEVEL_3_CONFIRM,
  github_write_file: TRUST_LEVELS.LEVEL_3_CONFIRM,
  github_create_pr: TRUST_LEVELS.LEVEL_3_CONFIRM,
});

function getTrustLevelForTool(toolName) {
  return TOOL_TRUST_POLICY[toolName] || TRUST_LEVELS.LEVEL_3_CONFIRM;
}

async function listAutomationRules(uid, { db = null } = {}) {
  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  const snap = await root.collection("jarvisAutomationRules").limit(50).get().catch(() => ({ docs: [] }));
  return snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    createdAt: toIso(d.data()?.createdAt),
    updatedAt: toIso(d.data()?.updatedAt),
  }));
}

async function upsertAutomationRule(uid, { actionType, enabled = false, scope = "workspace", maxPerDay = 10, db = null } = {}) {
  const cleanAction = clipInline(actionType || "", 64);
  if (!cleanAction) {
    throw Object.assign(new Error("actionType is required."), { statusCode: 400 });
  }
  const level = getTrustLevelForTool(cleanAction);
  if (level === TRUST_LEVELS.LEVEL_3_CONFIRM) {
    throw Object.assign(
      new Error(`Action "${cleanAction}" is Level 3 (explicit confirmation) and cannot be automated without confirmation.`),
      { statusCode: 403, code: "LEVEL_3_CANNOT_AUTO_RULE" }
    );
  }
  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  const id = `rule_${cleanAction.replace(/[^a-z0-9_]/gi, "_")}`;
  const doc = {
    id,
    uid,
    actionType: cleanAction,
    enabled: Boolean(enabled),
    scope: clipInline(scope || "workspace", 40),
    maxPerDay: Math.min(50, Math.max(1, Number(maxPerDay) || 10)),
    updatedAt: ts(db),
  };
  await root.collection("jarvisAutomationRules").doc(id).set(doc, { merge: true });
  return { ...doc, updatedAt: new Date().toISOString() };
}

/**
 * Evaluates whether an action may execute automatically or requires confirmation.
 * `origin` is "user_request" (explicit user chat command), "proactive", or "background".
 */
async function evaluateTrustPermission(uid, toolName, { origin = "user_request", db = null } = {}) {
  const trustLevel = getTrustLevelForTool(toolName);

  if (trustLevel === TRUST_LEVELS.LEVEL_1_AUTO) {
    return { allowed: true, trustLevel, requiresConfirmation: false, reason: "Level 1 safe automatic operation." };
  }

  if (trustLevel === TRUST_LEVELS.LEVEL_3_CONFIRM) {
    return {
      allowed: false,
      trustLevel,
      requiresConfirmation: true,
      reason: `Level 3 action "${toolName}" requires explicit user confirmation.`,
    };
  }

  // Level 2: In proactive/background modes, MUST have an explicit enabled automation rule.
  // For direct user-initiated requests, allow execution (still logged in audit trail).
  if (origin === "user_request") {
    return { allowed: true, trustLevel, requiresConfirmation: false, reason: "User-initiated Level 2 action." };
  }

  const rules = await listAutomationRules(uid, { db });
  const matched = rules.find((r) => r.actionType === toolName && r.enabled === true);
  if (matched) {
    return {
      allowed: true,
      trustLevel,
      requiresConfirmation: false,
      ruleId: matched.id,
      reason: `Authorized by user rule "${matched.id}".`,
    };
  }

  return {
    allowed: false,
    trustLevel,
    requiresConfirmation: true,
    reason: `No enabled Level 2 automation rule for "${toolName}"; confirmation required.`,
  };
}

async function recordActionLog(
  uid,
  {
    actionName,
    trustLevel = null,
    origin = "jarvis",
    status = "succeeded",
    argsSummary = "",
    verifiedResult = null,
    error = null,
    creditsUsed = 0,
    db = null,
  } = {}
) {
  if (!uid || !actionName) return null;
  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  const id = newId("jact");
  const doc = {
    id,
    uid,
    actionName: clipInline(actionName, 80),
    trustLevel: trustLevel || getTrustLevelForTool(actionName),
    origin: clipInline(origin, 32),
    status: ["succeeded", "failed", "denied", "cancelled", "pending_confirmation"].includes(status)
      ? status
      : "succeeded",
    argsSummary: clip(String(argsSummary || ""), 400),
    verified: Boolean(verifiedResult?.verified),
    resultSummary: clip(String(verifiedResult?.summary || ""), 300),
    error: error ? clipInline(String(error), 240) : null,
    creditsUsed: Math.max(0, Number(creditsUsed) || 0),
    createdAt: ts(db),
  };
  await root.collection("jarvisActionLog").doc(id).set(doc);
  return { ...doc, createdAt: new Date().toISOString() };
}

async function listActionLogs(uid, { limit = 40, db = null } = {}) {
  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  const snap = await root
    .collection("jarvisActionLog")
    .orderBy("createdAt", "desc")
    .limit(Math.min(100, Math.max(1, Number(limit) || 40)))
    .get()
    .catch(() => ({ docs: [] }));
  return {
    actions: snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
      createdAt: toIso(d.data()?.createdAt),
    })),
  };
}

module.exports = {
  TRUST_LEVELS,
  TOOL_TRUST_POLICY,
  getTrustLevelForTool,
  listAutomationRules,
  upsertAutomationRule,
  evaluateTrustPermission,
  recordActionLog,
  listActionLogs,
};
