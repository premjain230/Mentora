/**
 * Learning Allied — Automatic Learning Engine & Continuous Improvement Loop
 *
 * 10-Step Pipeline:
 *   1. Collect eligible interactions & user feedback
 *   2. Identify weak/incorrect vs successful responses
 *   3. Detect recurring mistakes & cluster by category
 *   4. Categorize problems & investigate root causes
 *   5. Generate bounded improvement proposals (prompt directives, retrieval weights, routing)
 *   6. Test proposals against evaluation datasets (baseline vs candidate)
 *   7. Gate approval strictly on measurable improvement (never blind self-approval)
 *   8. Deploy approved runtime config safely (never mutates source code or security rules)
 *   9. Monitor post-deployment metrics
 *  10. Support instant rollback to any previous config version
 */

const crypto = require("crypto");
const { firestore, adminSdk } = require("../_admin");
const { evaluateInteraction, runEvaluationSuite, BASELINE_EVAL_DATASET } = require("./evaluator");
const { writeAuditLog, detectPromptInjection } = require("./privacy");
const { checkLearningBudget } = require("./telemetry");

const serverTs = () => adminSdk().firestore.FieldValue.serverTimestamp();

const DEFAULT_RUNTIME_CONFIG = Object.freeze({
  version: 1,
  promptDirectives: [],
  memoryRetrieval: {
    maxTotal: 8,
    minScore: 2.2,
    maxCharBudget: 2400,
  },
  activeModelOverride: null,
  updatedAt: null,
});

let _configCache = null;
let _configCachedAt = 0;
const CONFIG_CACHE_TTL_MS = 60_000;

function newId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

/**
 * Loads the active runtime config (cached for 60s so normal chat stays fast).
 */
async function getActiveRuntimeConfig(db = null) {
  const now = Date.now();
  if (!db && _configCache && now - _configCachedAt < CONFIG_CACHE_TTL_MS) {
    return _configCache;
  }
  try {
    const fs = db || firestore();
    const snap = await fs.collection("ai_runtime_config").doc("active").get();
    if (!snap.exists) {
      return { ...DEFAULT_RUNTIME_CONFIG };
    }
    const data = snap.data() || {};
    const cfg = {
      version: Number(data.version) || 1,
      promptDirectives: Array.isArray(data.promptDirectives) ? data.promptDirectives.slice(0, 12) : [],
      memoryRetrieval: {
        maxTotal: Number(data.memoryRetrieval?.maxTotal) || 8,
        minScore: Number(data.memoryRetrieval?.minScore) || 2.2,
        maxCharBudget: Number(data.memoryRetrieval?.maxCharBudget) || 2400,
      },
      activeModelOverride: data.activeModelOverride || null,
      updatedAt: data.updatedAt || null,
    };
    if (!db) {
      _configCache = cfg;
      _configCachedAt = now;
    }
    return cfg;
  } catch {
    return { ...DEFAULT_RUNTIME_CONFIG };
  }
}

function invalidateConfigCache() {
  _configCache = null;
  _configCachedAt = 0;
}

async function recordLearningHistoryEvent({ type, summary, category = null, metadata = {} }, db = null) {
  try {
    const fs = db || firestore();
    const id = newId("lhist");
    await fs.collection("ai_learning_history").doc(id).set({
      id,
      type: String(type || "event").slice(0, 60),
      category: category ? String(category).slice(0, 60) : null,
      summary: String(summary || "").slice(0, 400),
      metadata: metadata && typeof metadata === "object" ? metadata : {},
      createdAt: serverTs(),
    });
    return id;
  } catch {
    return null;
  }
}

async function runWithRetry(fn, { maxRetries = 2, baseDelayMs = 150 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, baseDelayMs * Math.pow(2, attempt)));
      }
    }
  }
  throw lastErr;
}

/**
 * Physical retention cleanup: deletes expired interactions and user memories
 * where expiresAt < nowIso so storage does not grow unbounded.
 */
async function runRetentionCleanup({ maxDeletes = 100, userIds = [] } = {}, db = null) {
  const fs = db || firestore();
  const nowIso = new Date().toISOString();
  let deletedInteractions = 0;
  let deletedMemories = 0;

  const intSnap = await fs.collection("ai_interactions").limit(Math.min(300, maxDeletes * 2)).get().catch(() => ({ docs: [] }));
  for (const d of intSnap.docs || []) {
    if (deletedInteractions >= maxDeletes) break;
    const exp = d.data()?.expiresAt;
    if (exp && exp < nowIso) {
      await d.ref.delete().catch(() => {});
      deletedInteractions += 1;
    }
  }

  for (const uid of (userIds || []).slice(0, 50)) {
    const memSnap = await fs.collection("users").doc(uid).collection("memories").limit(100).get().catch(() => ({ docs: [] }));
    for (const d of memSnap.docs || []) {
      if (deletedMemories >= maxDeletes) break;
      const exp = d.data()?.expiresAt;
      if (exp && exp < nowIso) {
        await d.ref.delete().catch(() => {});
        deletedMemories += 1;
      }
    }
  }

  return { deletedInteractions, deletedMemories };
}

/**
 * Checks whether deployed proposals improved or regressed post-deployment interaction scores.
 */
async function trackPostDeployEffectiveness(db = null) {
  const fs = db || firestore();
  const [propsSnap, intSnap] = await Promise.all([
    fs.collection("ai_improvement_proposals").where("status", "==", "deployed").limit(20).get().catch(() => ({ docs: [] })),
    fs.collection("ai_interactions").where("evaluated", "==", true).limit(100).get().catch(() => ({ docs: [] })),
  ]);

  const interactions = (intSnap.docs || []).map((d) => d.data());
  const reports = [];
  for (const d of propsSnap.docs || []) {
    const p = d.data();
    const ver = Number(p.deployedVersion) || 0;
    if (!ver) continue;
    const pre = interactions.filter((i) => Number(i.configVersion || 1) < ver);
    const post = interactions.filter((i) => Number(i.configVersion || 1) >= ver);
    if (!post.length) continue;

    const avg = (arr) => (arr.length ? Number((arr.reduce((s, x) => s + Number(x.evalScore || 0), 0) / arr.length).toFixed(3)) : null);
    const preAvg = avg(pre);
    const postAvg = avg(post);
    const effective = preAvg === null ? postAvg >= 0.72 : postAvg >= preAvg;
    await d.ref.set({ postDeployAvgScore: postAvg, postDeploySamples: post.length, stillEffective: effective, updatedAt: serverTs() }, { merge: true }).catch(() => {});
    reports.push({ proposalId: p.id, deployedVersion: ver, preAvg, postAvg, postSamples: post.length, stillEffective: effective });
  }
  return reports;
}

/**
 * Maps a failure category + root cause to a concrete, safe improvement proposal.
 */
function synthesizeProposalFromCluster(cluster) {
  const { category, count, sampleIssues, capabilities } = cluster;
  const templates = {
    citation_mismatch: {
      title: "Strengthen strict source-pool citation grounding",
      type: "prompt_directive",
      directive:
        "CITATION GUARDRAIL: Only cite [W#] or [S#] tags that exist in the provided context pool. Never output unverified URLs or out-of-range citation numbers.",
      rootCause: "Model referenced URLs or citation indices outside the retrieved source pool.",
    },
    hallucination_or_unverified_claim: {
      title: "Enforce anti-placeholder and uncertainty disclosure",
      type: "prompt_directive",
      directive:
        "ANTI-FABRICATION GUARDRAIL: Never emit bracketed placeholders like [Insert ...] or invent unverified facts. State uncertainty explicitly when evidence is missing.",
      rootCause: "Model filled knowledge gaps with placeholders or unverified statements.",
    },
    instruction_violation: {
      title: "Enforce strict output format & constraint verification",
      type: "prompt_directive",
      directive:
        "CONSTRAINT GUARDRAIL: Strictly honor user formatting constraints (valid JSON without fences, word limits, or required sections) before finalizing output.",
      rootCause: "Model violated explicit user formatting or length constraints.",
    },
    tool_selection_error: {
      title: "Tighten web-research & workspace tool routing",
      type: "prompt_directive",
      directive:
        "TOOL ROUTING GUARDRAIL: For temporal, current-events, or verification requests, rely on live retrieved web sources rather than static assumptions.",
      rootCause: "Temporal or search-dependent queries were answered without sufficient tool grounding.",
    },
    context_ignored: {
      title: "Boost relevant memory & library context utilization",
      type: "retrieval_tuning",
      retrievalPatch: { minScore: 1.8, maxTotal: 10 },
      directive:
        "CONTEXT UTILIZATION GUARDRAIL: Explicitly incorporate relevant user project memory, preferences, and attached Library documents when provided.",
      rootCause: "Relevant retrieved memories or attached documents were under-weighted in the response.",
    },
    incomplete_reasoning: {
      title: "Require complete step-by-step verification",
      type: "prompt_directive",
      directive:
        "COMPLETENESS GUARDRAIL: Ensure all parts of multi-part questions and core concepts are addressed with clear reasoning steps.",
      rootCause: "Responses omitted required sub-questions or key reasoning steps.",
    },
    formatting_error: {
      title: "Enforce structured Markdown/LaTeX/Code formatting",
      type: "prompt_directive",
      directive:
        "FORMAT GUARDRAIL: Use properly fenced language-tagged code blocks for code, valid LaTeX ($...$/$$...$$) for math, and valid JSON when requested.",
      rootCause: "Output formatting did not match the requested medium (JSON, LaTeX, or code blocks).",
    },
    pedagogical_mismatch: {
      title: "Improve misconception diagnosis & adaptive scaffolding",
      type: "prompt_directive",
      directive:
        "PEDAGOGY GUARDRAIL: Address student misconceptions directly from first principles before presenting formulas or final answers.",
      rootCause: "Educational response did not adequately diagnose or correct the learner's misconception.",
    },
  };

  const tpl = templates[category] || templates.incomplete_reasoning;
  return {
    id: newId("prop"),
    title: tpl.title,
    type: tpl.type,
    failureCategory: category,
    occurrences: count,
    affectedCapabilities: [...capabilities],
    rootCause: tpl.rootCause,
    sampleEvidence: sampleIssues.slice(0, 3),
    proposedChange: {
      directive: tpl.directive || null,
      retrievalPatch: tpl.retrievalPatch || null,
    },
    status: "pending_test",
    baselineScore: null,
    candidateScore: null,
    deltaScore: null,
  };
}

/**
 * Tests a proposal against a baseline evaluation run.
 * Requires measurable positive delta (>= minDelta) to pass gating.
 */
async function testProposalAgainstDataset(
  proposal,
  { dataset = BASELINE_EVAL_DATASET, liveAi = false, minDelta = 0.01, baselineOverride = null, candidateOverride = null } = {},
  db = null
) {
  if (!liveAi && (!baselineOverride || !candidateOverride)) {
    return {
      ...proposal,
      passedGate: false,
      status: proposal?.status || "pending_test",
      note: "Prompt/config A/B testing requires liveAi=true (configured AI provider keys) or explicit A/B run outputs; deterministic fixture runs do not execute prompt directives.",
    };
  }
  const fs = db || firestore();
  const currentCfg = await getActiveRuntimeConfig(fs);
  const currentPrefix = (currentCfg.promptDirectives || []).join("\n");
  const candidateDirective = proposal?.proposedChange?.directive || "";
  const candidatePrefix = [currentPrefix, candidateDirective].filter(Boolean).join("\n");

  const baseline =
    baselineOverride ||
    (await runEvaluationSuite({ dataset, systemPromptPrefix: currentPrefix, label: `baseline_v${currentCfg.version}`, liveAi }, fs));

  const candidate =
    candidateOverride ||
    (await runEvaluationSuite({ dataset, systemPromptPrefix: candidatePrefix, label: `candidate_${proposal.id}`, liveAi }, fs));

  const delta = Number((candidate.avgScore - baseline.avgScore).toFixed(3));
  const passedGate = delta >= minDelta && candidate.passRate >= baseline.passRate;

  const update = {
    baselineScore: baseline.avgScore,
    candidateScore: candidate.avgScore,
    deltaScore: delta,
    baselinePassRate: baseline.passRate,
    candidatePassRate: candidate.passRate,
    status: passedGate ? "tested_passed" : "tested_failed",
    testedAt: serverTs(),
    updatedAt: serverTs(),
  };

  try {
    await fs.collection("ai_improvement_proposals").doc(proposal.id).set(update, { merge: true });
  } catch {}

  return { ...proposal, ...update, passedGate };
}

/**
 * Safely deploys an approved proposal into ai_runtime_config/active (never mutates code).
 */
async function deployProposal(proposalId, { actorUid, actorEmail, force = false } = {}, db = null) {
  const fs = db || firestore();
  const propRef = fs.collection("ai_improvement_proposals").doc(proposalId);
  const propSnap = await propRef.get();
  if (!propSnap.exists) throw Object.assign(new Error("Proposal not found."), { statusCode: 404 });

  const proposal = propSnap.data();
  if (!force && proposal.status !== "tested_passed" && proposal.status !== "approved") {
    throw Object.assign(
      new Error("Proposal must pass evaluation dataset testing before deployment."),
      { statusCode: 400 }
    );
  }

  const directive = proposal.proposedChange?.directive;
  if (directive && detectPromptInjection(directive).suspicious) {
    throw Object.assign(new Error("Proposal directive failed safety check."), { statusCode: 400 });
  }

  const current = await getActiveRuntimeConfig(fs);
  const nextVersion = (current.version || 1) + 1;
  const nextDirectives = directive
    ? [...new Set([...(current.promptDirectives || []), directive])].slice(-12)
    : current.promptDirectives || [];

  const nextRetrieval = proposal.proposedChange?.retrievalPatch
    ? { ...current.memoryRetrieval, ...proposal.proposedChange.retrievalPatch }
    : current.memoryRetrieval;

  const nextConfig = {
    version: nextVersion,
    promptDirectives: nextDirectives,
    memoryRetrieval: nextRetrieval,
    activeModelOverride: current.activeModelOverride || null,
    deployedProposalId: proposalId,
    updatedBy: actorUid || "system",
    updatedAt: serverTs(),
  };

  // Save snapshot to history for rollback
  await fs
    .collection("ai_runtime_config_history")
    .doc(`v${current.version || 1}`)
    .set({
      ...current,
      archivedAt: serverTs(),
    });

  await fs.collection("ai_runtime_config").doc("active").set(nextConfig, { merge: true });
  await propRef.set(
    {
      status: "deployed",
      deployedVersion: nextVersion,
      deployedBy: actorUid || "system",
      deployedAt: serverTs(),
      updatedAt: serverTs(),
    },
    { merge: true }
  );

  invalidateConfigCache();

  await writeAuditLog(
    {
      actorUid,
      actorEmail,
      action: "deploy_improvement_proposal",
      targetType: "ai_runtime_config",
      targetId: `v${nextVersion}`,
      summary: `Deployed proposal "${proposal.title}" (${proposalId}) to runtime config v${nextVersion}`,
      metadata: { proposalId, deltaScore: proposal.deltaScore },
    },
    fs
  );

  return { version: nextVersion, config: nextConfig };
}

async function rejectProposal(proposalId, { actorUid, actorEmail, reason = "" } = {}, db = null) {
  const fs = db || firestore();
  const ref = fs.collection("ai_improvement_proposals").doc(proposalId);
  const snap = await ref.get();
  if (!snap.exists) throw Object.assign(new Error("Proposal not found."), { statusCode: 404 });

  await ref.set(
    {
      status: "rejected",
      rejectionReason: String(reason || "Rejected by administrator").slice(0, 300),
      reviewedBy: actorUid || "admin",
      updatedAt: serverTs(),
    },
    { merge: true }
  );

  await writeAuditLog(
    {
      actorUid,
      actorEmail,
      action: "reject_improvement_proposal",
      targetType: "ai_improvement_proposal",
      targetId: proposalId,
      summary: `Rejected proposal ${proposalId}: ${reason || "no reason provided"}`,
    },
    fs
  );

  return { id: proposalId, status: "rejected" };
}

async function rollbackRuntimeConfig(targetVersion, { actorUid, actorEmail } = {}, db = null) {
  const fs = db || firestore();
  const histSnap = await fs.collection("ai_runtime_config_history").doc(`v${targetVersion}`).get();
  if (!histSnap.exists) {
    throw Object.assign(new Error(`Config version v${targetVersion} not found in history.`), { statusCode: 404 });
  }
  const prev = histSnap.data();
  const current = await getActiveRuntimeConfig(fs);
  const nextVersion = (current.version || 1) + 1;

  const restored = {
    version: nextVersion,
    promptDirectives: Array.isArray(prev.promptDirectives) ? prev.promptDirectives : [],
    memoryRetrieval: prev.memoryRetrieval || DEFAULT_RUNTIME_CONFIG.memoryRetrieval,
    activeModelOverride: prev.activeModelOverride || null,
    rolledBackFromVersion: current.version,
    restoredFromVersion: Number(targetVersion),
    updatedBy: actorUid || "admin",
    updatedAt: serverTs(),
  };

  await fs.collection("ai_runtime_config").doc("active").set(restored);
  invalidateConfigCache();

  await writeAuditLog(
    {
      actorUid,
      actorEmail,
      action: "rollback_runtime_config",
      targetType: "ai_runtime_config",
      targetId: `v${nextVersion}`,
      summary: `Rolled back runtime config from v${current.version} to v${targetVersion} (saved as v${nextVersion})`,
    },
    fs
  );

  return restored;
}

/**
 * Executes one bounded autonomous learning cycle:
 *   - Evaluates up to `maxBatch` unevaluated interactions
 *   - Incorporates negative AI feedback
 *   - Clusters recurring failures & generates proposals
 *   - Persists pipeline run status
 */
async function runLearningCycle({ maxBatch = 25, useLlmJudge = false, actorUid = "cron", force = false } = {}, db = null) {
  const fs = db || firestore();
  if (!force) {
    const latestSnap = await fs.collection("ai_learning_runs").doc("latest").get().catch(() => null);
    const latest = latestSnap?.exists ? latestSnap.data() : null;
    if (latest?.status === "running" && latest?.startedAt) {
      const ageMs = Date.now() - new Date(latest.startedAt).getTime();
      if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < 5 * 60_000) {
        return { skipped: true, reason: "cycle_already_running", activeRunId: latest.runId };
      }
    }
  }
  const budget = await checkLearningBudget(0.02, fs);
  const runId = newId("lrun");
  const startedAt = new Date().toISOString();

  await fs.collection("ai_learning_runs").doc("latest").set(
    {
      runId,
      status: "running",
      startedAt,
      actorUid,
    },
    { merge: true }
  );

  try {
    // 1. Fetch unevaluated interactions
    const intSnap = await fs
      .collection("ai_interactions")
      .where("evaluated", "==", false)
      .limit(Math.min(50, maxBatch))
      .get()
      .catch(() => ({ docs: [] }));

    // 2. Fetch recent negative AI feedback
    const fbSnap = await fs
      .collection("feedback")
      .where("category", "==", "ai_response")
      .limit(30)
      .get()
      .catch(() => ({ docs: [] }));

    let evaluatedCount = 0;
    let weakCount = 0;
    let strongCount = 0;
    const clusters = new Map();

    const addIssueToCluster = (category, detail, capability) => {
      const cat = category && category !== "none" ? category : "incomplete_reasoning";
      if (!clusters.has(cat)) {
        clusters.set(cat, {
          category: cat,
          count: 0,
          sampleIssues: [],
          capabilities: new Set(),
        });
      }
      const c = clusters.get(cat);
      c.count += 1;
      if (detail && c.sampleIssues.length < 5) c.sampleIssues.push(detail);
      if (capability) c.capabilities.add(capability);
    };

    for (const docSnap of intSnap.docs || []) {
      const interaction = docSnap.data();
      const evalRes = await evaluateInteraction(interaction, {
        useLlmJudge: Boolean(useLlmJudge && budget.allowed),
      });
      evaluatedCount += 1;

      if (evalRes.passed) strongCount += 1;
      else weakCount += 1;

      await docSnap.ref.set(
        {
          evaluated: true,
          evalScore: evalRes.overallScore,
          evalDimensions: evalRes.dimensions,
          evalCategory: evalRes.primaryFailureCategory,
          evalCritique: evalRes.critique,
          evaluatedAt: serverTs(),
        },
        { merge: true }
      );

      if (!evalRes.passed) {
        for (const issue of evalRes.issues || []) {
          addIssueToCluster(issue.category, issue.detail, interaction.capability);
        }
        if ((!evalRes.issues || !evalRes.issues.length) && evalRes.primaryFailureCategory !== "none") {
          addIssueToCluster(evalRes.primaryFailureCategory, evalRes.critique, interaction.capability);
        }
      }
    }

    // Incorporate explicit negative user feedback (rating <= 2), skipping already processed items
    for (const docSnap of fbSnap.docs || []) {
      const fb = docSnap.data();
      if (fb.learningProcessed) continue;
      if (Number(fb.rating) > 0 && Number(fb.rating) <= 2) {
        addIssueToCluster(
          fb.subratingCategory || "incomplete_reasoning",
          String(fb.message || "Low user rating on AI response").slice(0, 180),
          fb.metadata?.workspace || "chat"
        );
        await docSnap.ref.set({ learningProcessed: true }, { merge: true }).catch(() => {});
      }
    }

    // Load existing active proposals to avoid spamming duplicate proposals for the same failure category
    const existingPropsSnap = await fs
      .collection("ai_improvement_proposals")
      .limit(50)
      .get()
      .catch(() => ({ docs: [] }));
    const activeByCategory = new Map();
    for (const d of existingPropsSnap.docs || []) {
      const p = d.data();
      if (p.failureCategory && ["pending_test", "tested_passed", "approved"].includes(p.status)) {
        activeByCategory.set(p.failureCategory, { ref: d.ref, data: p });
      }
    }

    // Generate proposals for recurring failure clusters (count >= 2)
    const createdProposals = [];
    for (const cluster of clusters.values()) {
      if (cluster.count < 2) continue;
      const existingActive = activeByCategory.get(cluster.category);
      if (existingActive) {
        await existingActive.ref.set(
          {
            occurrences: (Number(existingActive.data.occurrences) || 0) + cluster.count,
            updatedAt: serverTs(),
          },
          { merge: true }
        );
        continue;
      }
      const proposal = synthesizeProposalFromCluster(cluster);
      await fs
        .collection("ai_improvement_proposals")
        .doc(proposal.id)
        .set({
          ...proposal,
          createdAt: serverTs(),
          updatedAt: serverTs(),
        });
      createdProposals.push(proposal);
      await recordLearningHistoryEvent(
        {
          type: "proposal_created",
          category: cluster.category,
          summary: `Detected ${cluster.count}x ${cluster.category}; proposed "${proposal.title}"`,
          metadata: { proposalId: proposal.id, occurrences: cluster.count },
        },
        fs
      );
    }

    // Track post-deployment effectiveness of previously deployed improvements
    const effectivenessReports = await trackPostDeployEffectiveness(fs).catch(() => []);

    const summary = {
      runId,
      status: "completed",
      startedAt,
      completedAt: new Date().toISOString(),
      evaluatedCount,
      weakCount,
      strongCount,
      clustersDetected: clusters.size,
      proposalsCreated: createdProposals.length,
      effectivenessChecked: effectivenessReports.length,
      budgetRemainingUsd: budget.remainingUsd,
    };

    await recordLearningHistoryEvent(
      {
        type: "learning_cycle_completed",
        summary: `Evaluated ${evaluatedCount} interactions (${weakCount} weak, ${strongCount} strong); ${createdProposals.length} proposals created`,
        metadata: { runId, evaluatedCount, weakCount, strongCount },
      },
      fs
    );

    await fs.collection("ai_learning_runs").doc("latest").set(summary);
    await fs.collection("ai_learning_runs").doc(runId).set({ ...summary, createdAt: serverTs() });

    return summary;
  } catch (err) {
    await fs
      .collection("ai_learning_runs")
      .doc("latest")
      .set({
        runId,
        status: "failed",
        startedAt,
        completedAt: new Date().toISOString(),
        error: String(err?.message || err).slice(0, 240),
      });
    throw err;
  }
}

module.exports = {
  DEFAULT_RUNTIME_CONFIG,
  getActiveRuntimeConfig,
  invalidateConfigCache,
  recordLearningHistoryEvent,
  runWithRetry,
  runRetentionCleanup,
  trackPostDeployEffectiveness,
  synthesizeProposalFromCluster,
  testProposalAgainstDataset,
  deployProposal,
  rejectProposal,
  rollbackRuntimeConfig,
  runLearningCycle,
};
