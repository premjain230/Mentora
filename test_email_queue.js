/**
 * Learning Allied — Smart Email Notification Queue & 10-Min Cooldown Tests
 * Tests Scenarios A through G with an atomic in-memory Firestore mock.
 */

const assert = require("assert");
const {
  DEFAULT_COOLDOWN_MS,
  enqueueNotificationEvent,
  flushRecipientDigest,
} = require("./server/workspace/notification-queue");

function createMockDb(initialUsers = {}) {
  const store = new Map();
  for (const [uid, data] of Object.entries(initialUsers)) {
    store.set(`users/${uid}`, { ...data });
  }

  function makeSnap(path) {
    const data = store.get(path);
    return {
      id: path.split("/").pop(),
      exists: data !== undefined,
      data: () => (data ? { ...data } : undefined),
      ref: makeDocRef(path),
    };
  }

  function makeDocRef(path) {
    return {
      path,
      id: path.split("/").pop(),
      async get() {
        return makeSnap(path);
      },
      async set(val, opts = {}) {
        const prev = opts.merge ? store.get(path) || {} : {};
        store.set(path, { ...prev, ...val });
      },
      async update(val) {
        const prev = store.get(path) || {};
        store.set(path, { ...prev, ...val });
      },
      collection(sub) {
        return makeColRef(`${path}/${sub}`);
      },
    };
  }

  function makeColRef(prefix) {
    const filters = [];
    const colApi = {
      doc(id) {
        return makeDocRef(`${prefix}/${id}`);
      },
      where(field, op, val) {
        filters.push({ field, op, val });
        return colApi;
      },
      limit() {
        return colApi;
      },
      async get() {
        const docs = [];
        for (const [k, v] of store.entries()) {
          if (!k.startsWith(`${prefix}/`)) continue;
          const rest = k.slice(prefix.length + 1);
          if (rest.includes("/")) continue;
          let match = true;
          for (const f of filters) {
            if (f.op === "==" && v[f.field] !== f.val) match = false;
            if (f.op === ">" && !(v[f.field] > f.val)) match = false;
          }
          if (match) docs.push(makeSnap(k));
        }
        return { empty: docs.length === 0, size: docs.length, docs };
      },
    };
    return colApi;
  }

  let txChain = Promise.resolve();

  return {
    store,
    collection(name) {
      return makeColRef(name);
    },
    async runTransaction(fn) {
      const run = txChain.then(async () => {
        const tx = {
          async get(ref) {
            return makeSnap(ref.path);
          },
          set(ref, val, opts = {}) {
            const prev = opts.merge ? store.get(ref.path) || {} : {};
            store.set(ref.path, { ...prev, ...val });
          },
          update(ref, val) {
            const prev = store.get(ref.path) || {};
            store.set(ref.path, { ...prev, ...val });
          },
        };
        return fn(tx);
      });
      txChain = run.catch(() => {});
      return run;
    },
    batch() {
      const ops = [];
      return {
        update(ref, val) {
          ops.push(() => {
            const prev = store.get(ref.path) || {};
            store.set(ref.path, { ...prev, ...val });
          });
        },
        async commit() {
          ops.forEach((op) => op());
        },
      };
    },
  };
}

const mockTs = () => new Date().toISOString();

async function runTests() {
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✓ ${name}`);
      passed += 1;
    } catch (err) {
      console.error(`  ✗ ${name}: ${err.message}`);
      failed += 1;
    }
  }

  console.log("\n============================================================");
  console.log("Learning Allied — Smart Email Queue & Cooldown Tests");
  console.log("============================================================\n");

  const USERS = {
    aarav: { email: "aarav@example.com", displayName: "Aarav" },
    ankit: { email: "ankit@example.com", displayName: "Ankit" },
    optedOut: {
      email: "quiet@example.com",
      displayName: "Quiet",
      emailPreferences: { newMessages: false },
    },
  };

  await test("Scenario A: 10 messages from Prem to Aarav within 10m -> 1 initial + 1 combined digest", async () => {
    const db = createMockDb(USERS);
    const sent = [];
    const sendEmail = async (p) => {
      sent.push(p);
      return { sent: true };
    };
    const t0 = 1_700_000_000_000;

    for (let i = 0; i < 10; i++) {
      await enqueueNotificationEvent(
        "aarav",
        {
          category: "direct_message",
          senderUid: "prem",
          senderName: "Prem",
          summary: "Sent a message",
          href: "/messages",
          dedupeKey: `dm_a_${i}`,
        },
        { db, serverTimestamp: mockTs, nowMs: t0 + i * 30_000, sendEmail }
      );
    }

    assert.strictEqual(sent.length, 1, "Only 1 immediate email should be sent during cooldown");
    const flushRes = await flushRecipientDigest("aarav", {
      db,
      serverTimestamp: mockTs,
      nowMs: t0 + DEFAULT_COOLDOWN_MS + 1000,
      sendEmail,
    });
    assert.strictEqual(flushRes.flushed, true);
    assert.strictEqual(sent.length, 2, "Should send 1 combined digest after 10-min cooldown");
    assert.ok(sent[1].subject.includes("9 new messages"), `Unexpected subject: ${sent[1].subject}`);
    assert.ok(!sent[1].htmlContent.includes("secret body"), "Must not expose private message content");
  });

  await test("Scenario B: Multiple senders (Prem, Rahul, Ankit) -> 1 combined email grouped by sender", async () => {
    const db = createMockDb(USERS);
    const sent = [];
    const sendEmail = async (p) => {
      sent.push(p);
      return { sent: true };
    };
    const t0 = 1_700_000_000_000;

    // Trigger cooldown
    await enqueueNotificationEvent(
      "aarav",
      { category: "direct_message", senderUid: "prem", senderName: "Prem", dedupeKey: "b_0" },
      { db, serverTimestamp: mockTs, nowMs: t0, sendEmail }
    );
    // Queue 2 from Prem, 2 from Rahul, 1 from Ankit
    const senders = [
      ["prem", "Prem"],
      ["prem", "Prem"],
      ["rahul", "Rahul"],
      ["rahul", "Rahul"],
      ["ankit", "Ankit"],
    ];
    for (let i = 0; i < senders.length; i++) {
      await enqueueNotificationEvent(
        "aarav",
        { category: "direct_message", senderUid: senders[i][0], senderName: senders[i][1], dedupeKey: `b_${i + 1}` },
        { db, serverTimestamp: mockTs, nowMs: t0 + (i + 1) * 10_000, sendEmail }
      );
    }

    await flushRecipientDigest("aarav", { db, serverTimestamp: mockTs, nowMs: t0 + DEFAULT_COOLDOWN_MS + 1000, sendEmail });
    assert.strictEqual(sent.length, 2);
    assert.ok(sent[1].textContent.includes("Prem sent you 2 message(s)."));
    assert.ok(sent[1].textContent.includes("Rahul sent you 2 message(s)."));
    assert.ok(sent[1].textContent.includes("Ankit sent you 1 message(s)."));
  });

  await test("Scenario C: Batched friend requests & dedupe for unchanged pending request", async () => {
    const db = createMockDb(USERS);
    const sent = [];
    const sendEmail = async (p) => {
      sent.push(p);
      return { sent: true };
    };
    const t0 = 1_700_000_000_000;

    await enqueueNotificationEvent(
      "aarav",
      { category: "friend_request", senderUid: "prem", senderName: "Prem", dedupeKey: "freq_1" },
      { db, serverTimestamp: mockTs, nowMs: t0, sendEmail }
    );
    // Duplicate same pending request -> must be ignored
    const dup = await enqueueNotificationEvent(
      "aarav",
      { category: "friend_request", senderUid: "prem", senderName: "Prem", dedupeKey: "freq_1" },
      { db, serverTimestamp: mockTs, nowMs: t0 + 5000, sendEmail }
    );
    assert.strictEqual(dup.reason, "duplicate_event");

    await enqueueNotificationEvent(
      "aarav",
      { category: "friend_request", senderUid: "rahul", senderName: "Rahul", dedupeKey: "freq_2" },
      { db, serverTimestamp: mockTs, nowMs: t0 + 10_000, sendEmail }
    );
    await enqueueNotificationEvent(
      "aarav",
      { category: "friend_request", senderUid: "ankit", senderName: "Ankit", dedupeKey: "freq_3" },
      { db, serverTimestamp: mockTs, nowMs: t0 + 20_000, sendEmail }
    );

    await flushRecipientDigest("aarav", { db, serverTimestamp: mockTs, nowMs: t0 + DEFAULT_COOLDOWN_MS + 1000, sendEmail });
    assert.strictEqual(sent.length, 2);
    assert.ok(sent[1].subject.includes("2 new friend requests"));
  });

  await test("Scenario D: Independent per-recipient cooldowns (Aarav vs Ankit)", async () => {
    const db = createMockDb(USERS);
    const sent = [];
    const sendEmail = async (p) => {
      sent.push(p);
      return { sent: true };
    };
    const t0 = 1_700_000_000_000;

    const r1 = await enqueueNotificationEvent(
      "aarav",
      { category: "direct_message", senderUid: "prem", senderName: "Prem", dedupeKey: "d_1" },
      { db, serverTimestamp: mockTs, nowMs: t0, sendEmail }
    );
    const r2 = await enqueueNotificationEvent(
      "ankit",
      { category: "direct_message", senderUid: "rahul", senderName: "Rahul", dedupeKey: "d_2" },
      { db, serverTimestamp: mockTs, nowMs: t0 + 5000, sendEmail }
    );
    assert.strictEqual(r1.sentImmediate, true);
    assert.strictEqual(r2.sentImmediate, true);
    assert.strictEqual(sent.length, 2);
  });

  await test("Scenario E: Provider failure preserves queued events for safe retry", async () => {
    const db = createMockDb(USERS);
    let shouldFail = true;
    const sent = [];
    const sendEmail = async (p) => {
      if (shouldFail) return { sent: false, reason: "provider_http_502" };
      sent.push(p);
      return { sent: true };
    };
    const t0 = 1_700_000_000_000;

    const res = await enqueueNotificationEvent(
      "aarav",
      { category: "direct_message", senderUid: "prem", senderName: "Prem", dedupeKey: "e_1" },
      { db, serverTimestamp: mockTs, nowMs: t0, sendEmail }
    );
    assert.strictEqual(res.retryScheduled, true);
    assert.strictEqual(sent.length, 0);

    // Retry succeeds 70s later
    shouldFail = false;
    const flushRes = await flushRecipientDigest("aarav", { db, serverTimestamp: mockTs, nowMs: t0 + 70_000, sendEmail });
    assert.strictEqual(flushRes.flushed, true);
    assert.strictEqual(sent.length, 1);
  });

  await test("Scenario F: Opted-out recipient receives 0 message emails", async () => {
    const db = createMockDb(USERS);
    const sent = [];
    const sendEmail = async (p) => {
      sent.push(p);
      return { sent: true };
    };
    const res = await enqueueNotificationEvent(
      "optedOut",
      { category: "direct_message", senderUid: "prem", senderName: "Prem", dedupeKey: "f_1" },
      { db, serverTimestamp: mockTs, nowMs: 1_700_000_000_000, sendEmail }
    );
    assert.strictEqual(res.reason, "opted_out");
    assert.strictEqual(sent.length, 0);
  });

  await test("Scenario G: Concurrent digest flush lock prevents duplicate digest emails", async () => {
    const db = createMockDb(USERS);
    const sent = [];
    const sendEmail = async (p) => {
      sent.push(p);
      return { sent: true };
    };
    const t0 = 1_700_000_000_000;

    await enqueueNotificationEvent(
      "aarav",
      { category: "direct_message", senderUid: "prem", senderName: "Prem", dedupeKey: "g_1" },
      { db, serverTimestamp: mockTs, nowMs: t0, sendEmail }
    );
    await enqueueNotificationEvent(
      "aarav",
      { category: "direct_message", senderUid: "prem", senderName: "Prem", dedupeKey: "g_2" },
      { db, serverTimestamp: mockTs, nowMs: t0 + 5000, sendEmail }
    );

    const [f1, f2] = await Promise.all([
      flushRecipientDigest("aarav", { db, serverTimestamp: mockTs, nowMs: t0 + DEFAULT_COOLDOWN_MS + 1000, sendEmail }),
      flushRecipientDigest("aarav", { db, serverTimestamp: mockTs, nowMs: t0 + DEFAULT_COOLDOWN_MS + 1000, sendEmail }),
    ]);

    const flushedCount = [f1, f2].filter((r) => r.flushed).length;
    assert.strictEqual(flushedCount, 1, "Only one concurrent worker should flush the digest");
    assert.strictEqual(sent.length, 2);
  });

  console.log("\n============================================================");
  console.log(`Test Results: ${passed} passed, ${failed} failed`);
  console.log("============================================================\n");
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
