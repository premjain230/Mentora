/**
 * Learning Allied — Voice Session Settlement & Automatic Recovery Tests
 *
 * Tests server/voice-session-settle.js against an in-memory transactional mock:
 *   - Completed, interrupted, failed, duplicate, expired sessions
 *   - Forged client token counts ignored (server calculates elapsed usage)
 *   - Cross-user / unauthorized reservation IDs rejected
 *   - Non-voice reservation rejected
 *   - Missing auth rejected (401)
 *   - Automatic expired-reservation recovery in getOrGrantDailyCredits
 *
 * Run: node test_voice_settlement.js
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
      if (!clean || clean === "invalid") throw new Error("Invalid token");
      return { uid: clean };
    },
  },
};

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

const { reserveCredits, getOrGrantDailyCredits } = require("./server/_credits");
const settleHandler = require("./server/voice-session-settle");
const { VOICE_TOKENS_PER_SECOND } = settleHandler;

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

  console.log("\n[1] Voice Session Settlement Security & Lifecycle");

  await test("Missing auth returns 401", async () => {
    const res = makeMockRes();
    await settleHandler({ method: "POST", headers: {}, body: { reservationId: "voice_123456" } }, res);
    assert.strictEqual(res.statusCode, 401);
  });

  await test("Completed session settles server elapsed tokens & ignores forged client count", async () => {
    store.set("usage/alice", { creditMonth: month, monthlyTokensUsed: 0, reservedTokens: 0, prepaidCreditsUsd: 0, signupBonusGranted: true });
    await reserveCredits("alice", { uid: "alice" }, { estimatedTokens: 10_000, requestId: "voice_ok_1", source: "voice-session", ttlMs: 30 * 60 * 1000 });
    // Simulate 100 seconds elapsed on server
    const entry = store.get("usage/alice/ledger/voice_ok_1");
    store.set("usage/alice/ledger/voice_ok_1", { ...entry, createdAtMs: Date.now() - 100_000 });

    const res = makeMockRes();
    await settleHandler({
      method: "POST",
      headers: { authorization: "Bearer alice" },
      body: { reservationId: "voice_ok_1", reason: "completed", actualTokens: 1 }, // forged client count!
    }, res);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.status, "recorded");
    assert.ok(res.body.settledTokens >= 99 * VOICE_TOKENS_PER_SECOND && res.body.settledTokens <= 102 * VOICE_TOKENS_PER_SECOND);
    assert.strictEqual(store.get("usage/alice").reservedTokens, 0);
  });

  await test("Duplicate end request is idempotent (alreadySettled: true)", async () => {
    const before = store.get("usage/alice").monthlyTokensUsed;
    const res = makeMockRes();
    await settleHandler({
      method: "POST",
      headers: { authorization: "Bearer alice" },
      body: { reservationId: "voice_ok_1", reason: "completed" },
    }, res);
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.alreadySettled, true);
    assert.strictEqual(store.get("usage/alice").monthlyTokensUsed, before);
  });

  await test("Failed voice session releases full reservation (0 tokens charged)", async () => {
    store.set("usage/bob", { creditMonth: month, monthlyTokensUsed: 0, reservedTokens: 0, prepaidCreditsUsd: 0, signupBonusGranted: true });
    await reserveCredits("bob", { uid: "bob" }, { estimatedTokens: 10_000, requestId: "voice_fail_1", source: "voice-session", ttlMs: 30 * 60 * 1000 });

    const res = makeMockRes();
    await settleHandler({
      method: "POST",
      headers: { authorization: "Bearer bob" },
      body: { reservationId: "voice_fail_1", reason: "failed" },
    }, res);
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.status, "released");
    assert.strictEqual(res.body.settledTokens, 0);
    assert.strictEqual(store.get("usage/bob").reservedTokens, 0);
    assert.strictEqual(store.get("usage/bob").monthlyTokensUsed, 0);
  });

  await test("Interrupted voice session settles elapsed usage & releases unused reserve", async () => {
    await reserveCredits("bob", { uid: "bob" }, { estimatedTokens: 10_000, requestId: "voice_int_1", source: "voice-session", ttlMs: 30 * 60 * 1000 });
    const entry = store.get("usage/bob/ledger/voice_int_1");
    store.set("usage/bob/ledger/voice_int_1", { ...entry, createdAtMs: Date.now() - 20_000 });

    const res = makeMockRes();
    await settleHandler({
      method: "POST",
      headers: { authorization: "Bearer bob" },
      body: { reservationId: "voice_int_1", reason: "interrupted" },
    }, res);
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.status, "recorded");
    assert.ok(res.body.settledTokens >= 19 * VOICE_TOKENS_PER_SECOND && res.body.settledTokens <= 22 * VOICE_TOKENS_PER_SECOND);
    assert.strictEqual(store.get("usage/bob").reservedTokens, 0);
  });

  await test("Expired voice reservation is released cleanly (0 charged)", async () => {
    await reserveCredits("bob", { uid: "bob" }, { estimatedTokens: 10_000, requestId: "voice_exp_1", source: "voice-session", ttlMs: 60_000 });
    const entry = store.get("usage/bob/ledger/voice_exp_1");
    store.set("usage/bob/ledger/voice_exp_1", { ...entry, expiresAtMs: Date.now() - 10_000 });

    const before = store.get("usage/bob").monthlyTokensUsed;
    const res = makeMockRes();
    await settleHandler({
      method: "POST",
      headers: { authorization: "Bearer bob" },
      body: { reservationId: "voice_exp_1", reason: "completed" },
    }, res);
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.status, "released");
    assert.strictEqual(res.body.settledTokens, 0);
    assert.strictEqual(store.get("usage/bob").monthlyTokensUsed, before);
  });

  await test("Cross-user reservation settlement is rejected (404)", async () => {
    const res = makeMockRes();
    await settleHandler({
      method: "POST",
      headers: { authorization: "Bearer bob" },
      body: { reservationId: "voice_ok_1", reason: "completed" },
    }, res);
    assert.strictEqual(res.statusCode, 404);
  });

  await test("Non-voice reservation ID is rejected (400)", async () => {
    const res = makeMockRes();
    await settleHandler({
      method: "POST",
      headers: { authorization: "Bearer alice" },
      body: { reservationId: "jarvis_123456", reason: "completed" },
    }, res);
    assert.strictEqual(res.statusCode, 400);
  });

  console.log("\n[2] Automatic Expired Reservation Recovery on Balance Read");

  await test("getOrGrantDailyCredits auto-releases expired reservations & preserves active ones", async () => {
    store.set("usage/auto_u", { creditMonth: month, monthlyTokensUsed: 0, reservedTokens: 0, prepaidCreditsUsd: 0, signupBonusGranted: true });
    await reserveCredits("auto_u", { uid: "auto_u" }, { estimatedTokens: 2500, requestId: "voice_abandoned", source: "voice-session", ttlMs: 60_000 });
    await reserveCredits("auto_u", { uid: "auto_u" }, { estimatedTokens: 3500, requestId: "voice_live", source: "voice-session", ttlMs: 600_000 });
    const oldEntry = store.get("usage/auto_u/ledger/voice_abandoned");
    store.set("usage/auto_u/ledger/voice_abandoned", { ...oldEntry, expiresAtMs: Date.now() - 5000 });

    const credits = await getOrGrantDailyCredits("auto_u", { uid: "auto_u" });
    assert.strictEqual(store.get("usage/auto_u").reservedTokens, 3500);
    assert.strictEqual(store.get("usage/auto_u/ledger/voice_abandoned").status, "released");
    assert.strictEqual(store.get("usage/auto_u/ledger/voice_live").status, "reserved");
    assert.strictEqual(credits.remainingTokens, 300_000 - 3500);
  });

  console.log(`\nVoice Settlement & Recovery Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
