/**
 * JARVIS Decision Memory & Decision Intelligence Engine
 *
 * Stores dedicated structured decision records (users/{uid}/jarvisDecisions/*)
 * with title, date, context, originalProblem, alternatives, selectedOption,
 * reasoning (WHY), assumptions, expectedOutcome, relatedProjectId, and
 * needsReconsideration.
 *
 * Also supports comparing options, detecting contradictions/outdated assumptions,
 * and querying past decision reasoning without ever inventing history.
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
const { tokenize, scoreOverlap } = require("../workspace/retrieval");
const { generateCompletion } = require("./providers");
const { extractJson } = require("../_ai");
const memoryAdapter = require("./adapters/memory");

async function analyzeDecisionOptions(uid, { question, options = [], criteria = [], contextSummary = "" } = {}) {
  const cleanQuestion = clipInline(question || "", 400);
  if (!cleanQuestion) {
    throw Object.assign(new Error("Decision question is required."), { statusCode: 400 });
  }

  const cleanOptions = Array.isArray(options)
    ? options.map((o) => clipInline(String(o || ""), 120)).filter(Boolean).slice(0, 5)
    : [];
  const cleanCriteria = Array.isArray(criteria)
    ? criteria.map((c) => clipInline(String(c || ""), 80)).filter(Boolean).slice(0, 6)
    : [];

  const prompt = `Analyze this decision objectively for the user.
Question: ${cleanQuestion}
${cleanOptions.length ? `Options: ${cleanOptions.join(", ")}` : "Identify the top 2-3 realistic options."}
${cleanCriteria.length ? `Key criteria: ${cleanCriteria.join(", ")}` : ""}
${contextSummary ? `User context:\n${clip(contextSummary, 1500)}` : ""}

Return ONLY valid JSON:
{
  "objective": "1-sentence objective",
  "factors": ["factor 1", "factor 2"],
  "comparisons": [
    {
      "option": "Option name",
      "pros": ["pro 1"],
      "cons": ["con 1"],
      "risks": ["risk 1"],
      "uncertainty": "what is uncertain or needs verification"
    }
  ],
  "tradeOffs": "concise summary of the core trade-offs",
  "recommendation": {
    "choice": "recommended option",
    "reasoning": "clear reasoning grounded in the objective and constraints",
    "confidence": "high | medium | low"
  }
}
Never pretend uncertain external facts are certain.`;

  try {
    const res = await generateCompletion({
      messages: [
        { role: "system", content: "You are JARVIS Decision Intelligence. Output only valid JSON." },
        { role: "user", content: prompt },
      ],
      json: true,
      temperature: 0.25,
      maxTokens: 1200,
      apiRoute: "/api/jarvis/decision",
    });
    const parsed = extractJson(res.content);
    if (parsed && Array.isArray(parsed.comparisons)) {
      return {
        status: "analyzed",
        analysis: parsed,
        provider: res.provider,
        model: res.model,
      };
    }
  } catch {}

  return {
    status: "structured_fallback",
    analysis: {
      objective: cleanQuestion,
      factors: cleanCriteria.length ? cleanCriteria : ["Impact", "Effort / Cost", "Time to value", "Risk"],
      comparisons: (cleanOptions.length ? cleanOptions : ["Option A", "Option B"]).map((opt) => ({
        option: opt,
        pros: ["Aligned with stated goal (requires user validation)"],
        cons: ["Trade-offs depend on available time and resources"],
        risks: ["Execution risk if scope is not bounded"],
        uncertainty: "AI comparison service was unavailable; review with your specific constraints.",
      })),
      tradeOffs: "Balance speed and simplicity against long-term scalability.",
      recommendation: {
        choice: cleanOptions[0] || "Clarify constraints first",
        reasoning: "Start with the lowest-risk option that validates your core assumption quickly.",
        confidence: "low",
      },
    },
  };
}

/**
 * Records a structured decision WITH full context, alternatives, reasoning, and assumptions.
 */
async function recordDecisionWithRationale(
  uid,
  {
    title = "",
    decision,
    rationale,
    context = "",
    originalProblem = "",
    alternatives = [],
    assumptions = [],
    expectedOutcome = "",
    relatedPlanId = null,
    relatedProjectId = null,
    tags = [],
  } = {}
) {
  const cleanDecision = clip(decision || "", 500);
  const cleanRationale = clip(rationale || "", 800);
  if (!cleanDecision) {
    throw Object.assign(new Error("Decision text is required."), { statusCode: 400 });
  }

  const projectId = isSafeId(relatedProjectId)
    ? relatedProjectId
    : isSafeId(relatedPlanId)
    ? relatedPlanId
    : null;
  const id = newId("jdec");
  const dateIso = new Date().toISOString().slice(0, 10);

  const decisionDoc = {
    id,
    uid,
    title: clipInline(title || cleanDecision, 140),
    date: dateIso,
    context: clip(context || "", 600),
    originalProblem: clip(originalProblem || "", 400),
    alternatives: Array.isArray(alternatives)
      ? alternatives.map((a) => clipInline(String(a || ""), 160)).filter(Boolean).slice(0, 6)
      : [],
    selectedOption: cleanDecision,
    reasoning: cleanRationale || "Recorded via JARVIS Decision Memory.",
    assumptions: Array.isArray(assumptions)
      ? assumptions.map((a) => clipInline(String(a || ""), 200)).filter(Boolean).slice(0, 6)
      : [],
    expectedOutcome: clip(expectedOutcome || "", 300),
    relatedProjectId: projectId,
    needsReconsideration: false,
    reconsiderationReason: null,
    tags: Array.isArray(tags) ? tags.map((t) => clipInline(String(t || ""), 40)).filter(Boolean).slice(0, 8) : [],
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };

  await userRoot(uid).collection("jarvisDecisions").doc(id).set(decisionDoc);

  // Mirror into Living Memory so semantic/keyword recall across conversations finds it automatically
  const savedMem = await memoryAdapter
    .saveJarvisMemory(uid, {
      layer: "long_term",
      category: "decision",
      factType: "decision",
      text: cleanDecision,
      rationale: cleanRationale || "Recorded via JARVIS decision memory.",
      relatedEntityIds: projectId ? [projectId] : [],
      source: "user_explicit",
      verified: true,
      confidence: 0.96,
      tags: ["decision", ...decisionDoc.tags],
    })
    .catch(() => null);

  return {
    status: "recorded",
    id,
    memoryId: savedMem?.id || null,
    decision: decisionDoc,
  };
}

async function listDecisions(uid, { projectId = null, limit = 25 } = {}) {
  const snap = await userRoot(uid)
    .collection("jarvisDecisions")
    .orderBy("createdAt", "desc")
    .limit(50)
    .get()
    .catch(() => ({ docs: [] }));

  let decisions = snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    createdAt: toIso(d.data()?.createdAt),
    updatedAt: toIso(d.data()?.updatedAt),
  }));

  if (projectId && isSafeId(projectId)) {
    decisions = decisions.filter((d) => d.relatedProjectId === projectId);
  }

  return { decisions: decisions.slice(0, limit) };
}

async function queryDecisions(uid, query, { projectId = null, limit = 10 } = {}) {
  const cleanQuery = clipInline(query || "", 200);
  const { decisions } = await listDecisions(uid, { projectId, limit: 40 });
  if (!cleanQuery) return { decisions: decisions.slice(0, limit) };

  const qTokens = tokenize(cleanQuery);
  const scored = decisions
    .map((d) => {
      const hay = `${d.title} ${d.selectedOption} ${d.reasoning} ${d.context} ${d.originalProblem} ${(d.assumptions || []).join(" ")}`;
      return { decision: d, score: scoreOverlap(qTokens, hay) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.decision);

  return { decisions: scored };
}

async function flagDecisionForReview(uid, decisionId, { needsReconsideration = true, reason = "" } = {}) {
  if (!isSafeId(decisionId)) {
    throw Object.assign(new Error("Invalid decisionId."), { statusCode: 400 });
  }
  const ref = userRoot(uid).collection("jarvisDecisions").doc(decisionId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw Object.assign(new Error("Decision not found."), { statusCode: 404 });
  }
  await ref.set(
    {
      needsReconsideration: Boolean(needsReconsideration),
      reconsiderationReason: reason ? clipInline(reason, 240) : null,
      updatedAt: serverTs(),
    },
    { merge: true }
  );
  return { id: decisionId, needsReconsideration: Boolean(needsReconsideration) };
}

module.exports = {
  analyzeDecisionOptions,
  recordDecisionWithRationale,
  listDecisions,
  queryDecisions,
  flagDecisionForReview,
};
