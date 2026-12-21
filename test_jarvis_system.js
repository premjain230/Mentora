"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.stack || err.message}`);
    failed++;
  }
}

/* ── Lightweight In-Memory Firestore Mock for End-to-End Backend Adapter & Tool Tests ── */
function createMockFirestore() {
  const store = new Map();

  function clone(val) {
    if (val === null || val === undefined) return val;
    if (typeof val === "object" && val._serverTs) return new Date();
    if (typeof val === "object" && val._inc !== undefined) return val;
    if (Array.isArray(val)) return val.map(clone);
    if (val instanceof Date) return new Date(val.getTime());
    if (typeof val === "object") {
      const out = {};
      for (const [k, v] of Object.entries(val)) out[k] = clone(v);
      return out;
    }
    return val;
  }

  function applyUpdate(existing, patch) {
    const next = { ...(existing || {}) };
    for (const [k, v] of Object.entries(patch || {})) {
      if (v && typeof v === "object" && v._serverTs) {
        next[k] = new Date();
      } else if (v && typeof v === "object" && typeof v._inc === "number") {
        next[k] = (Number(next[k]) || 0) + v._inc;
      } else if (k.includes(".")) {
        const parts = k.split(".");
        let cur = next;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] = cur[parts[i]] && typeof cur[parts[i]] === "object" ? { ...cur[parts[i]] } : {};
          cur = cur[parts[i]];
        }
        const last = parts[parts.length - 1];
        if (v && typeof v === "object" && typeof v._inc === "number") {
          cur[last] = (Number(cur[last]) || 0) + v._inc;
        } else {
          cur[last] = clone(v);
        }
      } else {
        next[k] = clone(v);
      }
    }
    return next;
  }

  function makeDocSnap(docPath, ref) {
    const data = store.get(docPath);
    const id = docPath.split("/").pop();
    return {
      id,
      ref,
      exists: data !== undefined,
      data: () => (data !== undefined ? clone(data) : undefined),
    };
  }

  function docRef(docPath) {
    const parts = docPath.split("/");
    const id = parts[parts.length - 1];
    const parentColPath = parts.slice(0, -1).join("/");
    const ref = {
      id,
      path: docPath,
      parent: {
        parent: parts.length >= 4 ? docRef(parts.slice(0, -2).join("/")) : null,
      },
      collection: (sub) => collectionRef(`${docPath}/${sub}`),
      get: async () => makeDocSnap(docPath, ref),
      set: async (data, opts) => {
        const resolved = applyUpdate({}, data);
        if (opts && opts.merge && store.has(docPath)) {
          store.set(docPath, applyUpdate(store.get(docPath), data));
        } else {
          store.set(docPath, resolved);
        }
      },
      update: async (patch) => {
        if (!store.has(docPath)) throw new Error(`Document not found: ${docPath}`);
        store.set(docPath, applyUpdate(store.get(docPath), patch));
      },
      delete: async () => {
        store.delete(docPath);
      },
    };
    return ref;
  }

  function collectionRef(colPath) {
    const filters = [];
    let orderField = null;
    let orderDir = "asc";
    let limitNum = null;

    const api = {
      doc: (id) => docRef(`${colPath}/${id}`),
      where: (field, op, val) => {
        filters.push({ field, op, val });
        return api;
      },
      orderBy: (field, dir = "asc") => {
        orderField = field;
        orderDir = dir;
        return api;
      },
      limit: (n) => {
        limitNum = n;
        return api;
      },
      count: () => ({
        get: async () => {
          const snap = await api.get();
          return { data: () => ({ count: snap.docs.length }) };
        },
      }),
      get: async () => {
        const prefix = `${colPath}/`;
        let docs = [];
        for (const [k, v] of store.entries()) {
          if (!k.startsWith(prefix)) continue;
          const rest = k.slice(prefix.length);
          if (rest.includes("/")) continue;
          const pass = filters.every(({ field, op, val }) => {
            const fv = v[field];
            if (op === "==") return fv === val;
            if (op === "array-contains") return Array.isArray(fv) && fv.includes(val);
            if (op === "array-contains-any") return Array.isArray(fv) && Array.isArray(val) && val.some((x) => fv.includes(x));
            return true;
          });
          if (pass) {
            const r = docRef(k);
            docs.push(makeDocSnap(k, r));
          }
        }
        if (orderField) {
          docs.sort((a, b) => {
            const av = a.data()?.[orderField] ?? 0;
            const bv = b.data()?.[orderField] ?? 0;
            const cmp = av < bv ? -1 : av > bv ? 1 : 0;
            return orderDir === "desc" ? -cmp : cmp;
          });
        }
        if (typeof limitNum === "number") {
          docs = docs.slice(0, limitNum);
        }
        return {
          empty: docs.length === 0,
          size: docs.length,
          docs,
          forEach: (cb) => docs.forEach(cb),
        };
      },
    };
    return api;
  }

  const db = {
    _store: store,
    doc: (p) => docRef(p),
    collection: (name) => collectionRef(name),
    runTransaction: async (fn) => {
      const tx = {
        get: async (r) => r.get(),
        set: (r, d, o) => r.set(d, o),
        update: (r, p) => r.update(p),
        delete: (r) => r.delete(),
      };
      return fn(tx);
    },
    getAll: async (...refs) => Promise.all(refs.map((r) => r.get())),
    batch: () => {
      const ops = [];
      return {
        set: (r, d, o) => ops.push(() => r.set(d, o)),
        update: (r, p) => ops.push(() => r.update(p)),
        delete: (r) => ops.push(() => r.delete()),
        commit: async () => {
          for (const op of ops) await op();
        },
      };
    },
    runTransaction: async (fn) =>
      fn({
        get: (r) => r.get(),
        set: (r, d, o) => r.set(d, o),
        update: (r, p) => r.update(p),
        delete: (r) => r.delete(),
      }),
    recursiveDelete: async (ref) => {
      const prefix = `${ref.path}/`;
      for (const k of Array.from(store.keys())) {
        if (k === ref.path || k.startsWith(prefix)) store.delete(k);
      }
    },
  };

  return db;
}

// Inject mock Firestore into server/_admin.js cache BEFORE loading JARVIS modules
const adminPath = require.resolve("./server/_admin");
const mockDb = createMockFirestore();
const mockAdminSdk = {
  firestore: {
    FieldValue: {
      serverTimestamp: () => ({ _serverTs: true }),
      increment: (n) => ({ _inc: n }),
      arrayUnion: (...vals) => vals,
    },
  },
};

require.cache[adminPath] = {
  id: adminPath,
  filename: adminPath,
  loaded: true,
  exports: {
    adminSdk: () => mockAdminSdk,
    firestore: () => mockDb,
    verifyIdToken: async (token) => (token === "valid_u1" ? { uid: "u1", email: "u1@test.com" } : null),
    checkAndIncrementChat: async () => ({ allowed: true }),
    getVerifiedEntitlement: async () => ({ plan: "free", isPro: false }),
  },
};

const { INTENT_CATEGORIES, detectIntent } = require("./server/jarvis/intent");
const { getToolDeclarations, executeTool, confirmPendingAction } = require("./server/jarvis/tools");
const { generateRecommendations } = require("./server/jarvis/recommendations");
const {
  createOrResolveSession,
  getSessionDetail,
  appendVoiceTranscriptTurn,
  processJarvisMessage,
} = require("./server/jarvis/orchestrator");
const { getProviderCapabilities } = require("./server/jarvis/providers");

async function seedTestData() {
  // Users
  await mockDb.collection("users").doc("u1").set({
    uid: "u1",
    displayName: "Maya Patel",
    username: "maya",
    email: "maya@test.com",
    occupationRole: "Computer Science Student",
    primaryGoal: "Launch SaaS MVP",
    skills: ["Python", "Next.js"],
    timezone: "UTC",
  });
  await mockDb.collection("users").doc("u2").set({
    uid: "u2",
    displayName: "Aarav Kumar",
    username: "aarav_k",
  });
  await mockDb.collection("users").doc("u3").set({
    uid: "u3",
    displayName: "Aarav Shah",
    username: "aarav_s",
  });
  await mockDb.collection("users").doc("u4").set({
    uid: "u4",
    displayName: "Priya Nair",
    username: "priya_n",
  });

  // Friendships: u1 <-> u2, u1 <-> u3, u1 <-> u4
  await mockDb.collection("friendships").doc("u1_u2").set({ users: ["u1", "u2"] });
  await mockDb.collection("friendships").doc("u1_u3").set({ users: ["u1", "u3"] });
  await mockDb.collection("friendships").doc("u1_u4").set({ users: ["u1", "u4"] });

  // Upcoming & Active continuityPlans for u1
  await mockDb.collection("users").doc("u1").collection("continuityPlans").doc("cplan_biz").set({
    id: "cplan_biz",
    uid: "u1",
    title: "Business Launch Plan",
    description: "Build and ship initial product",
    desiredOutcome: "Get first 10 paying users",
    category: "business",
    status: "active",
    targetDate: "2027-01-15",
    nextAction: "Draft landing page copy",
    nextActionCompleted: false,
    milestoneCount: 1,
    completedMilestoneCount: 0,
    progressPct: 0,
    updatedAt: new Date(),
    createdAt: new Date(),
  });
  await mockDb
    .collection("users")
    .doc("u1")
    .collection("continuityPlans")
    .doc("cplan_biz")
    .collection("milestones")
    .doc("pms_1")
    .set({
      id: "pms_1",
      uid: "u1",
      title: "Validate customer interviews",
      status: "pending",
      order: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

  await mockDb.collection("users").doc("u1").collection("continuityPlans").doc("cplan_up").set({
    id: "cplan_up",
    uid: "u1",
    title: "SQL Mastery Sprint",
    description: "Prepare for analytics interviews",
    desiredOutcome: "Complete SQL foundations",
    category: "education",
    status: "upcoming",
    targetDate: "2027-02-01",
    nextAction: "Start lesson 1",
    nextActionCompleted: false,
    milestoneCount: 0,
    completedMilestoneCount: 0,
    progressPct: 0,
    updatedAt: new Date(),
    createdAt: new Date(),
  });

  // Shared Space where u1 is NOT a member (owned by u2)
  await mockDb.collection("collabWorkspaces").doc("ws_secret").set({
    id: "ws_secret",
    name: "Private Study Group",
    ownerId: "u2",
    memberIds: ["u2", "u3"],
    members: {
      u2: { uid: "u2", role: "owner", displayName: "Aarav Kumar" },
      u3: { uid: "u3", role: "member", displayName: "Aarav Shah" },
    },
    sharedGoals: [],
  });
}

(async function run() {
  await seedTestData();

  console.log("============================================================");
  console.log("Learning Allied JARVIS — System & Acceptance Test Suite");
  console.log("============================================================");

  console.log("\n[Suite 1] Intent Routing & Context Scope");

  await test("detectIntent covers all 17 categories and selects minimal modules", () => {
    assert.ok(INTENT_CATEGORIES.length >= 17);

    const r1 = detectIntent("What are my upcoming plans?");
    assert(r1.requiredModules.includes("plans"));
    assert(!r1.requiredModules.includes("friends"));

    const r2 = detectIntent("Message Aarav: Hi, how are you?");
    assert(r2.requiredModules.includes("friends"));
    assert(r2.requiredModules.includes("messages"));
    assert(!r2.requiredModules.includes("settings"));

    const r3 = detectIntent("What should I work on today?");
    assert.strictEqual(r3.primaryIntent, "recommendation");
    assert(r3.requiredModules.includes("dashboard"));
    assert(r3.requiredModules.includes("plans"));
    assert(r3.requiredModules.includes("skills"));
  });

  console.log("\n[Suite 2] Tool Registry, Plans, Recommendations, Friends & Security");

  await test("TEST 1: get_user_plans retrieves real active and upcoming plans", async () => {
    const res = await executeTool({
      uid: "u1",
      decoded: { uid: "u1" },
      toolName: "get_user_plans",
      args: { status: "upcoming" },
    });
    assert.strictEqual(res.status, "completed");
    assert.strictEqual(res.result.plans.length, 1);
    assert.strictEqual(res.result.plans[0].title, "SQL Mastery Sprint");
  });

  await test("TEST 2: generateRecommendations grounds advice in real dashboard & plan state", async () => {
    const recs = await generateRecommendations("u1");
    assert(recs.recommendations.length >= 1);
    assert(recs.recommendations.some((r) => r.title.includes("Business Launch Plan")));
    assert.strictEqual(recs.evidenceSummary.activePlansCount, 1);
    assert.strictEqual(recs.evidenceSummary.upcomingPlansCount, 1);
  });

  await test("TEST 3 & 10: create_plan creates and verifies a real plan visible to Plans page", async () => {
    const res = await executeTool({
      uid: "u1",
      decoded: { uid: "u1" },
      toolName: "create_plan",
      args: {
        title: "Algorithm Prep",
        desiredOutcome: "Solve 50 graph problems",
        category: "education",
        milestones: ["BFS & DFS", "Shortest Paths"],
      },
      idempotencyKey: "idem_plan_1",
    });
    assert.strictEqual(res.status, "completed");
    assert.strictEqual(res.result.verified, true);
    assert.strictEqual(res.result.plan.title, "Algorithm Prep");
    assert.strictEqual(res.result.plan.milestoneCount, 2);

    // Idempotency check
    const dup = await executeTool({
      uid: "u1",
      decoded: { uid: "u1" },
      toolName: "create_plan",
      args: { title: "Algorithm Prep" },
      idempotencyKey: "idem_plan_1",
    });
    assert.strictEqual(dup.result.deduplicated, true);
  });

  await test("TEST 4: add_plan_milestones resolves correct plan, validates, saves, and updates counts", async () => {
    const res = await executeTool({
      uid: "u1",
      decoded: { uid: "u1" },
      toolName: "add_plan_milestones",
      args: {
        planName: "Business Launch Plan",
        milestones: ["Build pricing page", "Onboard beta cohort"],
      },
    });
    assert.strictEqual(res.status, "completed");
    assert.strictEqual(res.result.verified, true);
    assert.strictEqual(res.result.addedMilestones.length, 2);
    assert.strictEqual(res.result.stats.total, 3);
  });

  await test("TEST 5: send_friend_message succeeds when recipient name is unique", async () => {
    const res = await executeTool({
      uid: "u1",
      decoded: { uid: "u1" },
      toolName: "send_friend_message",
      args: {
        recipientName: "Priya",
        text: "Hey Priya, ready for our study session?",
      },
      idempotencyKey: "idem_priya_1",
    });
    assert.strictEqual(res.status, "completed");
    assert.strictEqual(res.result.verified, true);
    assert.strictEqual(res.result.recipientUid, "u4");
    assert.strictEqual(res.result.message.text, "Hey Priya, ready for our study session?");

    // Idempotency: second call with same key must deduplicate without creating a second message
    const dup = await executeTool({
      uid: "u1",
      decoded: { uid: "u1" },
      toolName: "send_friend_message",
      args: { recipientName: "Priya", text: "Hey Priya, ready for our study session?" },
      idempotencyKey: "idem_priya_1",
    });
    assert.strictEqual(dup.result.deduplicated, true);
  });

  await test("TEST 6: send_friend_message asks clarification when friend name is ambiguous (never sends prematurely)", async () => {
    const { session } = await createOrResolveSession("u1", "sess_ambig");
    const res = await executeTool({
      uid: "u1",
      decoded: { uid: "u1" },
      toolName: "send_friend_message",
      args: {
        recipientName: "Aarav",
        text: "Hi, how are you?",
      },
      sessionId: session.id,
    });
    assert.strictEqual(res.status, "clarification_required");
    assert.strictEqual(res.result.ambiguous, true);
    assert.strictEqual(res.result.candidates.length, 2);
    assert(res.pendingAction && res.pendingAction.id);

    // Confirming with Aarav Shah (u3) sends to u3 specifically
    const confirmed = await confirmPendingAction("u1", { uid: "u1" }, {
      sessionId: session.id,
      actionId: res.pendingAction.id,
      selectedArgs: { friendUid: "u3" },
    });
    assert.strictEqual(confirmed.status, "completed");
    assert.strictEqual(confirmed.result.recipientUid, "u3");
  });

  await test("TEST 7: Shared Space access is denied when user is not a member", async () => {
    const res = await executeTool({
      uid: "u1",
      decoded: { uid: "u1" },
      toolName: "search_shared_space_content",
      args: { workspaceId: "ws_secret", query: "notes" },
    });
    assert.strictEqual(res.status, "denied");
    assert(/Access denied/i.test(res.error));
  });

  await test("TEST 11: Unauthorized cross-user operation & protected settings/profile updates are rejected", async () => {
    let rejectedAuth = false;
    try {
      await executeTool({
        uid: "u2",
        decoded: { uid: "u1" },
        toolName: "get_user_plans",
        args: {},
      });
    } catch (err) {
      rejectedAuth = err.statusCode === 401;
    }
    assert.strictEqual(rejectedAuth, true);

    const secSettings = await executeTool({
      uid: "u1",
      decoded: { uid: "u1" },
      toolName: "update_user_settings",
      args: { password: "hacked" },
    });
    assert.strictEqual(secSettings.status, "denied");
  });

  console.log("\n[Suite 3] Session Sync, Voice+Text Continuity, Provider Fallback & Security Rules");

  await test("TEST 8 & 13: Voice and text turns share one unified session and restore cleanly", async () => {
    const voiceTurn = await appendVoiceTranscriptTurn("u1", {
      sessionId: "sess_sync_1",
      role: "user",
      text: "What are my upcoming plans?",
      interactionMode: "hybrid",
    });
    assert.strictEqual(voiceTurn.sessionId, "sess_sync_1");

    // TEST 12: Even with no live AI keys in test environment, processJarvisMessage handles failure gracefully without crashing
    const textTurn = await processJarvisMessage({
      uid: "u1",
      decoded: { uid: "u1" },
      sessionId: "sess_sync_1",
      message: "Tell me about the first one.",
      inputMode: "text",
    });
    assert.strictEqual(textTurn.sessionId, "sess_sync_1");

    const restored = await getSessionDetail("u1", "sess_sync_1");
    assert.strictEqual(restored.messages.length, 3);
    assert.strictEqual(restored.messages[0].inputMode, "voice");
    assert.strictEqual(restored.messages[1].inputMode, "text");
  });

  await test("Provider abstraction tracks capabilities separately without faking live voice", () => {
    const caps = getProviderCapabilities();
    assert("generalReasoning" in caps);
    assert("toolOrchestration" in caps);
    assert("realtimeVoice" in caps);
    assert("speechRecognition" in caps);
    assert("speechSynthesis" in caps);
    assert(getToolDeclarations().length >= 18);
  });

  await test("Firestore rules, API routes, UI pages, and Plans page integration are wired cleanly", () => {
    const rules = fs.readFileSync(path.join(__dirname, "firestore.rules"), "utf8");
    assert(rules.includes("match /jarvisSessions/{sessionId}"));
    assert(rules.includes("match /jarvisPreferences/{prefId}"));
    assert(rules.includes("match /jarvisIdempotency/{keyId}"));

    const requiredFiles = [
      "app/(dashboard)/jarvis/page.tsx",
      "app/api/jarvis/session/route.ts",
      "app/api/jarvis/session/[sessionId]/route.ts",
      "app/api/jarvis/sessions/route.ts",
      "app/api/jarvis/message/route.ts",
      "app/api/jarvis/stream/route.ts",
      "app/api/jarvis/voice/session/route.ts",
      "app/api/jarvis/voice/transcript/route.ts",
      "app/api/jarvis/action/confirm/route.ts",
      "app/api/jarvis/action/cancel/route.ts",
      "app/api/jarvis/activity/route.ts",
      "components/jarvis/JarvisWorkspaceView.tsx",
      "components/jarvis/JarvisVoiceOrb.tsx",
      "components/jarvis/PlansJarvisPanel.tsx",
      "lib/jarvis/voice-engine.ts",
      "lib/jarvis/client.ts",
    ];
    for (const rel of requiredFiles) {
      assert(fs.existsSync(path.join(__dirname, rel)), `Missing file: ${rel}`);
    }

    const planHub = fs.readFileSync(path.join(__dirname, "components/workspace/PlanHubView.tsx"), "utf8");
    const planDetail = fs.readFileSync(path.join(__dirname, "components/workspace/PlanDetailView.tsx"), "utf8");
    const sidebar = fs.readFileSync(path.join(__dirname, "components/AppSidebar.tsx"), "utf8");
    assert(planHub.includes("PlansJarvisPanel"), "PlanHubView missing PlansJarvisPanel");
    assert(planDetail.includes("PlansJarvisPanel"), "PlanDetailView missing PlansJarvisPanel");
    assert(sidebar.includes('href="/chat"') || sidebar.includes('href="/jarvis"'), "AppSidebar missing /chat or /jarvis link");
  });

  console.log("\n============================================================");
  console.log(`JARVIS Test Results: ${passed} passed, ${failed} failed`);
  console.log("============================================================");
  process.exit(failed > 0 ? 1 : 0);
})();
