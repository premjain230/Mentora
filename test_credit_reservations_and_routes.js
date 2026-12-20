/**
 * Learning Allied — Atomic Credit Reservations & Route-Level Handler Tests
 *
 * Exercises real reserveCredits / settleCredits / releaseCreditReservation
 * concurrency semantics + actual server/voice-session.js handler with mocks.
 * ZERO production writes, ZERO real API calls.
 *
 * Run: node test_credit_reservations_and_routes.js
 */

const assert = require("assert");

const store = new Map();
let txLock = Promise.resolve();

function makeDocRef(docPath) {
  return {
    path: docPath,
    id: docPath.split("/").pop(),
    async get() {
      const data = store.get(docPath);
      return {
        exists: data !== undefined,
        id: this.id,
        data: () => (data !== undefined ? structuredClone(data) : undefined),
      };
    },
    async set(data, opts) {
      const prev = opts?.merge ? store.get(docPath) || {} : {};
      store.set(docPath, { ...structuredClone(prev), ...structuredClone(data) });
    },
    async update(data) {
      const prev = store.get(docPath);
      if (!prev) throw new Error(`Doc not found: ${docPath}`);
      store.set(docPath, { ...structuredClone(prev), ...structuredClone(data) });
    },
  };
}

const fakeDb = {
  doc: (p) => makeDocRef(p),
  collection: (colPath) => ({
    doc: (id) => makeDocRef(`${colPath}/${id}`),
    orderBy: () => ({
      limit: (n) => ({
        async get() {
          const prefix = `${colPath}/`;
          const docs = [];
          for (const [k, v] of store.entries()) {
            if (k.startsWith(prefix) && !k.slice(prefix.length).includes("/")) {
              docs.push({ id: k.slice(prefix.length), data: () => structuredClone(v) });
            }
          }
          docs.sort((a, b) => String(b.data()?.createdAt || "").localeCompare(String(a.data()?.createdAt || "")));
          return { docs: docs.slice(0, n) };
        },
      }),
    }),
  }),
  async runTransaction(fn) {
    let release;
    const prev = txLock;
    txLock = new Promise((r) => {
      release = r;
    });
    await prev;
    try {
      return await fn({
        get: (ref) => ref.get(),
        set: (ref, data, opts) => ref.set(data, opts),
        update: (ref, data) => ref.update(data),
      });
    } finally {
      release();
    }
  },
};

// Stub _admin before importing _credits & voice-session
const adminPath = require.resolve("./server/_admin");
require.cache[adminPath] = {
  id: adminPath,
  filename: adminPath,
  loaded: true,
  exports: {
    firestore: () => fakeDb,
    getVerifiedEntitlement: async () => ({ plan: "free", bonusChats: 0 }),
    verifyIdToken: async (token) => {
      const clean = String(token || "").trim();
      if (!clean) throw new Error("Missing token");
      return { uid: clean };
    },
  },
};

// Stub profile context so voice-session doesn't hit real Firestore
const profilePath = require.resolve("./server/workspace/profile");
require.cache[profilePath] = {
  id: profilePath,
  filename: profilePath,
  loaded: true,
  exports: {
    buildUserProfileContext: async () => "Test User Profile",
  },
};

// Stub _shared to avoid rate-limit / CORS noise in unit harness
const sharedPath = require.resolve("./server/_shared");
require.cache[sharedPath] = {
  id: sharedPath,
  filename: sharedPath,
  loaded: true,
  exports: {
    applyCors: () => true,
    rateLimit: () => true,
    readJsonBody: async (req) => req.body || {},
    sendError: (_req, res, err) => res.status(500).json({ error: err?.message || "err" }),
  },
};

const {
  reserveCredits,
  settleCredits,
  releaseCreditReservation,
  releaseExpiredReservations,
  getOrGrantDailyCredits,
  getUsageHistory,
} = require("./server/_credits");

const voiceHandler = require("./server/voice-session");

function makeMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

async function main() {
  const month = new Date().toISOString().slice(0, 7);

  console.log("\n[1] Atomic Credit Reservations, Settlement & Concurrency");

  await test("Reserve -> Settle swaps reservedTokens for exact actualTokens", async () => {
    store.set("usage/u1", {
      creditMonth: month,
      monthlyTokensUsed: 0,
      reservedTokens: 0,
      prepaidCreditsUsd: 0,
      signupBonusGranted: true,
    });
    const r = await reserveCredits("u1", { uid: "u1" }, { estimatedTokens: 5000, requestId: "res_1", source: "jarvis" });
    assert.strictEqual(r.allowed, true);
    assert.strictEqual(store.get("usage/u1").reservedTokens, 5000);

    const s = await settleCredits("u1", { uid: "u1" }, { requestId: "res_1", actualTokens: 2200, source: "jarvis:gemini" });
    assert.strictEqual(s.settled, true);
    assert.strictEqual(store.get("usage/u1").reservedTokens, 0);
    assert.strictEqual(store.get("usage/u1").monthlyTokensUsed, 2200);

    // Duplicate settle is a strict no-op
    const s2 = await settleCredits("u1", { uid: "u1" }, { requestId: "res_1", actualTokens: 2200, source: "jarvis:gemini" });
    assert.strictEqual(s2.settled, false);
    assert.strictEqual(store.get("usage/u1").monthlyTokensUsed, 2200);
  });

  await test("Release restores reservedTokens cleanly and double-release is a no-op", async () => {
    const r = await reserveCredits("u1", { uid: "u1" }, { estimatedTokens: 8000, requestId: "res_fail", source: "groq-proxy" });
    assert.strictEqual(r.allowed, true);
    const rel1 = await releaseCreditReservation("u1", "res_fail", "upstream_error");
    assert.strictEqual(rel1.released, true);
    assert.strictEqual(rel1.type, "reservation_released");
    assert.strictEqual(store.get("usage/u1").reservedTokens, 0);

    const rel2 = await releaseCreditReservation("u1", "res_fail", "upstream_error");
    assert.strictEqual(rel2.released, false);
  });

  await test("Release after settle refunds exact settled tokens once", async () => {
    await reserveCredits("u1", { uid: "u1" }, { estimatedTokens: 4000, requestId: "res_refund", source: "tutor" });
    await settleCredits("u1", { uid: "u1" }, { requestId: "res_refund", actualTokens: 1800, source: "tutor:gemini" });
    const before = store.get("usage/u1").monthlyTokensUsed;
    const rel = await releaseCreditReservation("u1", "res_refund", "stream_interrupted");
    assert.strictEqual(rel.released, true);
    assert.strictEqual(rel.type, "debit_refunded");
    assert.strictEqual(store.get("usage/u1").monthlyTokensUsed, before - 1800);
    const rel2 = await releaseCreditReservation("u1", "res_refund", "stream_interrupted");
    assert.strictEqual(rel2.released, false);
  });

  await test("Concurrent reservations cannot overspend a tight 10,000-token balance", async () => {
    store.set("usage/tight", {
      creditMonth: month,
      monthlyTokensUsed: 290_000,
      reservedTokens: 0,
      prepaidCreditsUsd: 0,
      signupBonusGranted: true,
    });
    const outcomes = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        reserveCredits("tight", { uid: "tight" }, { estimatedTokens: 10_000, requestId: `race_${i}`, source: "jarvis" })
      )
    );
    const allowedCount = outcomes.filter((o) => o.allowed).length;
    const deniedCount = outcomes.filter((o) => !o.allowed && o.status === 429).length;
    assert.strictEqual(allowedCount, 1);
    assert.strictEqual(deniedCount, 4);
    assert.strictEqual(store.get("usage/tight").reservedTokens, 10_000);
  });

  await test("Duplicate reservation requestId is completely idempotent", async () => {
    const dup = await reserveCredits("tight", { uid: "tight" }, { estimatedTokens: 10_000, requestId: "race_0", source: "jarvis" });
    assert.strictEqual(dup.duplicate, true);
    assert.strictEqual(store.get("usage/tight").reservedTokens, 10_000);
  });

  console.log("\n[2] Route-Level Handler Tests (server/voice-session.js)");

  await test("Voice session succeeds -> holds reservation for reconciliation & returns creditReservationId", async () => {
    store.set("usage/voice_ok", {
      creditMonth: month,
      monthlyTokensUsed: 0,
      reservedTokens: 0,
      prepaidCreditsUsd: 0,
      signupBonusGranted: true,
    });
    const req = { method: "POST", headers: { authorization: "Bearer voice_ok" }, body: {} };
    const res = makeMockRes();
    await voiceHandler(req, res, {
      customTokenCreator: async () => ({ token: "ephemeral_ok", model: "test" }),
    });
    assert.strictEqual(res.statusCode, 200);
    assert.ok(typeof res.body?.creditReservationId === "string" && res.body.creditReservationId.startsWith("voice_"));
    assert.strictEqual(store.get("usage/voice_ok").reservedTokens, 10_000);
    assert.strictEqual(store.get("usage/voice_ok").monthlyTokensUsed, 0);

    // Reconcile actual 2,400-token usage -> frees unused 7,600 tokens cleanly
    const settled = await settleCredits("voice_ok", { uid: "voice_ok" }, {
      requestId: res.body.creditReservationId,
      actualTokens: 2400,
      source: "voice-session",
    });
    assert.strictEqual(settled.settled, true);
    assert.strictEqual(store.get("usage/voice_ok").reservedTokens, 0);
    assert.strictEqual(store.get("usage/voice_ok").monthlyTokensUsed, 2400);
  });

  await test("releaseExpiredReservations releases abandoned entries and NEVER touches active ones", async () => {
    store.set("usage/sweep_u", {
      creditMonth: month,
      monthlyTokensUsed: 0,
      reservedTokens: 0,
      prepaidCreditsUsd: 0,
      signupBonusGranted: true,
    });
    await reserveCredits("sweep_u", { uid: "sweep_u" }, { estimatedTokens: 3000, requestId: "exp_old", source: "jarvis", ttlMs: 60_000 });
    await reserveCredits("sweep_u", { uid: "sweep_u" }, { estimatedTokens: 4000, requestId: "exp_active", source: "jarvis", ttlMs: 600_000 });
    // Force only exp_old past its expiry
    const oldEntry = store.get("usage/sweep_u/ledger/exp_old");
    store.set("usage/sweep_u/ledger/exp_old", { ...oldEntry, expiresAtMs: Date.now() - 5000 });

    const swept = await releaseExpiredReservations("sweep_u", Date.now());
    assert.strictEqual(swept.releasedCount, 1);
    assert.strictEqual(swept.releasedTokens, 3000);
    assert.strictEqual(store.get("usage/sweep_u").reservedTokens, 4000);
    assert.strictEqual(store.get("usage/sweep_u/ledger/exp_old").status, "released");
    assert.strictEqual(store.get("usage/sweep_u/ledger/exp_active").status, "reserved");
  });

  await test("Voice session provision failure -> releases reservation (0 tokens charged)", async () => {
    store.set("usage/voice_fail", {
      creditMonth: month,
      monthlyTokensUsed: 0,
      reservedTokens: 0,
      prepaidCreditsUsd: 0,
      signupBonusGranted: true,
    });
    const req = { method: "POST", headers: { authorization: "Bearer voice_fail" }, body: {} };
    const res = makeMockRes();
    await voiceHandler(req, res, {
      customTokenCreator: async () => {
        throw Object.assign(new Error("Upstream boom"), { statusCode: 503 });
      },
    });
    assert.strictEqual(res.statusCode, 503);
    assert.strictEqual(store.get("usage/voice_fail").monthlyTokensUsed, 0);
    assert.strictEqual(store.get("usage/voice_fail").reservedTokens, 0);
  });

  await test("Voice session with zero balance -> returns 429 WITHOUT calling token creator", async () => {
    store.set("usage/voice_broke", {
      creditMonth: month,
      monthlyTokensUsed: 300_000,
      reservedTokens: 0,
      prepaidCreditsUsd: 0,
      signupBonusGranted: true,
    });
    let called = false;
    const req = { method: "POST", headers: { authorization: "Bearer voice_broke" }, body: {} };
    const res = makeMockRes();
    await voiceHandler(req, res, {
      customTokenCreator: async () => {
        called = true;
        return { token: "should_not_happen" };
      },
    });
    assert.strictEqual(res.statusCode, 429);
    assert.strictEqual(called, false);
  });

  await test("Module syntax load check for all updated AI handlers", async () => {
    require("./server/groq-proxy");
    require("./server/tutor");
    require("./server/workspace/studio");
    require("./server/workspace/collab");
    require("./server/workspace/chat");
    require("./server/jarvis/orchestrator");
    assert.ok(true);
  });

  console.log(`\nReservation & Route Tests: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
