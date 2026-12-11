/**
 * Learning Allied — Admin AI Intelligence, Learning, Evaluation & Training API
 * Mounted at /api/admin/ai-intelligence
 *
 * Strictly admin-gated via requireAdmin (ID token + ADMIN_EMAILS allowlist),
 * with cron-secret support for scheduled autonomous learning cycles.
 */

const { applyCors, rateLimit, readJsonBody, sendError } = require("./_shared");
const { requireAdmin, requireCron, firestore } = require("./_admin");
const { checkLearningBudget } = require("./ai-learning/telemetry");
const { BASELINE_EVAL_DATASET, runEvaluationSuite } = require("./ai-learning/evaluator");
const { BENCHMARK_300_DATASET } = require("./ai-learning/benchmark-300");
const {
  getActiveRuntimeConfig,
  testProposalAgainstDataset,
  deployProposal,
  rejectProposal,
  rollbackRuntimeConfig,
  runLearningCycle,
  runRetentionCleanup,
} = require("./ai-learning/learning-engine");
const { approveGlobalKnowledge } = require("./ai-learning/memory-engine");
const {
  getProviderComparisonMatrix,
  getProviderTrainingCapabilities,
  curateTrainingExamples,
  addManualTrainingExample,
  reviewTrainingExample,
  buildDatasetSplit,
  startTrainingJob,
  syncTrainingJobStatus,
  registerModelVersion,
  promoteOrRollbackModelVersion,
} = require("./ai-learning/training-pipeline");

function toIso(val) {
  if (!val) return null;
  if (typeof val.toDate === "function") return val.toDate().toISOString();
  if (typeof val.seconds === "number") return new Date(val.seconds * 1000).toISOString();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

async function buildIntelligenceDashboardPayload(db = null) {
  const fs = db || firestore();

  const [
    interactionsSnap,
    memStatsSnap,
    feedbackSnap,
    evalRunsSnap,
    proposalsSnap,
    runtimeConfig,
    configHistSnap,
    latestRunSnap,
    trainingExSnap,
    trainingJobsSnap,
    modelVersSnap,
    knowledgeSnap,
    auditSnap,
    historySnap,
    budget,
  ] = await Promise.all([
    fs.collection("ai_interactions").orderBy("createdAt", "desc").limit(200).get().catch(() => ({ docs: [] })),
    fs.collection("ai_memory_stats").doc("global").get().catch(() => null),
    fs.collection("feedback").where("category", "==", "ai_response").limit(100).get().catch(() => ({ docs: [] })),
    fs.collection("ai_eval_runs").orderBy("createdAt", "desc").limit(12).get().catch(() => ({ docs: [] })),
    fs.collection("ai_improvement_proposals").orderBy("createdAt", "desc").limit(25).get().catch(() => ({ docs: [] })),
    getActiveRuntimeConfig(fs),
    fs.collection("ai_runtime_config_history").limit(15).get().catch(() => ({ docs: [] })),
    fs.collection("ai_learning_runs").doc("latest").get().catch(() => null),
    fs.collection("ai_training_examples").orderBy("createdAt", "desc").limit(60).get().catch(() => ({ docs: [] })),
    fs.collection("ai_training_jobs").orderBy("createdAt", "desc").limit(15).get().catch(() => ({ docs: [] })),
    fs.collection("ai_model_versions").orderBy("createdAt", "desc").limit(15).get().catch(() => ({ docs: [] })),
    fs.collection("ai_knowledge_memory").orderBy("createdAt", "desc").limit(30).get().catch(() => ({ docs: [] })),
    fs.collection("ai_audit_logs").orderBy("createdAt", "desc").limit(20).get().catch(() => ({ docs: [] })),
    fs.collection("ai_learning_history").orderBy("createdAt", "desc").limit(40).get().catch(() => ({ docs: [] })),
    checkLearningBudget(0, fs),
  ]);

  const interactions = (interactionsSnap.docs || []).map((d) => d.data());
  const evaluated = interactions.filter((i) => i.evaluated);
  const avgEvalScore = evaluated.length
    ? Number((evaluated.reduce((s, i) => s + (Number(i.evalScore) || 0), 0) / evaluated.length).toFixed(3))
    : null;
  const totalCostUsd = Number(
    interactions.reduce((s, i) => s + (Number(i.estimatedCostUsd) || 0), 0).toFixed(5)
  );
  const totalTokens = interactions.reduce((s, i) => s + (Number(i.totalTokens) || 0), 0);
  const fallbackCount = interactions.filter((i) => i.fallbackTriggered).length;

  const failureCounts = {};
  for (const i of evaluated) {
    const cat = i.evalCategory;
    if (cat && cat !== "none") {
      failureCounts[cat] = (failureCounts[cat] || 0) + 1;
    }
  }
  const failureCategories = Object.entries(failureCounts)
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const feedbacks = (feedbackSnap.docs || []).map((d) => d.data());
  const rated = feedbacks.filter((f) => Number(f.rating) > 0);
  const avgFeedbackRating = rated.length
    ? Number((rated.reduce((s, f) => s + Number(f.rating), 0) / rated.length).toFixed(2))
    : null;
  const negativeFeedbackCount = rated.filter((f) => Number(f.rating) <= 2).length;

  const memStats = memStatsSnap?.exists ? memStatsSnap.data() : {};
  const examples = (trainingExSnap.docs || []).map((d) => ({ ...d.data(), createdAt: toIso(d.data().createdAt) }));
  const approvedExamples = examples.filter((e) => e.reviewStatus === "approved").length;
  const pendingExamples = examples.filter((e) => e.reviewStatus === "pending_review").length;

  const proposals = (proposalsSnap.docs || []).map((d) => ({
    ...d.data(),
    createdAt: toIso(d.data().createdAt),
    testedAt: toIso(d.data().testedAt),
    deployedAt: toIso(d.data().deployedAt),
  }));

  return {
    overview: {
      totalInteractions: interactions.length,
      evaluatedInteractions: evaluated.length,
      avgEvalScore,
      fallbackCount,
      totalTokens,
      estimatedAiCostUsd: totalCostUsd,
      learningBudget: budget,
    },
    memoryStats: {
      totalCreated: Number(memStats.totalCreated) || 0,
      totalRetrievals: Number(memStats.totalRetrievals) || 0,
      totalItemsRetrieved: Number(memStats.totalItemsRetrieved) || 0,
      byLayer: memStats.byLayer || { long_term: 0, knowledge: 0, procedural: 0 },
      globalKnowledgeItems: (knowledgeSnap.docs || []).map((d) => ({
        ...d.data(),
        createdAt: toIso(d.data().createdAt),
      })),
    },
    feedbackStats: {
      totalAiFeedback: feedbacks.length,
      avgRating: avgFeedbackRating,
      negativeCount: negativeFeedbackCount,
    },
    failureCategories,
    evalTrends: (evalRunsSnap.docs || []).map((d) => ({
      id: d.id,
      label: d.data().label,
      mode: d.data().mode || "deterministic_fixture",
      avgScore: d.data().avgScore,
      passRate: d.data().passRate,
      totalItems: d.data().totalItems,
      passedItems: d.data().passedItems,
      createdAt: toIso(d.data().createdAt),
    })),
    evalDatasetSize: BASELINE_EVAL_DATASET.length,
    benchmark300Size: BENCHMARK_300_DATASET.length,
    learningHistory: (historySnap.docs || []).map((d) => ({ ...d.data(), createdAt: toIso(d.data().createdAt) })),
    training: {
      capabilities: getProviderTrainingCapabilities(),
      providerComparison: getProviderComparisonMatrix(),
      datasetStats: {
        total: examples.length,
        approved: approvedExamples,
        pendingReview: pendingExamples,
        rejected: examples.filter((e) => e.reviewStatus === "rejected").length,
      },
      examples: examples.slice(0, 25),
      jobs: (trainingJobsSnap.docs || []).map((d) => ({ ...d.data(), createdAt: toIso(d.data().createdAt) })),
      modelVersions: (modelVersSnap.docs || []).map((d) => ({ ...d.data(), createdAt: toIso(d.data().createdAt) })),
    },
    proposals,
    runtimeConfig: {
      ...runtimeConfig,
      historyVersions: (configHistSnap.docs || [])
        .map((d) => ({ id: d.id, version: d.data().version, archivedAt: toIso(d.data().archivedAt) }))
        .sort((a, b) => (b.version || 0) - (a.version || 0)),
    },
    pipelineStatus: latestRunSnap?.exists ? latestRunSnap.data() : { status: "idle" },
    auditLogs: (auditSnap.docs || []).map((d) => ({ ...d.data(), createdAt: toIso(d.data().createdAt) })),
  };
}

module.exports = async function aiIntelligenceHandler(req, res) {
  if (!applyCors(req, res, ["GET", "POST", "OPTIONS"])) return;
  if (!rateLimit(req, res, { name: "admin-ai-intelligence", limit: 60 })) return;

  // Cron trigger path for autonomous periodic learning cycle
  if (req.method === "POST" && req.query?.cron === "true") {
    const cronOk = await requireCron(req, res);
    if (!cronOk) return;
    try {
      const summary = await runLearningCycle({ maxBatch: 25, useLlmJudge: false, actorUid: "cron" });
      return res.status(200).json({ ok: true, summary });
    } catch (err) {
      return sendError(req, res, err, "Autonomous learning cycle failed.");
    }
  }

  const adminUser = await requireAdmin(req, res);
  if (!adminUser) return;

  try {
    if (req.method === "GET") {
      const data = await buildIntelligenceDashboardPayload();
      return res.status(200).json({ ok: true, data });
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const action = String(body.action || "").trim();

      if (action === "run_learning_cycle") {
        const summary = await runLearningCycle({
          maxBatch: Math.min(50, Number(body.maxBatch) || 25),
          useLlmJudge: body.useLlmJudge === true,
          actorUid: adminUser.uid,
        });
        return res.status(200).json({ ok: true, summary });
      }

      if (action === "run_eval_benchmark") {
        const cfg = await getActiveRuntimeConfig();
        const summary = await runEvaluationSuite({
          systemPromptPrefix: (cfg.promptDirectives || []).join("\n"),
          label: body.label || `benchmark_v${cfg.version}`,
          liveAi: body.liveAi === true,
        });
        return res.status(200).json({ ok: true, summary });
      }

      if (action === "run_benchmark_300") {
        const cfg = await getActiveRuntimeConfig();
        const summary = await runEvaluationSuite({
          dataset: BENCHMARK_300_DATASET,
          systemPromptPrefix: (cfg.promptDirectives || []).join("\n"),
          label: body.label || `benchmark_312_v${cfg.version}`,
          liveAi: body.liveAi === true,
        });
        return res.status(200).json({ ok: true, summary });
      }

      if (action === "run_retention_cleanup") {
        const out = await runRetentionCleanup({ maxDeletes: Math.min(300, Number(body.maxDeletes) || 100) });
        return res.status(200).json({ ok: true, ...out });
      }

      if (action === "sync_training_job") {
        const job = await syncTrainingJobStatus(String(body.jobId || ""), {
          actorUid: adminUser.uid,
          actorEmail: adminUser.email,
        });
        return res.status(200).json({ ok: true, job });
      }

      if (action === "test_proposal") {
        const snap = await firestore().collection("ai_improvement_proposals").doc(String(body.proposalId || "")).get();
        if (!snap.exists) return res.status(404).json({ error: "Proposal not found." });
        const tested = await testProposalAgainstDataset(snap.data(), { liveAi: body.liveAi === true });
        return res.status(200).json({ ok: true, proposal: tested });
      }

      if (action === "deploy_proposal") {
        const result = await deployProposal(String(body.proposalId || ""), {
          actorUid: adminUser.uid,
          actorEmail: adminUser.email,
          force: body.force === true,
        });
        return res.status(200).json({ ok: true, ...result });
      }

      if (action === "reject_proposal") {
        const result = await rejectProposal(String(body.proposalId || ""), {
          actorUid: adminUser.uid,
          actorEmail: adminUser.email,
          reason: body.reason || "",
        });
        return res.status(200).json({ ok: true, ...result });
      }

      if (action === "rollback_config") {
        const result = await rollbackRuntimeConfig(Number(body.version), {
          actorUid: adminUser.uid,
          actorEmail: adminUser.email,
        });
        return res.status(200).json({ ok: true, config: result });
      }

      if (action === "curate_training") {
        const result = await curateTrainingExamples({
          minEvalScore: Number(body.minEvalScore) || 0.85,
          maxItems: Math.min(50, Number(body.maxItems) || 30),
        });
        return res.status(200).json({ ok: true, ...result });
      }

      if (action === "add_training_example") {
        const result = await addManualTrainingExample({
          prompt: body.prompt,
          response: body.response,
          capability: body.capability || "general_chat",
          actorUid: adminUser.uid,
        });
        return res.status(201).json({ ok: true, example: result });
      }

      if (action === "review_training_example") {
        const result = await reviewTrainingExample(String(body.exampleId || ""), {
          approve: body.approve !== false,
          actorUid: adminUser.uid,
          actorEmail: adminUser.email,
        });
        return res.status(200).json({ ok: true, ...result });
      }

      if (action === "export_dataset") {
        const split = await buildDatasetSplit({});
        return res.status(200).json({
          ok: true,
          totalApproved: split.totalApproved,
          trainCount: split.trainCount,
          valCount: split.valCount,
          trainJsonl: split.trainJsonl,
          valJsonl: split.valJsonl,
        });
      }

      if (action === "start_training_job") {
        const job = await startTrainingJob({
          provider: body.provider || "export_jsonl_peft",
          baseModel: body.baseModel || "llama-3.3-70b-versatile",
          method: body.method || "lora_peft",
          minExamples: Math.max(1, Number(body.minExamples) || 10),
          actorUid: adminUser.uid,
          actorEmail: adminUser.email,
        });
        return res.status(201).json({ ok: true, job });
      }

      if (action === "register_model_version") {
        const version = await registerModelVersion({
          modelId: body.modelId,
          baseModel: body.baseModel,
          provider: body.provider,
          trainingJobId: body.trainingJobId || null,
          evalScore: body.evalScore ?? null,
          notes: body.notes || "",
          actorUid: adminUser.uid,
          actorEmail: adminUser.email,
        });
        return res.status(201).json({ ok: true, version });
      }

      if (action === "promote_model_version" || action === "rollback_model_version") {
        const out = await promoteOrRollbackModelVersion(String(body.versionId || ""), {
          action: action === "promote_model_version" ? "promote" : "rollback",
          actorUid: adminUser.uid,
          actorEmail: adminUser.email,
        });
        return res.status(200).json({ ok: true, ...out });
      }

      if (action === "approve_knowledge") {
        const out = await approveGlobalKnowledge(String(body.id || ""), {
          approvedBy: adminUser.uid,
          approve: body.approve !== false,
        });
        return res.status(200).json({ ok: true, ...out });
      }

      return res.status(400).json({ error: "Unknown AI intelligence action." });
    }

    res.setHeader("Allow", "GET, POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  } catch (err) {
    return sendError(req, res, err, err.message || "AI intelligence request failed.");
  }
};
