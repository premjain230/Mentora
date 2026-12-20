/**
 * JARVIS Adaptive Intelligence Router
 *
 * Automatically chooses the lightest effective execution mode for every
 * message inside the unified JARVIS chat experience:
 *   - conversational: simple greetings, quick Q&A, single short turns
 *   - tool_assisted: workspace actions/lookups (plans, messages, friends, etc.)
 *   - research: focused web/research lookups
 *   - multi_agent: complex tasks dynamically activating 2+ specialists
 *   - multi_stage: very complex tasks with dependency DAG + parallel execution
 */

const { selectAgentsForGoal } = require("./planner");
const { PERMANENT_AGENTS } = require("./agent-definitions");
const { clip, clipInline } = require("../../workspace/common");

const EXECUTION_MODES = Object.freeze({
  CONVERSATIONAL: "conversational",
  TOOL_ASSISTED: "tool_assisted",
  RESEARCH: "research",
  MULTI_AGENT: "multi_agent",
  MULTI_STAGE: "multi_stage",
});

// Mutating or account-specific tool intents MUST stay on the verified tool_assisted path
const WORKSPACE_MUTATION_INTENTS = new Set([
  "clarification_request",
  "message_sending",
  "message_creation",
  "friend_search",
  "plan_creation",
  "plan_modification",
  "milestone_management",
  "shared_space_operations",
  "profile_management",
  "settings_management",
  "follow_up_management",
  "google_workspace_operations",
  "memory_management",
]);

function routeAdaptiveRequest({
  messageText = "",
  intent = null,
  inputMode = "text",
  hasPendingAction = false,
  allowMultiAgent = false,
  explicitTeamRequest = false,
} = {}) {
  const clean = clip(messageText || "", 4000).trim();
  const primaryIntent = intent?.primaryIntent || "general_question";
  const intents = Array.isArray(intent?.intents) ? intent.intents : [primaryIntent];
  const requiredModules = Array.isArray(intent?.requiredModules) ? intent.requiredModules : [];

const DIRECT_ACTION_INTENTS = new Set([
  "clarification_request",
  "message_sending",
  "message_creation",
  "friend_search",
  "profile_management",
  "settings_management",
  "follow_up_management",
  "google_workspace_operations",
  "memory_management",
]);

  // Voice turns, pending confirmations, and direct side-effect actions stay on the fast verified path
  if (inputMode === "voice" || hasPendingAction || DIRECT_ACTION_INTENTS.has(primaryIntent)) {
    return {
      mode: requiredModules.length > 0 ? EXECUTION_MODES.TOOL_ASSISTED : EXECUTION_MODES.CONVERSATIONAL,
      reason: "Handled directly via fast verified JARVIS path.",
      selection: null,
    };
  }

  // STRICT RULE: AI Agent Teams ONLY activate when explicitly requested by the user.
  // When explicitly requested, honor it even if the goal mentions planning/researching.
  // Normal Chat and normal JARVIS questions never spawn multi-agent teams automatically.
  if (explicitTeamRequest === true && allowMultiAgent !== false) {
    const selection = selectAgentsForGoal(clean, { allowTemporary: true });
    const isMultiStage =
      selection.complexity === "complex" ||
      selection.selectedPermanentIds.length >= 4 ||
      selection.recruitedTemporaryAgents.length > 0;
    return {
      mode: isMultiStage ? EXECUTION_MODES.MULTI_STAGE : EXECUTION_MODES.MULTI_AGENT,
      reason: `Explicitly requested AI Agent Team: ${selection.rationale}`,
      selection,
    };
  }

  if (WORKSPACE_MUTATION_INTENTS.has(primaryIntent)) {
    return {
      mode: requiredModules.length > 0 ? EXECUTION_MODES.TOOL_ASSISTED : EXECUTION_MODES.CONVERSATIONAL,
      reason: "Handled directly via fast verified JARVIS path.",
      selection: null,
    };
  }

  if (intents.includes("web_search") || primaryIntent === "research_operations") {
    return {
      mode: EXECUTION_MODES.RESEARCH,
      reason: "Focused research/web lookup without full team overhead.",
      selection: null,
    };
  }

  if (requiredModules.length > 0) {
    return {
      mode: EXECUTION_MODES.TOOL_ASSISTED,
      reason: `Connected workspace tool lookup (${requiredModules.join(", ")}).`,
      selection: null,
    };
  }

  return {
    mode: EXECUTION_MODES.CONVERSATIONAL,
    reason: "Straightforward query handled directly.",
    selection: null,
  };
}

/**
 * Builds a compact, real-data execution snapshot safe to stream over SSE
 * and persist on assistant messages for UI display & follow-up continuity.
 */
function buildExecutionSummary(task, mode = EXECUTION_MODES.MULTI_AGENT) {
  if (!task) return null;
  const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
  const agents = subtasks.map((s) => ({
    id: s.agentId,
    name: s.agentName || PERMANENT_AGENTS[s.agentId]?.name || s.agentId,
    role: PERMANENT_AGENTS[s.agentId]?.role || (s.agentKind === "temporary" ? "Specialist (Temp)" : "Specialist"),
    objective: clipInline(s.objective || "", 140),
    stage: s.stage || 1,
    status: s.status || "PENDING",
    summary: s.output?.summary ? clip(s.output.summary, 220) : null,
    error: s.error ? clipInline(s.error, 160) : null,
    latencyMs: s.output?.latencyMs || null,
  }));

  const findings = Array.isArray(task.findings)
    ? task.findings
        .filter((f) => f.agentId !== "critic")
        .slice(0, 6)
        .map((f) => ({
          agentId: f.agentId,
          title: clipInline(f.title || f.agentId, 100),
          summary: clip(f.summary || "", 240),
        }))
    : [];

  return {
    taskId: task.id,
    mode,
    status: task.status,
    complexity: task.complexity || "moderate",
    agentCount: agents.length,
    completedCount: agents.filter((a) => a.status === "COMPLETED").length,
    progressPct: typeof task.progressPct === "number" ? task.progressPct : 0,
    durationMs: task.durationMs || 0,
    agents,
    findings,
    verification: task.verification
      ? {
          approved: Boolean(task.verification.approved),
          score: typeof task.verification.score === "number" ? task.verification.score : 0,
          summary: clipInline(task.verification.summary || "", 220),
        }
      : null,
    uncertainties: Array.isArray(task.unresolvedUncertainty)
      ? task.unresolvedUncertainty.slice(0, 3).map((u) => clipInline(u, 200))
      : [],
  };
}

module.exports = {
  EXECUTION_MODES,
  routeAdaptiveRequest,
  buildExecutionSummary,
};
