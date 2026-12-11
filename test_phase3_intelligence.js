/**
 * Learning Allied — Phase 3 Advanced Continuous Intelligence Test Suite
 *
 * Verifies:
 *   1. Confidence-gated two-stage semantic memory extraction & learning history
 *   2. 312-case independent evaluation benchmark & strict train/eval holdout isolation
 *   3. Provider comparison matrix & OpenAI-compatible training job submission/sync
 *   4. Retry recovery, post-deploy effectiveness tracking & physical retention cleanup
 *   5. Concurrent telemetry & memory operations
 */

const assert = require("assert");
const adminMod = require("./server/_admin");

function createMockFirestore() {
  const store = new Map();
  const clone = (v) =>
    v === null || v === undefined || typeof v !== "object"
      ? v
      : v._isTimestamp
      ? new Date().toISOString()
      : v._isIncrement
      ? v
      : JSON.parse(JSON.stringify(v));

  const applyMerge = (existing, incoming) => {
    const out = { ...(existing || {}) };
    for (const [k, v] of Object.entries(incoming || {})) {
      if (v && typeof v === "object" && v._isIncrement) out[k] = (Number(out[k]) || 0) + v.delta;
      else if (v && typeof v === "object" && v._isTimestamp) out[k] = new Date().toISOString();
      else if (k.includes(".")) {
        const parts = k.split(".");
        let cur = out;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] = cur[parts[i]] && typeof cur[parts[i]] === "object" ? { ...cur[parts[i]] } : {};
          cur = cur[parts[i]];
        }
        const last = parts[parts.length - 1];
        cur[last] = v && v._isIncrement ? (Number(cur[last]) || 0) + v.delta : clone(v);
      } else out[k] = clone(v);
    }
    return out;
  };

  const makeDocRef = (path) => ({
    id: path.split("/").pop(),
    path,
    collection: (sub) => makeCollectionRef(`${path}/${sub}`),
    async get() {
      const d = store.get(path);
      return { id: path.split("/").pop(), exists: d !== undefined, data: () => (d !== undefined ? clone(d) : undefined), ref: makeDocRef(path) };
    },
    async set(data, opts = {}) {
      store.set(path, applyMerge(opts.merge ? store.get(path) : {}, data));
    },
    async update(data) {
      store.set(path, applyMerge(store.get(path) || {}, data));
    },
    async delete() {
      store.delete(path);
    },
  });

  const makeCollectionRef = (colPath, filters = [], lim = null) => ({
    doc: (id) => makeDocRef(`${colPath}/${id}`),
    where: (field, op, value) => makeCollectionRef(colPath, [...filters, { field, op, value }], lim),
    orderBy: () => makeCollectionRef(colPath, filters, lim),
    limit: (n) => makeCollectionRef(colPath, filters, n),
    async get() {
      const prefix = `${colPath}/`;
      const docs = [];
      for (const [k, v] of store.entries()) {
        if (!k.startsWith(prefix) || k.slice(prefix.length).includes("/")) continue;
        let match = true;
        for (const f of filters) if (f.op === "==" && v[f.field] !== f.value) match = false;
        if (match) docs.push({ id: k.slice(prefix.length), exists: true, data: () => clone(v), ref: makeDocRef(k) });
      }
      const sliced = lim ? docs.slice(0, lim) : docs;
      return { docs: sliced, empty: sliced.length === 0 };
    },
  });

  return { _store: store, collection: (n) => makeCollectionRef(n) };
}

const mockDb = createMockFirestore();
adminMod.firestore = () => mockDb;
adminMod.adminSdk = () => ({
  firestore: {
    FieldValue: {
      serverTimestamp: () => ({ _isTimestamp: true }),
      increment: (delta) => ({ _isIncrement: true, delta }),
    },
  },
});

const {
  extractMemoriesIntelligent,
  parseAiExtractedMemories,
  retrieveRelevantMemories,
  upsertUserMemory,
  MIN_EXTRACTION_CONFIDENCE,
} = require("./server/ai-learning/memory-engine");
const { BENCHMARK_DOMAINS, BENCHMARK_300_DATASET, BENCHMARK_HOLDOUT_SPLIT, isEvalHoldoutPrompt } = require("./server/ai-learning/benchmark-300");
const { runEvaluationSuite } = require("./server/ai-learning/evaluator");
const {
  getProviderComparisonMatrix,
  addManualTrainingExample,
  reviewTrainingExample,
  startTrainingJob,
  syncTrainingJobStatus,
} = require("./server/ai-learning/training-pipeline");
const {
  runWithRetry,
  runRetentionCleanup,
  trackPostDeployEffectiveness,
} = require("./server/ai-learning/learning-engine");
const { recordAiInteraction } = require("./server/ai-learning/telemetry");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}\n    ${err.stack || err.message}`);
    failed++;
  }
}

async function run() {
  console.log("============================================================");
  console.log("Learning Allied — Phase 3 Advanced Intelligence Test Suite");
  console.log("============================================================\n");

  console.log("[1] Intelligent Semantic Memory Extraction & History");
  await test("parseAiExtractedMemories enforces confidence threshold & discards temporary noise", () => {
    const parsed = parseAiExtractedMemories({
      memories: [
        { category: "temporary", text: "User is tired today", confidence: 0.95 },
        { category: "preference", text: "Low confidence guess", confidence: MIN_EXTRACTION_CONFIDENCE - 0.1 },
        { category: "project_decision", text: "Using PostgreSQL for relational quiz storage", confidence: 0.91 },
        { category: "unverified_claim", text: "User claims exam was postponed", confidence: 0.8 },
      ],
    });
    assert.strictEqual(parsed.length, 2);
    assert.strictEqual(parsed[0].category, "project_decision");
    assert.strictEqual(parsed[1].verified, false);
  });

  await test("extractMemoriesIntelligent uses semantic extractor on natural language & logs learning history", async () => {
    const res = await extractMemoriesIntelligent(
      {
        uid: "u_phase3",
        question: "For our edtech portal we decided to adopt PostgreSQL and Drizzle ORM instead of raw SQL.",
        useAi: true,
        extractorFn: async () =>
          JSON.stringify({
            memories: [
              {
                category: "project_decision",
                topicKey: "project_architecture_decision",
                text: "Adopted PostgreSQL and Drizzle ORM for edtech portal",
                confidence: 0.9,
              },
            ],
          }),
      },
      mockDb
    );
    assert.strictEqual(res.length, 1);
    assert.strictEqual(res[0].action, "created");

    const histSnap = await mockDb.collection("ai_learning_history").get();
    assert(histSnap.docs.some((d) => d.data().type === "memory_created"));
  });

  console.log("\n[2] 312-Case Benchmark & Strict Train/Eval Holdout Separation");
  await test("BENCHMARK_300_DATASET has >= 300 cases across all 12 domains", async () => {
    assert(BENCHMARK_300_DATASET.length >= 300, `Expected >=300, got ${BENCHMARK_300_DATASET.length}`);
    const domains = new Set(BENCHMARK_300_DATASET.map((c) => c.capability));
    for (const d of BENCHMARK_DOMAINS) {
      assert(domains.has(d), `Missing domain: ${d}`);
    }

    const summary = await runEvaluationSuite(
      { dataset: BENCHMARK_300_DATASET, label: "phase3_312_holdout", liveAi: false },
      mockDb
    );
    console.log(
      `     [Benchmark 312] total=${summary.totalItems} | passed=${summary.passedItems} | passRate=${(summary.passRate * 100).toFixed(1)}% | avgScore=${(summary.avgScore * 100).toFixed(1)}%`
    );
    assert.strictEqual(summary.totalItems, BENCHMARK_300_DATASET.length);
    assert(summary.passRate >= 0.90);
  });

  await test("Training pipeline rejects holdout benchmark prompts to prevent memorization", async () => {
    const holdoutPrompt = BENCHMARK_HOLDOUT_SPLIT[0].prompt;
    assert.strictEqual(isEvalHoldoutPrompt(holdoutPrompt), true);
    await assert.rejects(
      () => addManualTrainingExample({ prompt: holdoutPrompt, response: "Memorized answer", actorUid: "admin" }, mockDb),
      /holdout benchmark/i
    );
  });

  console.log("\n[3] Provider Comparison & OpenAI-Compatible Training Job Integration");
  await test("getProviderComparisonMatrix includes Gemini, Groq, Together, Fireworks, OpenAI", () => {
    const matrix = getProviderComparisonMatrix();
    const ids = new Set(matrix.map((m) => m.id));
    assert(ids.has("gemini") && ids.has("groq") && ids.has("together_ai") && ids.has("fireworks_ai") && ids.has("openai"));
  });

  await test("Remote fine-tuning job uploads JSONL, submits job, syncs status & registers model version", async () => {
    const ex = await addManualTrainingExample(
      { prompt: "Explain Newton's third law concisely", response: "Every action has an equal and opposite reaction.", actorUid: "admin" },
      mockDb
    );
    await reviewTrainingExample(ex.id, { approve: true, actorUid: "admin" }, mockDb);

    process.env.TRAINING_PROVIDER_API_KEY = "test-train-key";
    process.env.TRAINING_PROVIDER_BASE_URL = "https://api.together.example/v1";
    const origFetch = global.fetch;
    global.fetch = async (url) => {
      if (String(url).endsWith("/files")) {
        return { ok: true, json: async () => ({ id: "file_ft_123" }) };
      }
      if (String(url).endsWith("/fine_tuning/jobs")) {
        return { ok: true, json: async () => ({ id: "ftjob_456", status: "queued" }) };
      }
      if (String(url).includes("/fine_tuning/jobs/ftjob_456")) {
        return { ok: true, json: async () => ({ id: "ftjob_456", status: "succeeded", fine_tuned_model: "ft:llama-3.3-70b:learning-allied:v1" }) };
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    };

    try {
      const job = await startTrainingJob(
        { provider: "openai_compatible", baseModel: "meta-llama/Llama-3.3-70B", minExamples: 1, actorUid: "admin" },
        mockDb
      );
      assert.strictEqual(job.externalJobId, "ftjob_456");

      const synced = await syncTrainingJobStatus(job.id, { actorUid: "admin" }, mockDb);
      assert.strictEqual(synced.status, "succeeded");
      assert.strictEqual(synced.fineTunedModel, "ft:llama-3.3-70b:learning-allied:v1");
      assert(synced.registeredVersionId);
    } finally {
      global.fetch = origFetch;
      delete process.env.TRAINING_PROVIDER_API_KEY;
      delete process.env.TRAINING_PROVIDER_BASE_URL;
    }
  });

  console.log("\n[4] Reliability: Retries, Post-Deploy Effectiveness & Retention Cleanup");
  await test("runWithRetry recovers from transient failures", async () => {
    let attempts = 0;
    const val = await runWithRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) throw new Error("Transient upstream error");
        return "recovered";
      },
      { maxRetries: 2, baseDelayMs: 10 }
    );
    assert.strictEqual(val, "recovered");
    assert.strictEqual(attempts, 3);
  });

  await test("runRetentionCleanup physically deletes expired interactions and memories", async () => {
    const pastIso = new Date(Date.now() - 86400_000).toISOString();
    const futureIso = new Date(Date.now() + 86400_000 * 30).toISOString();
    await mockDb.collection("ai_interactions").doc("exp_1").set({ id: "exp_1", expiresAt: pastIso });
    await mockDb.collection("ai_interactions").doc("keep_1").set({ id: "keep_1", expiresAt: futureIso });
    await mockDb.collection("users").doc("u_ret").collection("memories").doc("m_exp").set({ id: "m_exp", expiresAt: pastIso });
    await mockDb.collection("users").doc("u_ret").collection("memories").doc("m_keep").set({ id: "m_keep", expiresAt: futureIso });

    const out = await runRetentionCleanup({ maxDeletes: 50, userIds: ["u_ret"] }, mockDb);
    assert.strictEqual(out.deletedInteractions, 1);
    assert.strictEqual(out.deletedMemories, 1);
    assert.strictEqual((await mockDb.collection("ai_interactions").doc("keep_1").get()).exists, true);
  });

  await test("trackPostDeployEffectiveness evaluates deployed proposals", async () => {
    await mockDb.collection("ai_improvement_proposals").doc("p_eff").set({
      id: "p_eff",
      status: "deployed",
      deployedVersion: 3,
    });
    await mockDb.collection("ai_interactions").doc("i_pre").set({ id: "i_pre", evaluated: true, evalScore: 0.70, configVersion: 2 });
    await mockDb.collection("ai_interactions").doc("i_post").set({ id: "i_post", evaluated: true, evalScore: 0.90, configVersion: 3 });

    const reports = await trackPostDeployEffectiveness(mockDb);
    const rep = reports.find((r) => r.proposalId === "p_eff");
    assert(rep && rep.stillEffective === true && rep.postAvg === 0.9);
  });

  console.log("\n[5] Concurrency Stress Test");
  await test("25 concurrent telemetry + memory operations complete cleanly without errors", async () => {
    const t0 = performance.now();
    const tasks = Array.from({ length: 25 }, (_, i) =>
      Promise.all([
        recordAiInteraction({ requestId: `conc_req_${i}`, uid: "u_conc", prompt: `Question ${i}`, response: `Answer ${i}` }, mockDb),
        upsertUserMemory("u_conc", { layer: "long_term", text: `Concurrent preference item number ${i} for physics` }, mockDb),
        retrieveRelevantMemories({ uid: "u_conc", query: "physics preference" }, mockDb),
      ])
    );
    await Promise.all(tasks);
    const ms = performance.now() - t0;
    console.log(`     [Concurrency] 25x3 parallel ops completed in ${ms.toFixed(2)}ms`);
  });

  console.log("\n============================================================");
  console.log(`Phase 3 Test Results: ${passed} passed, ${failed} failed`);
  console.log("============================================================");
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
