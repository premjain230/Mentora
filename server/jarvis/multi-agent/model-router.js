/**
 * JARVIS Multi-Agent Model Router
 *
 * Provider-independent routing layer wrapping the existing JARVIS provider
 * abstraction (Gemini primary -> Groq fallback).
 *
 * Hardening:
 *   - Upfront atomic token/cost budget reservation before parallel calls (reconciled afterwards)
 *   - Infrastructure-only circuit breaking (never trips on 400/validation/budget/cancel errors)
 *   - AbortSignal propagation for timeout & cancellation
 *   - Automatic provider fallback (Gemini -> Groq)
 *   - Token & estimated cost tracking
 */

const { DEFAULT_LIMITS } = require("./constants");
const { generateCompletion } = require("../providers");
const {
  GEMINI_FAST_MODEL,
  GEMINI_DEFAULT_MODEL,
  GROQ_FAST_MODEL,
  GROQ_DEFAULT_MODEL,
  isUsableKey,
} = require("../../_ai");

const MODEL_PRICING_PER_1M = Object.freeze({
  [GEMINI_FAST_MODEL]: { input: 0.1, output: 0.4 },
  [GEMINI_DEFAULT_MODEL]: { input: 0.5, output: 1.5 },
  [GROQ_FAST_MODEL]: { input: 0.08, output: 0.2 },
  [GROQ_DEFAULT_MODEL]: { input: 0.59, output: 0.79 },
  default: { input: 0.3, output: 0.9 },
});

function estimateCostUsd(model, promptTokens = 0, completionTokens = 0) {
  const pricing = MODEL_PRICING_PER_1M[model] || MODEL_PRICING_PER_1M.default;
  const cost = (promptTokens * pricing.input + completionTokens * pricing.output) / 1_000_000;
  return Number(cost.toFixed(6));
}

function estimateTokensFromMessages(messages = []) {
  const chars = messages.reduce((sum, m) => sum + String(m?.content || "").length, 0);
  return Math.ceil(chars / 4);
}

function isInfrastructureError(err) {
  if (!err) return false;
  if (err.code === "BUDGET_EXHAUSTED" || err.code === "TASK_CANCELLED" || err.name === "AbortError") {
    return false;
  }
  const status = Number(err.statusCode || err.status || 0);
  if (status === 400 || status === 401 || status === 403 || status === 422) {
    return false;
  }
  return true;
}

class CircuitBreaker {
  constructor(threshold = DEFAULT_LIMITS.circuitBreakerThreshold, cooldownMs = DEFAULT_LIMITS.circuitBreakerCooldownMs) {
    this.threshold = threshold;
    this.cooldownMs = cooldownMs;
    this.failures = new Map();
    this.openedAt = new Map();
  }

  isOpen(provider) {
    const openTs = this.openedAt.get(provider);
    if (!openTs) return false;
    if (Date.now() - openTs >= this.cooldownMs) {
      this.openedAt.delete(provider);
      this.failures.set(provider, 0);
      return false;
    }
    return true;
  }

  recordSuccess(provider) {
    this.failures.set(provider, 0);
    this.openedAt.delete(provider);
  }

  recordFailure(provider) {
    const count = (this.failures.get(provider) || 0) + 1;
    this.failures.set(provider, count);
    if (count >= this.threshold) {
      this.openedAt.set(provider, Date.now());
    }
  }
}

class ModelRouter {
  constructor({ completeFn = null, circuitBreaker = null } = {}) {
    this.completeFn = completeFn || generateCompletion;
    this.breaker = circuitBreaker || new CircuitBreaker();
  }

  selectModel({ tier = "balanced", contextTokens = 0, taskType = "general", provider = "gemini" } = {}) {
    const wantsStrong =
      tier === "strong" ||
      taskType === "coding" ||
      taskType === "analysis" ||
      taskType === "critic" ||
      taskType === "strategy" ||
      contextTokens > 6000;
    const wantsFast = tier === "fast" && !wantsStrong;

    if (provider === "groq") {
      return wantsFast ? GROQ_FAST_MODEL : GROQ_DEFAULT_MODEL;
    }
    return wantsStrong ? GEMINI_DEFAULT_MODEL : GEMINI_FAST_MODEL;
  }

  _reserveBudget(budget, estimatedTokens, estimatedCostUsd) {
    if (!budget) return null;
    const reservedTokens = (budget.usedTokens || 0) + (budget.reservedTokens || 0);
    const reservedCost = (budget.usedCostUsd || 0) + (budget.reservedCostUsd || 0);

    if (budget.maxTokens && reservedTokens + estimatedTokens > budget.maxTokens) {
      const err = new Error(`Token budget exhausted (${reservedTokens}/${budget.maxTokens}).`);
      err.code = "BUDGET_EXHAUSTED";
      err.statusCode = 429;
      throw err;
    }
    if (budget.maxCostUsd && reservedCost + estimatedCostUsd > budget.maxCostUsd) {
      const err = new Error(`API cost budget exhausted ($${reservedCost.toFixed(4)}/$${budget.maxCostUsd.toFixed(4)}).`);
      err.code = "BUDGET_EXHAUSTED";
      err.statusCode = 429;
      throw err;
    }
    budget.reservedTokens = (budget.reservedTokens || 0) + estimatedTokens;
    budget.reservedCostUsd = Number(((budget.reservedCostUsd || 0) + estimatedCostUsd).toFixed(6));
    return { estimatedTokens, estimatedCostUsd };
  }

  _releaseReservation(budget, reservation) {
    if (!budget || !reservation) return;
    budget.reservedTokens = Math.max(0, (budget.reservedTokens || 0) - reservation.estimatedTokens);
    budget.reservedCostUsd = Math.max(
      0,
      Number(((budget.reservedCostUsd || 0) - reservation.estimatedCostUsd).toFixed(6))
    );
  }

  async route({
    messages,
    tier = "balanced",
    taskType = "general",
    json = false,
    temperature = 0.25,
    maxTokens = 1200,
    timeoutMs = DEFAULT_LIMITS.subtaskTimeoutMs,
    budget = null,
    signal = null,
    apiRoute = "/api/jarvis/multi-agent",
    maxRetries = 1,
  }) {
    if (signal?.aborted) {
      const err = new Error("Request aborted.");
      err.code = "TASK_CANCELLED";
      throw err;
    }

    const contextTokens = estimateTokensFromMessages(messages);
    const geminiOpen = this.breaker.isOpen("gemini");
    const groqOpen = this.breaker.isOpen("groq");
    const hasGemini = isUsableKey(process.env.GEMINI_API_KEY) || Boolean(this.completeFn !== generateCompletion);
    const hasGroq = isUsableKey(process.env.GROQ_API_KEY) || Boolean(this.completeFn !== generateCompletion);

    const providerOrder = [];
    if (hasGemini && !geminiOpen) providerOrder.push("gemini");
    if (hasGroq && !groqOpen) providerOrder.push("groq");
    if (providerOrder.length === 0) providerOrder.push("gemini", "groq");

    const primaryModel = this.selectModel({ tier, contextTokens, taskType, provider: providerOrder[0] });
    const estTotalTokens = contextTokens + Math.min(maxTokens, 1200);
    const estCost = estimateCostUsd(primaryModel, contextTokens, Math.min(maxTokens, 1200));

    // Reserve synchronously BEFORE any async await so parallel agents cannot race past budget
    const reservation = this._reserveBudget(budget, estTotalTokens, estCost);

    let lastErr = null;
    try {
      for (const provider of providerOrder) {
        const selectedModel = this.selectModel({ tier, contextTokens, taskType, provider });
        const skipGemini = provider === "groq";

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          if (signal?.aborted) {
            const err = new Error("Request aborted.");
            err.code = "TASK_CANCELLED";
            throw err;
          }
          const startMs = Date.now();
          try {
            const res = await this.completeFn({
              messages,
              json,
              temperature,
              maxTokens,
              timeoutMs,
              model: selectedModel,
              skipGemini,
              signal,
              apiRoute,
            });

            const usedProvider = res.provider || provider;
            const usedModel = res.model || selectedModel;
            const promptTokens = Number(res.usage?.promptTokens || res.usage?.prompt_tokens) || contextTokens;
            const completionTokens =
              Number(res.usage?.completionTokens || res.usage?.completion_tokens) ||
              Math.ceil(String(res.content || "").length / 4);
            const totalTokens =
              Number(res.usage?.totalTokens || res.usage?.total_tokens) || promptTokens + completionTokens;
            const estimatedCostUsd = estimateCostUsd(usedModel, promptTokens, completionTokens);
            const latencyMs = Date.now() - startMs;

            this.breaker.recordSuccess(usedProvider);

            if (budget) {
              this._releaseReservation(budget, reservation);
              budget.usedTokens = (budget.usedTokens || 0) + totalTokens;
              budget.usedCostUsd = Number(((budget.usedCostUsd || 0) + estimatedCostUsd).toFixed(6));
              budget.callCount = (budget.callCount || 0) + 1;
            }

            return {
              content: res.content,
              provider: usedProvider,
              model: usedModel,
              fallbackUsed: provider !== "gemini" || Boolean(res.fallbackUsed),
              latencyMs,
              usage: { promptTokens, completionTokens, totalTokens, estimatedCostUsd },
            };
          } catch (err) {
            lastErr = err;
            if (isInfrastructureError(err)) {
              this.breaker.recordFailure(provider);
            }
            if (err?.code === "BUDGET_EXHAUSTED" || err?.code === "TASK_CANCELLED" || signal?.aborted) {
              throw err;
            }
            if (attempt < maxRetries) {
              await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
            }
          }
        }
      }
    } catch (err) {
      this._releaseReservation(budget, reservation);
      throw err;
    }

    this._releaseReservation(budget, reservation);
    const finalErr = lastErr || new Error("All configured AI providers failed.");
    finalErr.code = finalErr.code || "PROVIDER_UNAVAILABLE";
    finalErr.statusCode = finalErr.statusCode || 503;
    throw finalErr;
  }
}

module.exports = {
  ModelRouter,
  CircuitBreaker,
  estimateCostUsd,
  estimateTokensFromMessages,
  isInfrastructureError,
  MODEL_PRICING_PER_1M,
};
