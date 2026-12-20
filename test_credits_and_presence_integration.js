/**
 * Learning Allied — End-to-End Integration Tests (Credits, Refunds, Concurrency, Two-Account Presence)
 *
 * Uses an isolated in-memory transactional Firestore mock so ZERO production data
 * is touched and real credit/presence modules execute every branch.
 *
 * Run: node test_credits_and_presence_integration.js
 */

const assert = require("assert");

// Build an in-memory Firestore mock supporting runTransaction, doc, collection, getAll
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

function makeFakeDb() {
  return {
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
    async getAll(...refs) {
      return Promise.all(refs.map((r) => r.get()));
    },
    async runTransaction(fn) {
      // Serialize transactions atomically just like Firestore optimistic concurrency
      let release;
      const prev = txLock;
      txLock = new Promise((r) => {
        release = r;
      });
      await prev;
      try {
        const tx = {
          get: (ref) => ref.get(),
          set: (ref, data, opts) => ref.set(data, opts),
          update: (ref, data) => ref.update(data),
        };
        return await fn(tx);
      } finally {
        release();
      }
    },
  };
}

const fakeDb = makeFakeDb();

// Stub server/_admin and server/workspace/common before requiring target modules
const adminPath = require.resolve("./server/_admin");
require.cache[adminPath] = {
  id: adminPath,
  filename: adminPath,
  loaded: true,
  exports: {
    firestore: () => fakeDb,
    getVerifiedEntitlement: async (uid) => ({
      plan: uid === "pro_user" ? "pro" : "free",
      bonusChats: 0,
    }),
  },
};

const commonPath = require.resolve("./server/workspace/common");
require.cache[commonPath] = {
  id: commonPath,
  filename: commonPath,
  loaded: true,
  exports: {
    firestore: () => fakeDb,
    clipInline: (s, max = 120) => String(s || "").slice(0, max),
  },
};

const {
  getOrGrantDailyCredits,
  checkCreditBalance,
  checkAndRecordTokenUsage,
  refundTokenUsage,
  getUsageHistory,
  estimateTokensFromText,
  estimateTokensFromMessages,
} = require("./server/_credits");

const {
  PRESENCE_TTL_MS,
  recordPresenceHeartbeat,
  clearPresenceSession,
  getPresenceMap,
} = require("./server/workspace/presence");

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
  console.log("\n[1] Credits Accounting, Idempotency, Refunds & Concurrency");

  await test("Initial grant gives Free plan $3.00 monthly + $3.00 signup bonus ($6.00 total)", async () => {
    const c = await getOrGrantDailyCredits("alice", { uid: "alice" });
    assert.strictEqual(c.plan, "free");
    assert.strictEqual(c.monthlyCreditsUsd, 3);
    assert.strictEqual(c.prepaidCreditsUsd, 3);
    assert.strictEqual(c.totalRemainingUsd, 6);
    assert.strictEqual(c.remainingCreditsUsd, 6);
  });

  await test("Normal deduction reduces balance and writes ledger entry", async () => {
    const r = await checkAndRecordTokenUsage("alice", { uid: "alice" }, {
      tokens: 50_000,
      requestId: "req_chat_1",
      source: "jarvis:gemini",
    });
    assert.strictEqual(r.allowed, true);
    assert.strictEqual(r.duplicate, false);
    assert.strictEqual(r.remainingCreditsUsd, 5.5);

    const history = await getUsageHistory("alice", 10);
    assert.strictEqual(history.length, 1);
    assert.strictEqual(history[0].requestId, "req_chat_1");
    assert.strictEqual(history[0].tokens, 50_000);
    assert.strictEqual(history[0].status, "recorded");
  });

  await test("Duplicate requestId is idempotent and NEVER double-deducts", async () => {
    const r = await checkAndRecordTokenUsage("alice", { uid: "alice" }, {
      tokens: 50_000,
      requestId: "req_chat_1",
      source: "jarvis:groq",
    });
    assert.strictEqual(r.duplicate, true);
    const c = await getOrGrantDailyCredits("alice", { uid: "alice" });
    assert.strictEqual(c.tokensUsed, 50_000);
    assert.strictEqual(c.totalRemainingUsd, 5.5);
  });

  await test("Refund restores tokens once and ignores duplicate refund calls", async () => {
    const first = await refundTokenUsage("alice", "req_chat_1", "upstream_error");
    assert.strictEqual(first.refunded, true);
    const second = await refundTokenUsage("alice", "req_chat_1", "upstream_error");
    assert.strictEqual(second.refunded, false);

    const c = await getOrGrantDailyCredits("alice", { uid: "alice" });
    assert.strictEqual(c.tokensUsed, 0);
    assert.strictEqual(c.totalRemainingUsd, 6);

    const history = await getUsageHistory("alice", 10);
    assert.strictEqual(history[0].status, "refunded");
  });

  await test("10 concurrent deductions produce exact atomic balance", async () => {
    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        checkAndRecordTokenUsage("alice", { uid: "alice" }, {
          tokens: 10_000,
          requestId: `req_conc_${i}`,
          source: "groq-proxy:gemini",
        })
      )
    );
    const c = await getOrGrantDailyCredits("alice", { uid: "alice" });
    assert.strictEqual(c.tokensUsed, 100_000);
    assert.strictEqual(c.totalRemainingUsd, 5);
  });

  await test("Insufficient balance blocks requests with 429 before provider call", async () => {
    store.set("usage/broke", {
      creditMonth: new Date().toISOString().slice(0, 7),
      monthlyTokensUsed: 300_000,
      prepaidCreditsUsd: 0,
      promoBonusTokens: 0,
      signupBonusGranted: true,
    });
    const gate = await checkCreditBalance("broke", { uid: "broke" });
    assert.strictEqual(gate.allowed, false);
    assert.strictEqual(gate.status, 429);
    const debit = await checkAndRecordTokenUsage("broke", { uid: "broke" }, {
      tokens: 1000,
      requestId: "req_broke_1",
      source: "tutor",
    });
    assert.strictEqual(debit.allowed, false);
    assert.strictEqual(debit.status, 429);
  });

  await test("Token estimators produce safe positive counts", async () => {
    assert.ok(estimateTokensFromText("hello world") > 0);
    assert.ok(estimateTokensFromMessages([{ role: "user", content: "Explain gravity" }], "Gravity attracts mass.") > 5);
  });

  console.log("\n[2] Two-Account Presence, Multi-Tab, Disconnect & Privacy");

  await test("Account A online with Tab 1 -> visible as online", async () => {
    await recordPresenceHeartbeat("user_a", "tab_a_001");
    const map = await getPresenceMap(["user_a", "user_b"], {
      user_a: { showOnlineStatus: true, showLastActive: true },
      user_b: { showOnlineStatus: true, showLastActive: true },
    });
    assert.strictEqual(map.user_a.isOnline, true);
    assert.strictEqual(map.user_a.presenceStatus, "online");
    assert.strictEqual(map.user_b.isOnline, false);
    assert.strictEqual(map.user_b.presenceStatus, "offline");
  });

  await test("Two tabs for Account A: closing Tab 1 keeps Account A online via Tab 2", async () => {
    await recordPresenceHeartbeat("user_a", "tab_a_002");
    await clearPresenceSession("user_a", "tab_a_001");
    const map = await getPresenceMap(["user_a"], { user_a: { showOnlineStatus: true, showLastActive: true } });
    assert.strictEqual(map.user_a.isOnline, true);
  });

  await test("Closing final tab for Account A marks Account A offline", async () => {
    await clearPresenceSession("user_a", "tab_a_002");
    const map = await getPresenceMap(["user_a"], { user_a: { showOnlineStatus: true, showLastActive: true } });
    assert.strictEqual(map.user_a.isOnline, false);
    assert.strictEqual(map.user_a.presenceStatus, "offline");
  });

  await test("Stale session beyond 2-minute TTL expires to offline", async () => {
    const oldTs = Date.now() - PRESENCE_TTL_MS - 10_000;
    store.set("userPresence/user_c", {
      uid: "user_c",
      sessions: { tab_c_stale: oldTs },
      lastActiveMs: oldTs,
      lastActiveAt: new Date(oldTs).toISOString(),
    });
    const map = await getPresenceMap(["user_c"], { user_c: { showOnlineStatus: true, showLastActive: true } });
    assert.strictEqual(map.user_c.isOnline, false);
    assert.strictEqual(map.user_c.presenceStatus, "offline");
  });

  await test("Account B with showOnlineStatus=false stays hidden even with fresh heartbeat", async () => {
    await recordPresenceHeartbeat("user_b", "tab_b_001");
    const map = await getPresenceMap(["user_b"], {
      user_b: { showOnlineStatus: false, showLastActive: false },
    });
    assert.strictEqual(map.user_b.isOnline, false);
    assert.strictEqual(map.user_b.presenceStatus, "hidden");
    assert.strictEqual(map.user_b.lastActiveAt, null);
  });

  await test("Invalid / oversized sessionId is rejected by heartbeat", async () => {
    const r = await recordPresenceHeartbeat("user_a", "x".repeat(120));
    assert.strictEqual(r.ok, false);
  });

  console.log(`\nIntegration Test Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
