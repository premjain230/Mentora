/**
 * JARVIS Coordinated Multi-Agent Intelligence
 *
 * Specialized internal agents coordinated by the central JARVIS orchestrator:
 *   - ResearchAgent: Gathers Research Workspace, Knowledge Library, and Web context
 *   - PlanningAgent: Structures natural-language goals into stages, milestones, and deadlines
 *   - MemoryAgent: Retrieves and persists structured memories & decision rationale
 *   - AnalysisAgent: Computes Situation Awareness, Project Watcher, Catch-up, and Decisions
 *   - VerificationAgent: Verifies outputs against grounded tool/context evidence
 *   - ExecutionAgent: Validates and executes approved actions via tools.js
 *
 * Design principles:
 *   - Structured outputs ({ agent, status, data, warnings, confidence })
 *   - Zero unnecessary LLM calls (deterministic-first)
 *   - Strict permission & anti-fabrication enforcement
 *   - One unified JARVIS persona for the user
 */

const { clip, clipInline } = require("../workspace/common");
const { generateCompletion } = require("./providers");
const { extractJson } = require("../_ai");
const researchAdapter = require("./adapters/research");
const libraryAdapter = require("./adapters/library");
const memoryAdapter = require("./adapters/memory");
const intelligence = require("./intelligence");
const { analyzeDecisionOptions } = require("./decisions");

async function runResearchAgent(uid, { query } = {}) {
  const cleanQuery = clipInline(query || "", 200);
  const [researchRes, libraryRes] = await Promise.all([
    cleanQuery
      ? researchAdapter.searchResearch(uid, cleanQuery, { limit: 6 }).catch(() => ({ matches: [] }))
      : researchAdapter.listResearchProjects(uid, { limit: 6 }).catch(() => ({ projects: [] })),
    cleanQuery
      ? libraryAdapter.searchLibrary(uid, cleanQuery, { limit: 6 }).catch(() => ({ matches: [] }))
      : libraryAdapter.listLibraryItems(uid, { limit: 6 }).catch(() => ({ items: [] })),
  ]);

  return {
    agent: "ResearchAgent",
    status: "ok",
    data: {
      researchProjects: researchRes.matches || researchRes.projects || [],
      libraryItems: libraryRes.matches || libraryRes.items || [],
    },
    warnings: [],
    confidence: 0.9,
  };
}

async function runPlanningAgent(uid, { goalText, targetDate = null, category = "personal" } = {}) {
  const cleanGoal = clip(goalText || "", 600);
  if (!cleanGoal) {
    return { agent: "PlanningAgent", status: "error", data: null, warnings: ["Goal text is required."], confidence: 0 };
  }

  // Try structured AI decomposition (Gemini primary -> Groq fallback); fall back deterministically if offline
  try {
    const res = await generateCompletion({
      messages: [
        {
          role: "system",
          content:
            "You are JARVIS PlanningAgent. Break the user's goal into 3-5 concrete, achievable milestones for Learning Allied's Plans system. Return ONLY valid JSON.",
        },
        {
          role: "user",
          content: `Goal: ${cleanGoal}
${targetDate ? `Target date: ${targetDate}` : ""}
Category: ${category}
Return JSON:
{
  "title": "concise plan title (max 80 chars)",
  "desiredOutcome": "clear outcome statement",
  "nextAction": "single immediate practical next action",
  "milestones": [
    { "title": "Stage 1: ...", "description": "...", "dueDate": "YYYY-MM-DD or null" }
  ],
  "potentialObstacles": ["obstacle 1"]
}`,
        },
      ],
      json: true,
      temperature: 0.3,
      maxTokens: 900,
      apiRoute: "/api/jarvis/planning-agent",
    });
    const parsed = extractJson(res.content);
    if (parsed && parsed.title && Array.isArray(parsed.milestones) && parsed.milestones.length > 0) {
      return {
        agent: "PlanningAgent",
        status: "ok",
        data: {
          title: clipInline(parsed.title, 120),
          desiredOutcome: clip(parsed.desiredOutcome || cleanGoal, 300),
          nextAction: clipInline(parsed.nextAction || parsed.milestones[0]?.title || "", 200),
          category,
          targetDate: targetDate || null,
          milestones: parsed.milestones.slice(0, 6).map((m) => ({
            title: clipInline(m.title || "Milestone", 140),
            description: clip(m.description || "", 300),
            dueDate: typeof m.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(m.dueDate) ? m.dueDate : null,
          })),
          potentialObstacles: Array.isArray(parsed.potentialObstacles) ? parsed.potentialObstacles.slice(0, 4) : [],
          requiresUserApproval: true,
        },
        warnings: [],
        confidence: 0.88,
      };
    }
  } catch {}

  // Deterministic structured fallback
  const shortTitle = clipInline(cleanGoal.replace(/^(help me|i want to|plan to)\s+/i, ""), 80) || "New Goal Plan";
  return {
    agent: "PlanningAgent",
    status: "ok",
    data: {
      title: shortTitle,
      desiredOutcome: cleanGoal,
      nextAction: `Define scope and success criteria for "${shortTitle}"`,
      category,
      targetDate: targetDate || null,
      milestones: [
        { title: "Phase 1: Research & Scope", description: "Clarify requirements, constraints, and key resources.", dueDate: null },
        { title: "Phase 2: Core Execution", description: "Complete primary deliverables and validate early results.", dueDate: null },
        { title: "Phase 3: Review & Launch", description: "Verify quality, address gaps, and finalize.", dueDate: targetDate || null },
      ],
      potentialObstacles: ["Scope creep or unclear milestone deadlines"],
      requiresUserApproval: true,
    },
    warnings: ["Generated structured template without live AI decomposition."],
    confidence: 0.65,
  };
}

async function runMemoryAgent(uid, { query, maxItems = 6 } = {}) {
  const res = await memoryAdapter.getRelevantMemoriesForJarvis(uid, query || "", { maxItems });
  return {
    agent: "MemoryAgent",
    status: "ok",
    data: res,
    warnings: res.memoryEnabled ? [] : ["Memory is disabled in user privacy settings."],
    confidence: 0.95,
  };
}

async function runAnalysisAgent(uid, { mode = "situation", question = "", options = [], period = "since_last_checkin" } = {}) {
  if (mode === "decision" && question) {
    const dec = await analyzeDecisionOptions(uid, { question, options });
    return {
      agent: "AnalysisAgent",
      status: "ok",
      data: dec,
      warnings: [],
      confidence: dec.status === "analyzed" ? 0.85 : 0.6,
    };
  }
  if (mode === "catch_up") {
    const summary = await intelligence.generateCatchUpSummary(uid, { period });
    return { agent: "AnalysisAgent", status: "ok", data: summary, warnings: [], confidence: 0.95 };
  }
  if (mode === "project_watcher") {
    const report = await intelligence.getProjectWatcherReport(uid);
    return { agent: "AnalysisAgent", status: "ok", data: report, warnings: [], confidence: 0.95 };
  }
  const situation = await intelligence.buildSituationAwareness(uid);
  return { agent: "AnalysisAgent", status: "ok", data: situation, warnings: [], confidence: 0.95 };
}

/**
 * VerificationAgent: Deterministic, zero-cost verification pass.
 * Checks that the draft response does not claim an action succeeded when no
 * mutating tool succeeded, and flags denied/failed tools clearly.
 */
function runVerificationAgent({ replyText = "", executedTools = [], pendingAction = null } = {}) {
  const warnings = [];
  const text = String(replyText || "");
  const hasSuccessfulMutation = executedTools.some(
    (t) =>
      t.status === "executed" &&
      ["create_plan", "update_plan", "add_plan_milestones", "send_friend_message", "create_calendar_event"].includes(
        t.toolName
      )
  );
  const hasDenied = executedTools.some((t) => t.status === "denied");

  if (!hasSuccessfulMutation && !pendingAction) {
    if (/\b(i have (?:created|added|sent|scheduled|updated) (?:your|the) (?:plan|milestone|message|event))\b/i.test(text)) {
      warnings.push("Draft claimed a write action succeeded without verified tool execution.");
    }
  }

  if (hasDenied && !/permission|cannot access|not authorized|connect/i.test(text)) {
    warnings.push("A tool was denied due to permissions; ensure the user is informed clearly.");
  }

  return {
    agent: "VerificationAgent",
    status: warnings.length === 0 ? "verified" : "flagged",
    data: { verified: warnings.length === 0 },
    warnings,
    confidence: warnings.length === 0 ? 0.95 : 0.6,
  };
}

module.exports = {
  runResearchAgent,
  runPlanningAgent,
  runMemoryAgent,
  runAnalysisAgent,
  runVerificationAgent,
};
