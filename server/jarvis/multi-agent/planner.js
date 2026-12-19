/**
 * JARVIS Task Understanding, Dynamic Agent Selection & Recruitment Engine
 *
 * Responsibilities:
 *   1. Classify task complexity (simple | moderate | complex)
 *   2. Decide whether multi-agent execution is even needed (simple queries skip it!)
 *   3. Select ONLY the relevant subset of the 8 permanent specialist agents
 *   4. Recruit bounded temporary specialist agents from approved templates when needed
 *   5. Build a dependency-aware DAG task plan identifying parallel vs sequential stages
 */

const { DEFAULT_LIMITS, TASK_STATES } = require("./constants");
const {
  PERMANENT_AGENTS,
  TEMPORARY_AGENT_TEMPLATES,
  instantiateTemporaryAgent,
} = require("./agent-definitions");
const { newId, clip, clipInline } = require("../../workspace/common");

const SIMPLE_QUERY_PATTERNS = [
  /^(hi|hello|hey|good morning|good afternoon|good evening|thanks|thank you|bye|ok|okay)[\s!?.]*$/i,
  /^what is \d+\s*[+\-*/]\s*\d+\??$/i,
  /^what (time|date|day) is it\??$/i,
];

function scoreKeywords(lowerText, keywords = []) {
  let score = 0;
  for (const kw of keywords) {
    if (lowerText.includes(kw)) score += kw.includes(" ") ? 2 : 1;
  }
  return score;
}

/**
 * Deterministic, fast (<1ms) task understanding and dynamic agent selection.
 * Zero LLM cost for routing!
 */
function selectAgentsForGoal(goalText, { taskId = null, allowTemporary = true } = {}) {
  const clean = clip(goalText || "", 4000).trim();
  const lower = clean.toLowerCase();
  const wordCount = clean.split(/\s+/).filter(Boolean).length;

  // 1. Simple single-turn queries do NOT need a multi-agent team.
  if (
    SIMPLE_QUERY_PATTERNS.some((re) => re.test(clean)) ||
    (wordCount <= 6 && !/\b(research|analy[sz]e|strategy|plan|bug|code|report|data|market|compare|international|opportunities|build|write|draft)\b/i.test(lower))
  ) {
    return {
      requiresMultiAgent: false,
      complexity: "simple",
      rationale: "Straightforward query that JARVIS can answer directly without spawning specialist agents.",
      selectedPermanentIds: [],
      recruitedTemporaryAgents: [],
      droppedAgents: Object.keys(PERMANENT_AGENTS),
    };
  }

  // 2. Score all 8 permanent specialist agents
  const scores = {};
  for (const [id, def] of Object.entries(PERMANENT_AGENTS)) {
    if (id === "critic") continue; // Critic is attached automatically for verification when multi-agent runs
    scores[id] = scoreKeywords(lower, def.keywords);
  }

  // Heuristic domain boosts matching common real-world workflows
  const isResearchOrMarket = /\b(research|market|international|global|opportunit|competitor|trend|industry|landscape)\b/i.test(lower);
  const isCodingTask = /\b(bug|fix|code|error|exception|stack\s*trace|refactor|unit test|typescript|javascript|python|api|function|debug)\b/i.test(lower);
  const isStrategyTask = /\b(strateg|roadmap|plan|prioriti[sz]|launch|expand|grow|next steps|go-to-market)\b/i.test(lower);
  const isWritingTask = /\b(write|draft|email|report|memo|document|proposal|blog|article|executive summary|letter)\b/i.test(lower);
  const isDataTask = /\b(data|dataset|csv|metric|kpi|chart|graph|calculate|percentage|trend|forecast|revenue|numbers)\b/i.test(lower);

  if (isResearchOrMarket) {
    scores.research += 3;
    scores.web_intelligence += 3;
    scores.analysis += 2;
    if (/\b(opportunit|expand|international|market|strateg|grow)\b/i.test(lower)) {
      scores.strategy += 3;
      scores.data_intelligence += 2;
    }
  }
  if (isCodingTask) {
    scores.coding += 4;
    scores.analysis += 2;
  }
  if (isStrategyTask) {
    scores.strategy += 3;
    scores.analysis += 2;
  }
  if (isWritingTask) {
    scores.writing += 3;
  }
  if (isDataTask) {
    scores.data_intelligence += 3;
    scores.analysis += 1;
  }

  const selected = new Set(
    Object.entries(scores)
      .filter(([, s]) => s >= 2)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id)
  );

  // If nothing hit threshold >= 2, pick the top scoring domain agent + analysis
  if (selected.size === 0) {
    const top = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] > 0) selected.add(top[0]);
    else selected.add("research");
    selected.add("analysis");
  }

  // Always avoid dragging in Coding for pure non-technical strategy/research tasks
  if (isResearchOrMarket && !isCodingTask) {
    selected.delete("coding");
  }

  // Cap permanent specialists before adding Critic so tasks stay lean and economical
  const orderedPermanent = [...selected].slice(0, 6);

  // Attach Critic & Verification Agent for multi-agent quality assurance
  if (!orderedPermanent.includes("critic") && orderedPermanent.length >= 2) {
    orderedPermanent.push("critic");
  }

  // 3. Controlled Temporary Agent Recruitment (max 2 per task)
  const recruitedTemporaryAgents = [];
  if (allowTemporary) {
    const tplScores = Object.values(TEMPORARY_AGENT_TEMPLATES)
      .map((tpl) => ({ tpl, score: scoreKeywords(lower, tpl.keywords) }))
      .filter((x) => x.score >= 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, DEFAULT_LIMITS.maxTemporaryAgentsPerTask);

    for (const { tpl } of tplScores) {
      recruitedTemporaryAgents.push(
        instantiateTemporaryAgent(tpl.templateId, {
          taskId,
          customObjective: `Contribute ${tpl.role} expertise to: ${clipInline(clean, 180)}`,
        })
      );
    }
  }

  const complexity =
    orderedPermanent.length >= 4 || recruitedTemporaryAgents.length > 0 || wordCount > 35
      ? "complex"
      : "moderate";

  const droppedAgents = Object.keys(PERMANENT_AGENTS).filter((id) => !orderedPermanent.includes(id));

  return {
    requiresMultiAgent: true,
    complexity,
    rationale: `Selected ${orderedPermanent.length} specialist agent(s)${
      recruitedTemporaryAgents.length > 0 ? ` and ${recruitedTemporaryAgents.length} temporary specialist(s)` : ""
    } based on task domain and complexity.`,
    selectedPermanentIds: orderedPermanent,
    recruitedTemporaryAgents,
    droppedAgents,
  };
}

/**
 * Builds a dependency-aware DAG task plan.
 * Stage 1 (parallel): information gathering / primary domain work (research, web_intelligence, data_intelligence, coding, temp specialists)
 * Stage 2 (parallel/seq): synthesis & reasoning (analysis) depending on Stage 1
 * Stage 3 (parallel/seq): action & deliverables (strategy, writing) depending on Stage 2
 * Stage 4 (sequential): Critic & Verification Agent reviewing all prior outputs
 */
function buildTaskPlan({ taskId, goal, selection, contextSummary = "" }) {
  const subtasks = [];
  const permanent = selection.selectedPermanentIds || [];
  const tempAgents = selection.recruitedTemporaryAgents || [];
  const has = (id) => permanent.includes(id);

  const stage1Ids = [];
  const makeSubtask = (agentId, objective, instructions, dependencies = [], stage = 1, agentMeta = null) => {
    const id = newId("sub");
    subtasks.push({
      id,
      taskId,
      agentId,
      agentName: agentMeta?.name || PERMANENT_AGENTS[agentId]?.name || agentId,
      agentKind: agentMeta?.kind || "permanent",
      stage,
      objective: clipInline(objective, 240),
      instructions: clip(instructions, 1200),
      inputContext: clip(contextSummary, 1000),
      dependencies,
      status: TASK_STATES.PENDING,
      output: null,
      error: null,
      attempts: 0,
      revisions: 0,
      createdAt: new Date().toISOString(),
      startedAt: null,
      completedAt: null,
    });
    return id;
  };

  // Stage 1: Independent parallel gatherers / domain specialists
  if (has("research")) {
    stage1Ids.push(
      makeSubtask(
        "research",
        "Gather core background evidence and identify knowledge gaps",
        `Research the user's goal thoroughly: "${goal}". Collect evidence, compare perspectives, and list missing facts.`,
        [],
        1
      )
    );
  }
  if (has("web_intelligence")) {
    stage1Ids.push(
      makeSubtask(
        "web_intelligence",
        "Collect live web intelligence, competitors, trends, and URLs",
        `Gather current web intelligence relevant to: "${goal}". Include source URLs and publication dates where available.`,
        [],
        1
      )
    );
  }
  if (has("data_intelligence")) {
    stage1Ids.push(
      makeSubtask(
        "data_intelligence",
        "Analyse quantitative data, trends, and chart specifications",
        `Perform quantitative analysis, calculations, and chart-ready insights for: "${goal}". Flag missing numbers explicitly.`,
        [],
        1
      )
    );
  }
  if (has("coding")) {
    stage1Ids.push(
      makeSubtask(
        "coding",
        "Diagnose technical issue, propose code fix, and outline tests",
        `Handle the engineering portion of: "${goal}". Identify bugs, provide clean code, edge cases, and test ideas. Do not claim production changes.`,
        [],
        1
      )
    );
  }
  for (const temp of tempAgents) {
    stage1Ids.push(
      makeSubtask(
        temp.id,
        temp.responsibilities[0] || `Provide ${temp.role} insights`,
        `Apply your bounded ${temp.role} expertise to: "${goal}". Stay strictly within your role.`,
        [],
        1,
        temp
      )
    );
  }

  // Stage 2: Analysis (depends on Stage 1)
  const stage2Ids = [];
  if (has("analysis")) {
    stage2Ids.push(
      makeSubtask(
        "analysis",
        "Synthesise findings, weigh evidence, and evaluate trade-offs",
        `Critically analyse all upstream findings for: "${goal}". Identify patterns, weaknesses, risks, and logical conclusions.`,
        [...stage1Ids],
        2
      )
    );
  }

  const upstreamForStage3 = stage2Ids.length > 0 ? stage2Ids : stage1Ids;

  // Stage 3: Strategy & Writing (can run in parallel with each other after Analysis)
  const stage3Ids = [];
  if (has("strategy")) {
    stage3Ids.push(
      makeSubtask(
        "strategy",
        "Build prioritized strategy and concrete next steps",
        `Develop a prioritized, actionable strategy and roadmap for: "${goal}". Include risks, dependencies, and success metrics.`,
        [...upstreamForStage3],
        3
      )
    );
  }
  if (has("writing")) {
    stage3Ids.push(
      makeSubtask(
        "writing",
        "Draft clear, polished final deliverable",
        `Produce a clear, well-structured deliverable addressing: "${goal}". Use ONLY facts established by upstream agents.`,
        [...upstreamForStage3, ...(has("strategy") ? [] : [])],
        3
      )
    );
  }

  // Stage 4: Critic & Verification Agent (depends on all prior non-critic subtasks)
  const allWorkIds = subtasks.map((s) => s.id);
  if (has("critic") && allWorkIds.length > 0) {
    makeSubtask(
      "critic",
      "Independently verify accuracy, evidence, contradictions, and completeness",
      `Critically verify all agent outputs for: "${goal}". Reject weak or unsupported claims and provide targeted revision instructions.`,
      allWorkIds,
      4
    );
  }

  // Enforce hard subtask cap
  const boundedSubtasks = subtasks.slice(0, DEFAULT_LIMITS.maxSubtasksPerTask);

  const stages = [1, 2, 3, 4]
    .map((stageNum) => ({
      stage: stageNum,
      parallel: boundedSubtasks.filter((s) => s.stage === stageNum).length > 1,
      subtaskIds: boundedSubtasks.filter((s) => s.stage === stageNum).map((s) => s.id),
      agents: boundedSubtasks.filter((s) => s.stage === stageNum).map((s) => s.agentId),
    }))
    .filter((st) => st.subtaskIds.length > 0);

  return {
    taskId,
    goal: clip(goal, 4000),
    complexity: selection.complexity,
    rationale: selection.rationale,
    stages,
    subtasks: boundedSubtasks,
    createdAt: new Date().toISOString(),
  };
}

module.exports = {
  selectAgentsForGoal,
  buildTaskPlan,
};
