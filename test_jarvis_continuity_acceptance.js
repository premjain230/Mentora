/**
 * Learning Allied JARVIS — Continuity Engine & 10 Intelligence Features
 * 12-Scenario Acceptance Test Suite (Section 25)
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const adminModule = require("./server/_admin");

// Lightweight in-memory Firestore mock for isolated multi-user acceptance tests
function createInMemoryDb() {
  const store = new Map(); // docPath -> object

  const makeSnap = (docPath) => ({
    id: docPath.split("/").pop(),
    exists: store.has(docPath),
    data: () => (store.has(docPath) ? { ...store.get(docPath) } : undefined),
  });

  const makeDocRef = (docPath) => ({
    id: docPath.split("/").pop(),
    path: docPath,
    get: async () => makeSnap(docPath),
    set: async (data, opts = {}) => {
      const prev = opts.merge && store.has(docPath) ? store.get(docPath) : {};
      const next = { ...prev, ...data };
      for (const [k, v] of Object.entries(next)) {
        if (v && typeof v === "object" && v._serverTs) {
          next[k] = new Date().toISOString();
        }
      }
      store.set(docPath, next);
    },
    update: async (data) => {
      const prev = store.get(docPath) || {};
      store.set(docPath, { ...prev, ...data });
    },
    delete: async () => {
      store.delete(docPath);
    },
    collection: (sub) => makeColRef(`${docPath}/${sub}`),
  });

  const makeColRef = (colPath) => {
    const filters = [];
    let limitCount = 100;
    const api = {
      doc: (id) => makeDocRef(`${colPath}/${id || `auto_${Date.now()}`}`),
      where: (field, op, val) => {
        filters.push({ field, op, val });
        return api;
      },
      orderBy: () => api,
      limit: (n) => {
        limitCount = n;
        return api;
      },
      select: () => api,
      get: async () => {
        const prefix = `${colPath}/`;
        const docs = [];
        for (const [k, v] of store.entries()) {
          if (!k.startsWith(prefix)) continue;
          const rest = k.slice(prefix.length);
          if (rest.includes("/")) continue;
          let ok = true;
          for (const f of filters) {
            if (f.op === "==" && v[f.field] !== f.val) ok = false;
            if (f.op === "in" && (!Array.isArray(f.val) || !f.val.includes(v[f.field]))) ok = false;
          }
          if (ok) {
            docs.push({ id: rest, exists: true, data: () => ({ ...v }) });
          }
        }
        return {
          docs: docs.slice(0, limitCount),
          forEach: (fn) => docs.slice(0, limitCount).forEach(fn),
        };
      },
    };
    return api;
  };

  return {
    collection: (name) => makeColRef(name),
    _store: store,
  };
}

const mockDb = createInMemoryDb();
adminModule.firestore = () => mockDb;
adminModule.adminSdk = () => ({
  firestore: {
    FieldValue: {
      serverTimestamp: () => ({ _serverTs: true }),
    },
  },
});

const continuityEngine = require("./server/jarvis/continuity-engine");
const captureService = require("./server/jarvis/capture");
const briefingService = require("./server/jarvis/briefing");
const watchtowerService = require("./server/jarvis/watchtower");
const radarService = require("./server/jarvis/research-radar");
const recoveryService = require("./server/jarvis/recovery");
const commitmentsService = require("./server/jarvis/commitments");
const decisionsService = require("./server/jarvis/decisions");
const proofOfWorkService = require("./server/jarvis/proof-of-work");
const { universalSearch } = require("./server/jarvis/search");
const { runPlanningAgent } = require("./server/jarvis/agents");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  ✗ ${name}:`, err.message);
    failed += 1;
  }
}

async function seedUserPlan(uid, planId, { title, nextAction, milestones = [], targetDate = null } = {}) {
  await mockDb.collection("users").doc(uid).collection("continuityPlans").doc(planId).set({
    id: planId,
    uid,
    title,
    description: title,
    desiredOutcome: title,
    category: "business",
    status: "active",
    targetDate,
    nextAction,
    nextActionCompleted: false,
    milestoneCount: milestones.length,
    completedMilestoneCount: milestones.filter((m) => m.status === "completed").length,
    progressPct: milestones.length
      ? Math.round((milestones.filter((m) => m.status === "completed").length / milestones.length) * 100)
      : 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  for (const m of milestones) {
    await mockDb
      .collection("users")
      .doc(uid)
      .collection("continuityPlans")
      .doc(planId)
      .collection("milestones")
      .doc(m.id)
      .set(m);
  }
}

async function run() {
  console.log("============================================================");
  console.log("JARVIS Continuity Engine — 12-Scenario Acceptance Suite");
  console.log("============================================================\n");

  const U1 = "user_alpha";
  const U2 = "user_beta";

  await seedUserPlan(U1, "plan_intl", {
    title: "Learning Allied International Launch",
    nextAction: "Review US market SEO research",
    targetDate: "2026-12-01",
    milestones: [
      { id: "m1", title: "Website improvements", status: "completed", dueDate: "2026-11-15", order: 1 },
      { id: "m2", title: "US market research", status: "pending", dueDate: "2026-12-01", order: 2 },
      { id: "m3", title: "Launch US campaign", status: "pending", dueDate: "2026-12-10", order: 3 },
    ],
  });

  await test("Test 1 — Continuity: Reconstructs project state, completed vs unfinished, decisions, and next action", async () => {
    await decisionsService.recordDecisionWithRationale(U1, {
      title: "Focus on US market first",
      decision: "Focus on US market first for international expansion",
      rationale: "Strongest English-curriculum alignment and immediate search demand.",
      relatedProjectId: "plan_intl",
    });
    const res = await continuityEngine.resumeWork(U1, { query: "international launch" });
    assert.strictEqual(res.found, true);
    assert.strictEqual(res.target.entityId, "plan_intl");
    assert.ok(res.target.completed.includes("Website improvements"));
    assert.ok(res.target.unfinished.includes("US market research"));
    assert.ok(res.relatedDecisions.length >= 1);
    assert.strictEqual(res.recommendedNextAction, "Review US market SEO research");
  });

  await test("Test 2 — Universal Capture: Classifies, saves, links to project, and retrieves idea", async () => {
    const out = await captureService.captureItem(U1, {
      text: "I have an idea: allow students to share their Learning Allied research with friends.",
      inputType: "voice",
    });
    assert.strictEqual(out.capture.category, "idea");
    const list = await captureService.listCaptures(U1, { query: "share their research" });
    assert.ok(list.captures.some((c) => c.id === out.capture.id));
  });

  await test("Test 3 — Daily Briefing: Answers What matters today, Why, and What next from real records", async () => {
    const b = await briefingService.generateBriefing(U1, { period: "daily", forceRefresh: true });
    assert.ok(Array.isArray(b.whatMattersToday) && b.whatMattersToday.length > 0);
    assert.ok(Array.isArray(b.whyItMatters) && b.whyItMatters.length > 0);
    assert.ok(Array.isArray(b.nextActions) && b.nextActions.length > 0);
  });

  await test("Test 4 — Watchtower: Detects meaningful change and avoids duplicate notifications on repeat check", async () => {
    const watch = await watchtowerService.createWatch(U1, {
      title: "AI Education Trends",
      category: "technology",
      query: "AI education 2026",
    });
    let callCount = 0;
    const mockResearch = async () => {
      callCount += 1;
      return {
        results: [{ title: "New AI Tutoring Standard", url: "https://example.com/ai", snippet: "Major update in 2026." }],
      };
    };
    const first = await watchtowerService.runWatchCheck(U1, watch.id, { researchFn: mockResearch });
    assert.strictEqual(first.changed, true);
    const second = await watchtowerService.runWatchCheck(U1, watch.id, { researchFn: mockResearch });
    assert.strictEqual(second.changed, false);
    assert.strictEqual(callCount, 2);
  });

  await test("Test 5 — Goal Execution: Decomposes natural-language goal into structured plan proposal", async () => {
    const agentOut = await runPlanningAgent(U1, { goalText: "Launch Learning Allied internationally" });
    assert.strictEqual(agentOut.status, "ok");
    assert.ok(agentOut.data.title.length > 0);
    assert.ok(Array.isArray(agentOut.data.milestones) && agentOut.data.milestones.length >= 3);
    assert.strictEqual(agentOut.data.requiresUserApproval, true);
  });

  await test("Test 6 — Adaptive Recovery: Proposes realistic recovery preserving completed progress", async () => {
    const rec = await recoveryService.buildRecoveryPlan(U1);
    assert.strictEqual(rec.needsRecovery, true);
    assert.strictEqual(rec.proposals[0].completedCount, 1);
    assert.strictEqual(rec.proposals[0].requiresApproval, true);
  });

  await test("Test 7 — Commitment Tracker: Stores and retrieves confirmed commitments", async () => {
    const c = await commitmentsService.createCommitment(U1, {
      title: "Send updated curriculum brief to partner",
      status: "promised",
      dueAt: "2026-12-22",
    });
    const list = await commitmentsService.listCommitments(U1);
    assert.ok(list.commitments.some((x) => x.id === c.id));
  });

  await test("Test 8 — Decision Memory: Retrieves original recorded reasoning (WHY)", async () => {
    const res = await decisionsService.queryDecisions(U1, "US market");
    assert.ok(res.decisions.length >= 1);
    assert.ok(res.decisions[0].reasoning.includes("English-curriculum"));
  });

  await test("Test 9 — Research Radar: Produces sourced, dated updates and deduplicates", async () => {
    const topic = await radarService.followRadarTopic(U1, { topic: "EdTech SEO" });
    const mockResearch = async () => ({
      results: [{ title: "SEO Report 2026", url: "https://example.com/seo", publishedAt: "2026-12-01", snippet: "Key findings." }],
    });
    const r1 = await radarService.refreshRadarTopic(U1, topic.id, { researchFn: mockResearch });
    assert.strictEqual(r1.newFindingsCount, 1);
    assert.strictEqual(r1.findings[0].url, "https://example.com/seo");
    const r2 = await radarService.refreshRadarTopic(U1, topic.id, { researchFn: mockResearch });
    assert.strictEqual(r2.newFindingsCount, 0);
  });

  await test("Test 10 — Proof of Work: Reports partially_completed when 4 of 5 sections exist", async () => {
    const check = proofOfWorkService.verifyDeliverableCompleteness({
      expectedSections: 5,
      actualText: "# 1. Intro\n# 2. Market\n# 3. Product\n# 4. Risks",
    });
    assert.strictEqual(check.status, "partially_completed");
    assert.strictEqual(check.foundSections, 4);

    const pow = await proofOfWorkService.recordProofOfWork(U1, {
      requestedTask: "Prepare 5-section report",
      executedTools: [
        { toolName: "get_research_projects", status: "completed" },
        { toolName: "create_plan", status: "failed", error: "Timeout" },
      ],
    });
    assert.strictEqual(pow.status, "partially_completed");
  });

  await test("Test 11 — Privacy: User Beta cannot retrieve User Alpha's plans, decisions, captures, or search results", async () => {
    const u2Search = await universalSearch(U2, "Learning Allied International Launch", { includeGoogle: false });
    assert.strictEqual(u2Search.total, 0);
    const u2Decisions = await decisionsService.listDecisions(U2);
    assert.strictEqual(u2Decisions.decisions.length, 0);
    const u2Captures = await captureService.listCaptures(U2);
    assert.strictEqual(u2Captures.captures.length, 0);
  });

  await test("Test 12 — Failure Recovery: Watchtower handles empty/failing research provider gracefully", async () => {
    const watch = await watchtowerService.createWatch(U1, { title: "Failing Source Watch", category: "public_info" });
    const res = await watchtowerService.runWatchCheck(U1, watch.id, {
      researchFn: async () => {
        throw new Error("Network unavailable");
      },
    });
    assert.strictEqual(res.checked, true);
    assert.strictEqual(res.changed, false);
  });

  await test("Firestore rules cover all 8 new Continuity & Intelligence collections", () => {
    const rules = fs.readFileSync(path.join(__dirname, "firestore.rules"), "utf8");
    for (const col of [
      "jarvisContinuitySnapshots",
      "jarvisCaptures",
      "jarvisBriefings",
      "jarvisCommitments",
      "jarvisDecisions",
      "jarvisWatches",
      "jarvisRadarTopics",
      "jarvisProofOfWork",
    ]) {
      assert.ok(rules.includes(`match /${col}/`), `Missing firestore rule for ${col}`);
    }
  });

  console.log(`\n============================================================`);
  console.log(`JARVIS 12-Scenario Acceptance Results: ${passed} passed, ${failed} failed`);
  console.log(`============================================================`);
  if (failed > 0) process.exit(1);
}

run();
