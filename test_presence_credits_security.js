/**
 * Learning Allied — Firebase Emulator Security Audit Tests
 * Covers: userPresence/{uid}, usage/{uid}, usage/{uid}/ledger/{entryId},
 *         users/{uid} credit-field spoofing, and backend presence/privacy logic.
 *
 * Run with:
 *   npx firebase-tools emulators:exec --only firestore --project demo-learning-allied "node test_presence_credits_security.js"
 *
 * SAFE: Emulator only. Zero production access, zero emails, zero writes outside emulator.
 */

const fs = require("fs");
const path = require("path");
const assert = require("assert");
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
} = require("firebase/firestore");

const {
  PRESENCE_TTL_MS,
  sanitizeSessionId,
  resolvePresenceFromDoc,
} = require("./server/workspace/presence");

const PROJECT_ID = "demo-learning-allied";
const HOST = "127.0.0.1";
const PORT = 8080;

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
  const testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: HOST,
      port: PORT,
      rules: fs.readFileSync(path.join(__dirname, "firestore.rules"), "utf8"),
    },
  });

  try {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "users/alice"), {
        uid: "alice",
        displayName: "Alice",
        email: "alice@example.com",
        plan: "free",
        privacy: { showOnlineStatus: true, showLastActive: true },
      });
      await setDoc(doc(db, "users/bob"), {
        uid: "bob",
        displayName: "Bob",
        email: "bob@example.com",
        plan: "free",
        privacy: { showOnlineStatus: false, showLastActive: false },
      });
      await setDoc(doc(db, "users/charlie"), {
        uid: "charlie",
        displayName: "Charlie",
        email: "charlie@example.com",
        plan: "free",
      });
      await setDoc(doc(db, "userPresence/alice"), {
        uid: "alice",
        sessions: { tab_alice_1: Date.now() },
        lastActiveMs: Date.now(),
        lastActiveAt: new Date().toISOString(),
      });
      await setDoc(doc(db, "userPresence/bob"), {
        uid: "bob",
        sessions: { tab_bob_1: Date.now() },
        lastActiveMs: Date.now(),
        lastActiveAt: new Date().toISOString(),
      });
      await setDoc(doc(db, "usage/alice"), {
        creditMonth: "2026-12",
        monthlyTokensUsed: 15000,
        prepaidCreditsUsd: 3.0,
        signupBonusGranted: true,
        signupBonusTokens: 300000,
      });
      await setDoc(doc(db, "usage/alice/ledger/req_1001"), {
        requestId: "req_1001",
        type: "debit",
        status: "recorded",
        source: "jarvis",
        month: "2026-12",
        tokens: 15000,
        usdDelta: -0.15,
        remainingCreditsUsd: 5.85,
        createdAt: new Date().toISOString(),
      });
    });

    const unauthDb = testEnv.unauthenticatedContext().firestore();
    const aliceDb = testEnv.authenticatedContext("alice", { email: "alice@example.com", email_verified: true }).firestore();
    const bobDb = testEnv.authenticatedContext("bob", { email: "bob@example.com", email_verified: true }).firestore();
    const charlieDb = testEnv.authenticatedContext("charlie", { email: "charlie@example.com", email_verified: true }).firestore();

    console.log("\n[1] userPresence/{uid} Security (Server-Authoritative Only)");
    await test("Unauthenticated cannot read userPresence/alice", () =>
      assertFails(getDoc(doc(unauthDb, "userPresence/alice")))
    );
    await test("Unauthenticated cannot write userPresence/alice", () =>
      assertFails(setDoc(doc(unauthDb, "userPresence/alice"), { uid: "alice", sessions: { fake: Date.now() } }))
    );
    await test("Owner cannot directly read userPresence/alice (server-only)", () =>
      assertFails(getDoc(doc(aliceDb, "userPresence/alice")))
    );
    await test("Owner cannot directly write/forge heartbeat in userPresence/alice", () =>
      assertFails(setDoc(doc(aliceDb, "userPresence/alice"), { uid: "alice", sessions: { forged_1: Date.now() } }))
    );
    await test("Owner cannot update userPresence/alice", () =>
      assertFails(updateDoc(doc(aliceDb, "userPresence/alice"), { lastActiveMs: Date.now() + 999999 }))
    );
    await test("Owner cannot delete userPresence/alice", () =>
      assertFails(deleteDoc(doc(aliceDb, "userPresence/alice")))
    );
    await test("Other user (bob) cannot read alice's userPresence directly", () =>
      assertFails(getDoc(doc(bobDb, "userPresence/alice")))
    );
    await test("Other user (charlie) cannot impersonate/write alice's userPresence", () =>
      assertFails(setDoc(doc(charlieDb, "userPresence/alice"), { uid: "alice", sessions: { spoof: Date.now() } }))
    );

    console.log("\n[2] usage/{uid} & usage/{uid}/ledger/{entryId} Security");
    await test("Owner CAN read own usage/alice", () =>
      assertSucceeds(getDoc(doc(aliceDb, "usage/alice")))
    );
    await test("Owner CAN read own usage/alice/ledger/req_1001", () =>
      assertSucceeds(getDoc(doc(aliceDb, "usage/alice/ledger/req_1001")))
    );
    await test("Unauthenticated cannot read usage/alice", () =>
      assertFails(getDoc(doc(unauthDb, "usage/alice")))
    );
    await test("Unauthenticated cannot read usage/alice/ledger/req_1001", () =>
      assertFails(getDoc(doc(unauthDb, "usage/alice/ledger/req_1001")))
    );
    await test("Other user (bob) cannot read usage/alice", () =>
      assertFails(getDoc(doc(bobDb, "usage/alice")))
    );
    await test("Other user (bob) cannot read usage/alice/ledger/req_1001", () =>
      assertFails(getDoc(doc(bobDb, "usage/alice/ledger/req_1001")))
    );
    await test("Owner cannot tamper with usage/alice balance", () =>
      assertFails(updateDoc(doc(aliceDb, "usage/alice"), { prepaidCreditsUsd: 9999, monthlyTokensUsed: 0 }))
    );
    await test("Owner cannot delete usage/alice to reset limits", () =>
      assertFails(deleteDoc(doc(aliceDb, "usage/alice")))
    );
    await test("Owner cannot forge a new ledger entry", () =>
      assertFails(
        setDoc(doc(aliceDb, "usage/alice/ledger/forged_999"), {
          requestId: "forged_999",
          type: "debit",
          status: "refunded",
          tokens: 0,
        })
      )
    );
    await test("Owner cannot alter existing ledger entry to refunded", () =>
      assertFails(updateDoc(doc(aliceDb, "usage/alice/ledger/req_1001"), { status: "refunded" }))
    );
    await test("Owner cannot delete existing ledger entry", () =>
      assertFails(deleteDoc(doc(aliceDb, "usage/alice/ledger/req_1001")))
    );
    await test("Other user (bob) cannot forge ledger entry in alice's account", () =>
      assertFails(setDoc(doc(bobDb, "usage/alice/ledger/bob_attack"), { tokens: -99999 }))
    );

    console.log("\n[3] users/{uid} Credit Field Spoofing Prevention (create + update)");
    const spoofedFields = [
      ["prepaidCreditsUsd", 500],
      ["promoBonusTokens", 1000000],
      ["signupBonusGranted", false],
      ["signupBonusTokens", 999999],
      ["monthlyTokensUsed", 0],
      ["creditMonth", "2099-01"],
      ["lastCreditGrantMonth", "2099-01"],
      ["bonusChats", 500],
    ];
    for (const [field, value] of spoofedFields) {
      await test(`Owner cannot update users/alice with spoofed ${field}`, () =>
        assertFails(updateDoc(doc(aliceDb, "users/alice"), { [field]: value }))
      );
      await test(`New user cannot create users/dave with spoofed ${field}`, () => {
        const daveDb = testEnv.authenticatedContext("dave", { email: "dave@example.com", email_verified: true }).firestore();
        return assertFails(
          setDoc(doc(daveDb, "users/dave"), {
            uid: "dave",
            displayName: "Dave",
            email: "dave@example.com",
            [field]: value,
          })
        );
      });
    }
    await test("Owner CAN still update benign profile field (headline)", () =>
      assertSucceeds(updateDoc(doc(aliceDb, "users/alice"), { headline: "Building with Learning Allied" }))
    );

    console.log("\n[4] Presence Logic & Privacy Verification");
    await test("sanitizeSessionId accepts valid session id", () => {
      assert.strictEqual(sanitizeSessionId("tab_abc123_xyz"), "tab_abc123_xyz");
    });
    await test("sanitizeSessionId rejects malicious / invalid session ids", () => {
      assert.strictEqual(sanitizeSessionId(""), null);
      assert.strictEqual(sanitizeSessionId("a/b/c"), null);
      assert.strictEqual(sanitizeSessionId("short"), null);
      assert.strictEqual(sanitizeSessionId("bad id with spaces"), null);
      assert.strictEqual(sanitizeSessionId("x".repeat(120)), null);
    });
    await test("Stale session beyond TTL evaluates offline", () => {
      const now = Date.now();
      const res = resolvePresenceFromDoc(
        { sessions: { old_tab: now - PRESENCE_TTL_MS - 1000 }, lastActiveMs: now - PRESENCE_TTL_MS - 1000 },
        { showOnlineStatus: true, showLastActive: true },
        now
      );
      assert.strictEqual(res.isOnline, false);
      assert.strictEqual(res.presenceStatus, "offline");
    });
    await test("Privacy showOnlineStatus=false forces hidden even with fresh heartbeat", () => {
      const now = Date.now();
      const res = resolvePresenceFromDoc(
        { sessions: { tab_1: now - 1000 }, lastActiveMs: now - 1000 },
        { showOnlineStatus: false, showLastActive: true },
        now
      );
      assert.strictEqual(res.isOnline, false);
      assert.strictEqual(res.presenceStatus, "hidden");
      assert.strictEqual(res.lastActiveAt, null);
    });
    await test("Multi-tab: closing one tab keeps user online if another is fresh", () => {
      const now = Date.now();
      const res = resolvePresenceFromDoc(
        { sessions: { tab_b: now - 5000 }, lastActiveMs: now - 5000 },
        { showOnlineStatus: true, showLastActive: true },
        now
      );
      assert.strictEqual(res.isOnline, true);
      assert.strictEqual(res.presenceStatus, "online");
    });
  } finally {
    await testEnv.cleanup();
  }

  console.log(`\nSecurity Audit Emulator Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
