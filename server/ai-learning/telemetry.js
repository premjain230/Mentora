/**
 * Learning Allied — AI Interaction Telemetry, Cost Tracking & Budget Guard
 *
 * Tracks:
 * - Eligible AI interactions across chat, research, planning, tutor, coding, library
 * - Token usage & estimated USD cost per provider/model
 * - Daily learning/evaluation/training budget enforcement
 * - Deduplication via requestId
 */

const crypto = require("crypto");
const { firestore, adminSdk } = require("../_admin");
const { scrubPiiAndSecrets, getUserPrivacySettings } = require("./privacy");

const serverTs = () => adminSdk().firestore.FieldValue.serverTimestamp();

// Estimated USD per 1M tokens (input / output)
const MODEL_PRICING_PER_1M = {
  "gemini-4-hydrogen": { input: 0.15, output: 0.60 },
  "gemini-3.8-flash": { input: 0.15, output: 0.60 },
  "gemini-2.5-flash": { input: 0.15, output: 0.60 },
  "gemini-2.0-flash": { input: 0.10, output: 0.40 },
  "llama-3.3-70b-versatile": { input: 0.59, output: 0.79 },
  "llama-3.1-8b-instant": { input: 0.05, output: 0.08 },
  "openai/gpt-oss-120b": { input: 0.50, output: 0.80 },
  "openai/gpt-oss-20b": { input: 0.15, output: 0.25 },
  "qwen/qwen3-32b": { input: 0.29, output: 0.59 },
  default: { input: 0.20, output: 0.60 },
};

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function estimateTokensFromChars(chars) {
  return Math.max(0, Math.ceil((Number(chars) || 0) / 4));
}

function estimateCostUsd({ model = "", usage = null, promptChars = 0, completionChars = 0 } = {}) {
  const cleanModel = String(model || "").trim().toLowerCase();
  const pricing = MODEL_PRICING_PER_1M[cleanModel] || MODEL_PRICING_PER_1M.default;
  const promptTokens = Number(usage?.promptTokens ?? usage?.prompt_tokens ?? estimateTokensFromChars(promptChars)) || 0;
  const completionTokens =
    Number(usage?.completionTokens ?? usage?.completion_tokens ?? estimateTokensFromChars(completionChars)) || 0;
  const totalTokens = Number(usage?.totalTokens ?? usage?.total_tokens ?? promptTokens + completionTokens) || 0;

  const usd = (promptTokens / 1_000_000) * pricing.input + (completionTokens / 1_000_000) * pricing.output;
  return {
    promptTokens,
    completionTokens,
    totalTokens,
    estimatedCostUsd: Number(usd.toFixed(6)),
  };
}

function getDailyLearningBudgetUsd() {
  const raw = Number(process.env.AI_LEARNING_DAILY_BUDGET_USD);
  return Number.isFinite(raw) && raw > 0 ? raw : 2.0;
}

async function checkLearningBudget(estimatedSpendUsd = 0.01, db = null) {
  const budgetUsd = getDailyLearningBudgetUsd();
  const day = todayKey();
  try {
    const fs = db || firestore();
    const snap = await fs.collection("ai_learning_budgets").doc(day).get();
    const spentUsd = snap.exists ? Number(snap.data()?.spentUsd || 0) : 0;
    const allowed = spentUsd + estimatedSpendUsd <= budgetUsd;
    return {
      allowed,
      day,
      spentUsd: Number(spentUsd.toFixed(6)),
      budgetUsd,
      remainingUsd: Number(Math.max(0, budgetUsd - spentUsd).toFixed(6)),
    };
  } catch {
    return { allowed: true, day, spentUsd: 0, budgetUsd, remainingUsd: budgetUsd };
  }
}

async function recordLearningCost({ spendUsd = 0, category = "evaluation", tokens = 0 }, db = null) {
  if (!spendUsd && !tokens) return;
  const day = todayKey();
  try {
    const fs = db || firestore();
    const inc = adminSdk().firestore.FieldValue.increment;
    await fs
      .collection("ai_learning_budgets")
      .doc(day)
      .set(
        {
          day,
          spentUsd: inc(Number(spendUsd) || 0),
          tokensUsed: inc(Number(tokens) || 0),
          [`categories.${category}`]: inc(Number(spendUsd) || 0),
          updatedAt: serverTs(),
        },
        { merge: true }
      );
  } catch (err) {
    console.warn("[ai-learning:telemetry] recordLearningCost failed:", err?.message || err);
  }
}

/**
 * Records an eligible AI interaction for telemetry, self-evaluation, and learning.
 * Deduplicates by requestId and respects user learningOptIn & retentionDays.
 */
async function recordAiInteraction(
  {
    requestId,
    uid,
    capability = "general_chat",
    workspace = "chat",
    intent = "question",
    provider = "gemini",
    model = "gemini-3.8-flash",
    fallbackTriggered = false,
    latencyMs = 0,
    prompt = "",
    response = "",
    usage = null,
    toolCalls = [],
    webSourcesCount = 0,
    memoriesUsedCount = 0,
    success = true,
    errorCode = null,
    configVersion = null,
  },
  db = null
) {
  if (!uid) return null;
  const fs = db || firestore();
  const privacy = await getUserPrivacySettings(uid, fs);
  if (!privacy.learningOptIn) {
    return { skipped: true, reason: "user_opted_out" };
  }

  const safeId =
    typeof requestId === "string" && /^[A-Za-z0-9_-]{6,120}$/.test(requestId)
      ? requestId
      : `int_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;

  const cost = estimateCostUsd({
    model,
    usage,
    promptChars: String(prompt || "").length,
    completionChars: String(response || "").length,
  });

  const scrubbedPrompt = scrubPiiAndSecrets(String(prompt || "")).slice(0, 1200);
  const scrubbedResponse = scrubPiiAndSecrets(String(response || "")).slice(0, 2400);
  const expiresAt = new Date(Date.now() + privacy.retentionDays * 86400_000).toISOString();

  const record = {
    id: safeId,
    uidHash: crypto.createHash("sha256").update(String(uid)).digest("hex").slice(0, 16),
    capability: String(capability).slice(0, 60),
    workspace: String(workspace).slice(0, 40),
    intent: String(intent).slice(0, 60),
    provider: String(provider || "unknown").slice(0, 32),
    model: String(model || "unknown").slice(0, 80),
    fallbackTriggered: Boolean(fallbackTriggered),
    latencyMs: Math.max(0, Math.round(Number(latencyMs) || 0)),
    promptTokens: cost.promptTokens,
    completionTokens: cost.completionTokens,
    totalTokens: cost.totalTokens,
    estimatedCostUsd: cost.estimatedCostUsd,
    toolCalls: Array.isArray(toolCalls) ? toolCalls.slice(0, 10) : [],
    webSourcesCount: Number(webSourcesCount) || 0,
    memoriesUsedCount: Number(memoriesUsedCount) || 0,
    success: Boolean(success),
    errorCode: errorCode ? String(errorCode).slice(0, 80) : null,
    configVersion: configVersion || null,
    promptPreview: scrubbedPrompt,
    responsePreview: scrubbedResponse,
    trainingConsent: Boolean(privacy.trainingConsent),
    evaluated: false,
    evalScore: null,
    evalCategory: null,
    expiresAt,
    day: todayKey(),
    createdAt: serverTs(),
  };

  try {
    // Idempotent write: create() fails if already exists, preventing duplicate processing
    const docRef = fs.collection("ai_interactions").doc(safeId);
    const existing = await docRef.get();
    if (existing.exists) {
      return { deduplicated: true, id: safeId };
    }
    await docRef.set(record);
    return { recorded: true, id: safeId, cost };
  } catch (err) {
    console.warn("[ai-learning:telemetry] recordAiInteraction failed:", err?.message || err);
    return null;
  }
}

module.exports = {
  MODEL_PRICING_PER_1M,
  estimateTokensFromChars,
  estimateCostUsd,
  getDailyLearningBudgetUsd,
  checkLearningBudget,
  recordLearningCost,
  recordAiInteraction,
};
