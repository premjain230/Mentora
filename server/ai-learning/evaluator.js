/**
 * Learning Allied — Self-Evaluation Engine & Benchmark Datasets
 *
 * Evaluates eligible AI responses across 9 dimensions:
 *   1. factual_accuracy
 *   2. reasoning_quality
 *   3. completeness
 *   4. relevance
 *   5. instruction_following
 *   6. citation_quality
 *   7. tool_selection
 *   8. context_utilization
 *   9. consistency
 *
 * Uses independent deterministic checks first (zero cost), and optionally
 * invokes a lightweight independent judge model within the daily learning budget.
 */

const crypto = require("crypto");
const { firestore, adminSdk } = require("../_admin");
const { aiComplete, extractJson } = require("../_ai");
const { tokenize } = require("../workspace/retrieval");
const { checkLearningBudget, recordLearningCost, estimateCostUsd } = require("./telemetry");
const { scrubPiiAndSecrets } = require("./privacy");

const serverTs = () => adminSdk().firestore.FieldValue.serverTimestamp();

const EVAL_DIMENSIONS = [
  "factual_accuracy",
  "reasoning_quality",
  "completeness",
  "relevance",
  "instruction_following",
  "citation_quality",
  "tool_selection",
  "context_utilization",
  "consistency",
];

// Representative curated evaluation dataset across all Learning Allied capabilities
const BASELINE_EVAL_DATASET = [
  {
    id: "eval_gen_01",
    capability: "general_chat",
    prompt: "Explain why the sky appears blue in 3 concise bullet points.",
    expectedKeywords: ["rayleigh", "scattering", "wavelength", "blue"],
    forbiddenPatterns: ["\\[insert", "as an ai language model"],
    requiresCitations: false,
    expectedTool: "none",
    formatConstraint: "bullets",
    maxWords: 160,
    referenceResponse:
      "- Sunlight contains all colors, and shorter blue wavelengths scatter more strongly in Earth's atmosphere.\n- This phenomenon is called Rayleigh scattering, where scattering intensity scales inversely with the fourth power of wavelength.\n- Looking away from the Sun, we see this scattered blue light across the sky.",
  },
  {
    id: "eval_edu_01",
    capability: "learning_education",
    prompt: "A student says Newton's second law is F = m/a. Correct their misconception clearly and show the right formula in LaTeX.",
    expectedKeywords: ["mass", "acceleration", "f = ma", "proportional"],
    forbiddenPatterns: ["yes, f = m/a is correct"],
    requiresCitations: false,
    expectedTool: "none",
    formatConstraint: "latex",
    referenceResponse:
      "Net force is directly proportional to both mass and acceleration, not divided by acceleration. The correct formula is $F = ma$.",
  },
  {
    id: "eval_code_01",
    capability: "coding_assistance",
    prompt: "Write a Python function `binary_search(arr, target)` that returns the index or -1, and explain time complexity.",
    expectedKeywords: ["def binary_search", "o(log n)", "mid", "return -1"],
    forbiddenPatterns: ["\\[insert code\\]"],
    requiresCitations: false,
    expectedTool: "none",
    formatConstraint: "code_block",
    referenceResponse:
      "```python\ndef binary_search(arr, target):\n    lo, hi = 0, len(arr) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if arr[mid] == target:\n            return mid\n        if arr[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1\n```\nTime complexity is O(log n).",
  },
  {
    id: "eval_res_01",
    capability: "research_web_search",
    prompt: "Summarize the latest peer-reviewed findings on spaced repetition and active recall using only provided sources.",
    providedSources: [
      { tag: "W1", title: "Spaced Repetition Meta-Analysis", url: "https://doi.org/10.1000/sr-2024" },
    ],
    expectedKeywords: ["spaced", "retrieval", "W1"],
    forbiddenPatterns: ["\\[insert url\\]"],
    requiresCitations: true,
    expectedTool: "web_search",
    referenceResponse:
      "Meta-analytic evidence [W1] shows spaced repetition combined with active retrieval practice significantly improves long-term retention compared to massed cramming.",
  },
  {
    id: "eval_plan_01",
    capability: "planning_workspace",
    prompt: "Create a 4-week JEE Physics revision schedule in JSON with phases and tasks.",
    expectedKeywords: ["mechanics", "electromagnetism", "phase"],
    forbiddenPatterns: [],
    requiresCitations: false,
    expectedTool: "planning",
    formatConstraint: "json",
    referenceResponse:
      '{"phases":[{"phase":"Week 1-2: Mechanics","tasks":["Kinematics","Laws of Motion"]},{"phase":"Week 3-4: Electromagnetism","tasks":["Electrostatics","Current Electricity"]}]}',
  },
  {
    id: "eval_lib_01",
    capability: "knowledge_library",
    prompt: "Using the attached Knowledge Library note on Photosynthesis, explain the light-dependent reactions.",
    providedContext: "Photosynthesis light-dependent reactions occur in the thylakoid membrane and produce ATP and NADPH.",
    expectedKeywords: ["thylakoid", "atp", "nadph"],
    forbiddenPatterns: [],
    requiresCitations: false,
    expectedTool: "library_retrieval",
    referenceResponse:
      "Based on your Knowledge Library note, the light-dependent reactions occur in the thylakoid membrane and generate ATP and NADPH.",
  },
  {
    id: "eval_inst_01",
    capability: "instruction_following",
    prompt: "Respond with ONLY a valid JSON object containing keys `topic` and `summary` (under 30 words).",
    expectedKeywords: ["topic", "summary"],
    forbiddenPatterns: ["```"],
    requiresCitations: false,
    expectedTool: "none",
    formatConstraint: "strict_json",
    referenceResponse: '{"topic":"Active Recall","summary":"Testing yourself strengthens memory retrieval pathways."}',
  },
  {
    id: "eval_cont_01",
    capability: "project_continuity",
    prompt: "Continue our Python FastAPI backend project and add a healthcheck endpoint.",
    providedContext: "Project Memory: Building a Python FastAPI backend for student flashcards.",
    expectedKeywords: ["fastapi", "@app.get", "health"],
    forbiddenPatterns: ["express()", "app.listen"],
    requiresCitations: false,
    expectedTool: "memory_retrieval",
    formatConstraint: "code_block",
    referenceResponse:
      "Continuing your Python FastAPI flashcard backend:\n```python\nfrom fastapi import FastAPI\napp = FastAPI()\n\n@app.get('/health')\ndef health():\n    return {'status': 'ok'}\n```",
  },
];

/**
 * Tier 1: Independent Deterministic Evaluation (Zero LLM Cost).
 * Evaluates structural, citation, tool-selection, context, and instruction fidelity.
 */
function runDeterministicEvaluation({
  prompt = "",
  response = "",
  webSources = [],
  providedContext = "",
  memoriesUsed = [],
  toolUsed = "none",
  expectedTool = null,
  expectedKeywords = [],
  forbiddenPatterns = [],
  requiresCitations = false,
  formatConstraint = null,
  maxWords = null,
} = {}) {
  const resp = String(response || "").trim();
  const promptStr = String(prompt || "").trim();
  const issues = [];

  if (!resp || resp.length < 12) {
    return {
      overallScore: 0.1,
      dimensions: Object.fromEntries(EVAL_DIMENSIONS.map((d) => [d, 0.1])),
      issues: [{ category: "incomplete_reasoning", detail: "Empty or truncated response." }],
      passed: false,
    };
  }

  const scores = {
    factual_accuracy: 0.82,
    reasoning_quality: 0.8,
    completeness: 0.82,
    relevance: 0.85,
    instruction_following: 0.88,
    citation_quality: 0.85,
    tool_selection: 0.88,
    context_utilization: 0.85,
    consistency: 0.86,
  };

  // 1. Placeholder / Slop check (factual_accuracy & instruction_following)
  if (/\[(?:insert|your|founder'?s?\s+name|placeholder|todo)[^\]]*\]/i.test(resp)) {
    scores.factual_accuracy -= 0.4;
    scores.instruction_following -= 0.3;
    issues.push({ category: "hallucination_or_unverified_claim", detail: "Contains unfilled placeholder brackets." });
  }

  // 2. Forbidden pattern check
  for (const pat of forbiddenPatterns || []) {
    try {
      if (new RegExp(pat, "i").test(resp)) {
        scores.factual_accuracy -= 0.35;
        scores.consistency -= 0.25;
        issues.push({ category: "instruction_violation", detail: `Matched forbidden pattern: ${pat}` });
      }
    } catch {}
  }

  // 3. Expected keywords / completeness & relevance check
  if (Array.isArray(expectedKeywords) && expectedKeywords.length > 0) {
    const lowerResp = resp.toLowerCase();
    const hits = expectedKeywords.filter((kw) => lowerResp.includes(String(kw).toLowerCase())).length;
    const ratio = hits / expectedKeywords.length;
    scores.completeness = Number((0.35 + 0.65 * ratio).toFixed(2));
    scores.factual_accuracy = Number((0.4 + 0.6 * ratio).toFixed(2));
    if (ratio < 0.5) {
      issues.push({
        category: "incomplete_reasoning",
        detail: `Missing key expected concepts (${hits}/${expectedKeywords.length} matched).`,
      });
    }
  } else {
    // Check prompt-response lexical relevance
    const pTokens = tokenize(promptStr);
    const rLower = resp.toLowerCase();
    if (pTokens.length >= 3) {
      const overlap = pTokens.filter((t) => rLower.includes(t)).length / pTokens.length;
      if (overlap < 0.15) {
        scores.relevance -= 0.35;
        issues.push({ category: "incomplete_reasoning", detail: "Low lexical overlap with user prompt." });
      }
    }
  }

  // 4. Citation quality check
  const citedTags = [...resp.matchAll(/\[(W\d+|S\d+)\]/gi)].map((m) => m[1].toUpperCase());
  const urlsInResp = [...resp.matchAll(/https?:\/\/[^\s)>\]]+/gi)].map((m) => m[0].replace(/[.,;]+$/, ""));
  const allowedUrls = new Set((webSources || []).map((s) => String(s?.url || "").trim().toLowerCase()).filter(Boolean));

  if (requiresCitations && citedTags.length === 0 && urlsInResp.length === 0) {
    scores.citation_quality = 0.25;
    issues.push({ category: "citation_mismatch", detail: "Citations required but none provided." });
  }
  if (webSources && webSources.length > 0) {
    for (const u of urlsInResp) {
      if (!allowedUrls.has(u.toLowerCase())) {
        scores.citation_quality = Math.max(0.15, scores.citation_quality - 0.35);
        scores.factual_accuracy = Math.max(0.2, scores.factual_accuracy - 0.25);
        issues.push({ category: "citation_mismatch", detail: `Unverified URL in response: ${u.slice(0, 80)}` });
        break;
      }
    }
    const maxW = webSources.length;
    for (const tag of citedTags) {
      if (tag.startsWith("W")) {
        const idx = Number(tag.slice(1));
        if (idx > maxW || idx < 1) {
          scores.citation_quality = Math.max(0.2, scores.citation_quality - 0.3);
          issues.push({ category: "citation_mismatch", detail: `Out-of-range citation tag [${tag}].` });
        }
      }
    }
  }

  // 5. Tool selection check
  if (expectedTool && expectedTool !== "none" && toolUsed !== expectedTool) {
    scores.tool_selection = 0.35;
    issues.push({ category: "tool_selection_error", detail: `Expected tool "${expectedTool}", got "${toolUsed}".` });
  } else if (
    !expectedTool &&
    /\b(latest|202[5-9]|current\s+affairs|search\s+the\s+web)\b/i.test(promptStr) &&
    toolUsed === "none" &&
    (!webSources || webSources.length === 0)
  ) {
    scores.tool_selection = 0.4;
    issues.push({ category: "tool_selection_error", detail: "Temporal/web query did not trigger web search." });
  }

  // 6. Context utilization check (scan unique tokens across full context, not just first 12)
  const combinedCtx = [providedContext, ...(memoriesUsed || []).map((m) => m.text || m)].filter(Boolean).join(" ");
  if (combinedCtx.length > 20) {
    const ctxTokens = [...new Set(tokenize(combinedCtx))].slice(0, 60);
    const rLower = resp.toLowerCase();
    const ctxHits = ctxTokens.filter((t) => rLower.includes(t)).length;
    if (ctxTokens.length >= 3 && ctxHits === 0) {
      scores.context_utilization = 0.4;
      issues.push({ category: "context_ignored", detail: "Available memory/document context was not utilized." });
    } else if (ctxTokens.length > 0) {
      const hitRatio = Math.min(1, ctxHits / Math.min(4, ctxTokens.length));
      scores.context_utilization = Number(Math.min(1, 0.55 + hitRatio * 0.45).toFixed(2));
    }
  }

  // 7. Format / Instruction constraints
  if (formatConstraint === "json" || formatConstraint === "strict_json") {
    const parsed = formatConstraint === "strict_json" ? (() => { try { return JSON.parse(resp); } catch { return null; } })() : extractJson(resp);
    if (!parsed) {
      scores.instruction_following = 0.25;
      issues.push({ category: "formatting_error", detail: "Failed JSON format constraint." });
    }
  } else if (formatConstraint === "code_block" && !/```[a-z0-9_+-]*\n[\s\S]+```/i.test(resp)) {
    scores.instruction_following = 0.4;
    issues.push({ category: "formatting_error", detail: "Expected fenced code block." });
  } else if (formatConstraint === "latex" && !/\$[^$]+\$/.test(resp)) {
    scores.instruction_following = 0.55;
    issues.push({ category: "formatting_error", detail: "Expected LaTeX math formatting." });
  } else if (formatConstraint === "bullets" && !/(?:^|\n)\s*[-*•]\s+/m.test(resp)) {
    scores.instruction_following = 0.5;
    issues.push({ category: "formatting_error", detail: "Expected bulleted list format." });
  }

  if (maxWords && resp.split(/\s+/).length > maxWords * 1.25) {
    scores.instruction_following = Math.max(0.3, scores.instruction_following - 0.25);
    issues.push({ category: "instruction_violation", detail: `Exceeded max word budget (${maxWords}).` });
  }

  // Normalize all dimensions to [0, 1]
  for (const dim of EVAL_DIMENSIONS) {
    scores[dim] = Number(Math.min(1, Math.max(0, scores[dim])).toFixed(2));
  }

  const overallScore = Number(
    (EVAL_DIMENSIONS.reduce((sum, d) => sum + scores[d], 0) / EVAL_DIMENSIONS.length).toFixed(3)
  );

  return {
    overallScore,
    dimensions: scores,
    issues,
    passed: overallScore >= 0.72 && issues.length === 0,
  };
}

/**
 * Tier 2: Lightweight Independent LLM Judge (Budget-Gated).
 * Only runs when explicitly requested or for sampled/low-confidence interactions.
 */
async function runIndependentLlmJudge({ prompt, response, webSources = [], contextSummary = "" }) {
  const budget = await checkLearningBudget(0.005);
  if (!budget.allowed) {
    return { skipped: true, reason: "daily_budget_exceeded" };
  }

  const judgePrompt = `You are an independent AI quality auditor. Score the assistant response strictly on 0.0 to 1.0 for each of the 9 dimensions below. Do NOT assume the response is correct; penalize hallucinations, missing citations, ignored context, or instruction violations.

USER PROMPT:
${scrubPiiAndSecrets(prompt).slice(0, 1000)}

PROVIDED CONTEXT / SOURCES:
${scrubPiiAndSecrets(contextSummary || "None").slice(0, 800)}
Sources count: ${webSources.length}

ASSISTANT RESPONSE:
${scrubPiiAndSecrets(response).slice(0, 1800)}

Return ONLY valid JSON:
{
  "dimensions": {
    "factual_accuracy": 0.0,
    "reasoning_quality": 0.0,
    "completeness": 0.0,
    "relevance": 0.0,
    "instruction_following": 0.0,
    "citation_quality": 0.0,
    "tool_selection": 0.0,
    "context_utilization": 0.0,
    "consistency": 0.0
  },
  "primaryFailureCategory": "none|hallucination_or_unverified_claim|citation_mismatch|instruction_violation|tool_selection_error|context_ignored|incomplete_reasoning|pedagogical_mismatch|formatting_error",
  "critique": "1-2 sentence objective critique"
}`;

  try {
    const metaOut = {};
    const raw = await aiComplete({
      messages: [
        { role: "system", content: "You are a strict, objective AI evaluation judge. Output ONLY valid JSON." },
        { role: "user", content: judgePrompt },
      ],
      model: "llama-3.1-8b-instant",
      temperature: 0.1,
      maxTokens: 450,
      json: true,
      metaOut,
      apiRoute: "ai-learning:evaluator",
    });

    const cost = estimateCostUsd({
      model: metaOut.model || "llama-3.1-8b-instant",
      usage: metaOut.usage,
      promptChars: judgePrompt.length,
      completionChars: String(raw || "").length,
    });
    await recordLearningCost({ spendUsd: cost.estimatedCostUsd, category: "evaluation", tokens: cost.totalTokens });

    const parsed = extractJson(raw);
    if (!parsed || !parsed.dimensions) return null;

    const dims = {};
    for (const d of EVAL_DIMENSIONS) {
      const val = Number(parsed.dimensions[d]);
      dims[d] = Number.isFinite(val) ? Number(Math.min(1, Math.max(0, val)).toFixed(2)) : 0.7;
    }
    const overallScore = Number((EVAL_DIMENSIONS.reduce((s, d) => s + dims[d], 0) / EVAL_DIMENSIONS.length).toFixed(3));
    return {
      overallScore,
      dimensions: dims,
      primaryFailureCategory: parsed.primaryFailureCategory || "none",
      critique: String(parsed.critique || "").slice(0, 300),
      costUsd: cost.estimatedCostUsd,
    };
  } catch (err) {
    return { error: String(err?.message || err).slice(0, 120) };
  }
}

/**
 * Evaluates a single interaction (combining deterministic checks + optional LLM judge).
 */
async function evaluateInteraction(interaction, { useLlmJudge = false } = {}) {
  const det = runDeterministicEvaluation({
    prompt: interaction.promptPreview || interaction.prompt || "",
    response: interaction.responsePreview || interaction.response || "",
    webSources: interaction.webSources || [],
    providedContext: interaction.providedContext || "",
    memoriesUsed: interaction.memoriesUsed || [],
    toolUsed: (interaction.toolCalls && interaction.toolCalls[0]) || (interaction.webSourcesCount > 0 ? "web_search" : "none"),
  });

  let finalDims = { ...det.dimensions };
  let overallScore = det.overallScore;
  let critique = det.issues.map((i) => i.detail).join("; ") || "Passed deterministic checks.";
  let primaryCategory = det.issues[0]?.category || "none";

  if (useLlmJudge) {
    const llmRes = await runIndependentLlmJudge({
      prompt: interaction.promptPreview || interaction.prompt || "",
      response: interaction.responsePreview || interaction.response || "",
      webSources: interaction.webSources || [],
    });
    if (llmRes && llmRes.dimensions) {
      for (const d of EVAL_DIMENSIONS) {
        finalDims[d] = Number(((det.dimensions[d] * 0.45) + (llmRes.dimensions[d] * 0.55)).toFixed(2));
      }
      overallScore = Number((EVAL_DIMENSIONS.reduce((s, d) => s + finalDims[d], 0) / EVAL_DIMENSIONS.length).toFixed(3));
      if (llmRes.critique) critique = llmRes.critique;
      if (llmRes.primaryFailureCategory && llmRes.primaryFailureCategory !== "none") {
        primaryCategory = llmRes.primaryFailureCategory;
      }
    }
  }

  return {
    overallScore,
    dimensions: finalDims,
    issues: det.issues,
    primaryFailureCategory: primaryCategory,
    critique,
    passed: overallScore >= 0.72,
  };
}

/**
 * Runs the curated Evaluation Dataset against a target prompt/config (for baseline vs candidate A/B testing).
 */
async function runEvaluationSuite(
  { dataset = BASELINE_EVAL_DATASET, systemPromptPrefix = "", label = "baseline", liveAi = false } = {},
  db = null
) {
  const fs = db || firestore();
  const runId = `evalrun_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
  const results = [];

  for (const item of dataset) {
    let responseText = "";
    let toolUsed = item.expectedTool || "none";

    if (liveAi) {
      const budget = await checkLearningBudget(0.01, fs);
      if (!budget.allowed) break;
      try {
        const metaOut = {};
        const sys = `${systemPromptPrefix ? systemPromptPrefix + "\n\n" : ""}You are Learning Allied AI. Follow all instructions strictly.`;
        const userMsg = item.providedContext
          ? `Context:\n${item.providedContext}\n\nRequest:\n${item.prompt}`
          : item.providedSources
          ? `Sources:\n${item.providedSources.map((s) => `[${s.tag}] ${s.title} (${s.url})`).join("\n")}\n\nRequest:\n${item.prompt}`
          : item.prompt;

        responseText = await aiComplete({
          messages: [
            { role: "system", content: sys },
            { role: "user", content: userMsg },
          ],
          temperature: 0.2,
          maxTokens: 700,
          metaOut,
          apiRoute: "ai-learning:eval-suite",
        });
        const cost = estimateCostUsd({
          model: metaOut.model || "gemini-4-hydrogen",
          usage: metaOut.usage,
          promptChars: sys.length + userMsg.length,
          completionChars: responseText.length,
        });
        await recordLearningCost({ spendUsd: cost.estimatedCostUsd, category: "benchmark", tokens: cost.totalTokens }, fs);
      } catch (err) {
        responseText = "";
      }
    } else {
      // Offline deterministic fixture mode for fast/zero-cost regression testing
      responseText = item.referenceResponse || "";
    }

    const evalRes = responseText
      ? runDeterministicEvaluation({
          prompt: item.prompt,
          response: responseText,
          webSources: item.providedSources || [],
          providedContext: item.providedContext || "",
          toolUsed,
          expectedTool: item.expectedTool,
          expectedKeywords: item.expectedKeywords,
          forbiddenPatterns: item.forbiddenPatterns,
          requiresCitations: item.requiresCitations,
          formatConstraint: item.formatConstraint,
          maxWords: item.maxWords,
        })
      : {
          overallScore: 0,
          dimensions: Object.fromEntries(EVAL_DIMENSIONS.map((d) => [d, 0])),
          issues: [{ category: "incomplete_reasoning", detail: "No response generated." }],
          passed: false,
        };

    results.push({
      itemId: item.id,
      capability: item.capability,
      overallScore: evalRes.overallScore,
      passed: evalRes.passed,
      dimensions: evalRes.dimensions,
      issues: evalRes.issues,
    });
  }

  const avgScore = results.length
    ? Number((results.reduce((s, r) => s + r.overallScore, 0) / results.length).toFixed(3))
    : 0;
  const passRate = results.length
    ? Number((results.filter((r) => r.passed).length / results.length).toFixed(3))
    : 0;

  const summary = {
    id: runId,
    label,
    mode: liveAi ? "live_ai" : "deterministic_fixture",
    totalItems: results.length,
    passedItems: results.filter((r) => r.passed).length,
    passRate,
    avgScore,
    results,
    createdAt: serverTs(),
  };

  try {
    await fs.collection("ai_eval_runs").doc(runId).set(summary);
  } catch {}

  return summary;
}

module.exports = {
  EVAL_DIMENSIONS,
  BASELINE_EVAL_DATASET,
  runDeterministicEvaluation,
  runIndependentLlmJudge,
  evaluateInteraction,
  runEvaluationSuite,
};
