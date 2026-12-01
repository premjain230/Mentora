/**
 * Learning Allied — Full Regression & Verification Test Suite
 * Tests:
 *  1. Sidebar consistency across all pages
 *  2. Plan entitlement & Pro detection logic (client + server)
 *  3. Subscription expiration behavior
 *  4. Usage limits enforcement & modal gating (Free vs Pro)
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const ROOT = path.resolve(__dirname);

/** Loads a small dependency-free TypeScript module with the installed tsc. */
function loadTsModule(relativePath) {
  const source = fs.readFileSync(path.join(ROOT, relativePath), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const mod = { exports: {} };
  new Function("exports", "module", "require", output)(mod.exports, mod, require);
  return mod.exports;
}
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

console.log("=" .repeat(60));
console.log("Learning Allied — Verification Test Suite");
console.log("=" .repeat(60));

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 1: SIDEBAR CONSISTENCY ACROSS ALL PAGES
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n[Suite 1] Sidebar Consistency & Design System");

const APP_PAGES = [
  "home.html",
  "chat.html",
  "arena.html",
  "planner.html",
  "learning-hub.html",
  "profile.html",
  "study-session.html",
  "subscription.html",
  "settings.html",
];

APP_PAGES.forEach((page) => {
  const filePath = path.join(ROOT, page);
  const content = fs.readFileSync(filePath, "utf8");

  test(`${page}: contains #sidebarMount (shared dynamic sidebar)`, () => {
    assert(
      content.includes('id="sidebarMount"'),
      `Missing id="sidebarMount" in ${page}`
    );
  });

  test(`${page}: imports mountSidebar from /js/components/sidebar.js`, () => {
    assert(
      content.includes("mountSidebar"),
      `Missing mountSidebar import/call in ${page}`
    );
  });

  test(`${page}: links to /css/sidebar.css`, () => {
    assert(
      content.includes("/css/sidebar.css"),
      `Missing /css/sidebar.css link in ${page}`
    );
  });

  test(`${page}: links to /css/shell.css`, () => {
    assert(
      content.includes("/css/shell.css"),
      `Missing /css/shell.css link in ${page}`
    );
  });

  test(`${page}: does not have hardcoded inline <aside class="sidebar">`, () => {
    const inlineAside = content.includes('<aside class="sidebar"') || content.includes("<aside class='sidebar'");
    assert(
      !inlineAside,
      `Found legacy inline sidebar markup in ${page} — should use sidebarMount`
    );
  });

  test(`${page}: does not contain broken signOutBtnSidebar reference`, () => {
    assert(
      !content.includes("signOutBtnSidebar") || content.includes("|| document.getElementById('signOutBtnSidebar')"),
      `Found unfixed signOutBtnSidebar in ${page}`
    );
  });
});

test("sidebar.html: uses clean clean URLs (no .html suffixes on nav items)", () => {
  const sidebarHtml = fs.readFileSync(path.join(ROOT, "sidebar.html"), "utf8");
  assert(sidebarHtml.includes('href="/home"'), 'Missing href="/home"');
  assert(sidebarHtml.includes('href="/chat"'), 'Missing href="/chat"');
  assert(sidebarHtml.includes('href="/settings"'), 'Missing href="/settings"');
  assert(sidebarHtml.includes('href="/subscription"'), 'Missing href="/subscription"');
  assert(!sidebarHtml.includes('href="/referral"'), 'Refer & Earn should not be in sidebar');
  assert(!sidebarHtml.includes('href="home.html"'), 'Found legacy home.html href');
  assert(!sidebarHtml.includes('href="chat.html"'), 'Found legacy chat.html href');
});

test("sidebar.html: logo height is styled cleanly in sidebar.css (28px)", () => {
  const sidebarCss = fs.readFileSync(path.join(ROOT, "css/sidebar.css"), "utf8");
  assert(sidebarCss.includes(".logo-img { height: 28px;"), "Logo img height not 28px in sidebar.css");
});

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 2: PLAN DETECTION & PRO ENTITLEMENTS (CLIENT-SIDE)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n[Suite 2] Pro Plan Entitlements & Detection (Client)");

const {
  resolveIsPro,
  resolveEntitlement,
  entitlementDataIsPro: isProUserData,
  MAX_REFERRAL_BONUS_CHATS,
} = loadTsModule("lib/entitlement.ts");

test("Free user: plan: 'free' returns false (not Pro)", () => {
  assert.strictEqual(isProUserData({ plan: "free" }), false);
});

test("Free user: empty object returns false", () => {
  assert.strictEqual(isProUserData({}), false);
});

test("Free user: null / undefined returns false", () => {
  assert.strictEqual(isProUserData(null), false);
  assert.strictEqual(isProUserData(undefined), false);
});

test("Pro user: plan: 'pro' (lowercase) returns true", () => {
  assert.strictEqual(isProUserData({ plan: "pro" }), true);
});

test("Pro user: plan: 'Pro' (capitalized) returns true", () => {
  assert.strictEqual(isProUserData({ plan: "Pro" }), true);
});

test("Pro user: plan: 'PREMIUM' returns true", () => {
  assert.strictEqual(isProUserData({ plan: "PREMIUM" }), true);
});

test("Pro user: isPro: true flag returns true", () => {
  assert.strictEqual(isProUserData({ isPro: true }), true);
});

test("Pro user: subscriptionStatus: 'active' returns true", () => {
  assert.strictEqual(isProUserData({ subscriptionStatus: "active" }), true);
});

test("Pro user: nested subscription.status: 'active' returns true", () => {
  assert.strictEqual(isProUserData({ subscription: { status: "active" } }), true);
});

test("SECURITY: user-doc role/isAdmin never grants Pro (claims only)", () => {
  assert.strictEqual(isProUserData({ role: "admin" }), false);
  assert.strictEqual(isProUserData({ isAdmin: true }), false);
  assert.strictEqual(resolveIsPro({ userData: { role: "admin", isAdmin: true } }), false);
});

test("Verified admin custom claim grants Pro", () => {
  assert.strictEqual(resolveIsPro({ claims: { admin: true } }), true);
  assert.strictEqual(resolveIsPro({ claims: { role: "admin" } }), true);
  assert.strictEqual(resolveEntitlement({ claims: { admin: true } }).plan, "pro");
});

test("Verified Pro claim is validated against its expiry", () => {
  const future = new Date(Date.now() + 86400000).toISOString();
  const past = new Date(Date.now() - 86400000).toISOString();
  assert.strictEqual(resolveIsPro({ claims: { pro: true } }), true);
  assert.strictEqual(resolveIsPro({ claims: { pro: true, proExpiresAt: future } }), true);
  assert.strictEqual(resolveIsPro({ claims: { pro: true, proExpiresAt: past } }), false);
});

test("legacy subscription.js validates Pro claim expiry in getUserPlan", () => {
  const legacy = fs.readFileSync(path.join(ROOT, "subscription.js"), "utf8");
  assert(legacy.includes("function claimsGrantPro(claims)"), "claimsGrantPro helper missing");
  assert(!legacy.includes("tokenResult?.claims?.pro === true ||"), "raw unvalidated Pro claim check still present");
  assert(legacy.includes("exp.getTime() > Date.now()"), "claim expiry check missing");
});

test("Expired user: subscriptionExpiresAt in the past returns FALSE (reverts to free)", () => {
  const past = new Date(Date.now() - 3600000).toISOString();
  assert.strictEqual(
    isProUserData({ plan: "pro", subscriptionExpiresAt: past }),
    false
  );
});

test("SECURITY: entitlement record is authoritative over legacy user doc", () => {
  const past = new Date(Date.now() - 3600000).toISOString();
  assert.strictEqual(
    resolveIsPro({
      entitlement: { plan: "free" },
      userData: { plan: "pro" },
    }),
    false
  );
  assert.strictEqual(
    resolveIsPro({
      entitlement: { plan: "pro", subscriptionExpiresAt: past },
      userData: { plan: "pro" },
    }),
    false
  );
  assert.strictEqual(
    resolveIsPro({ entitlement: { plan: "pro" }, userData: { plan: "free" } }),
    true
  );
});

test("SECURITY: referral Pro days require an explicit, valid expiry", () => {
  assert.strictEqual(isProUserData({ referralRewards: { proDays: 30 } }), false);
  assert.strictEqual(
    isProUserData({
      referralRewards: { proDays: 30, proExpiresAt: new Date(Date.now() + 86400000).toISOString() },
    }),
    true
  );
});

test("SECURITY: referral bonus chats are clamped", () => {
  assert.strictEqual(
    resolveEntitlement({ userData: { referralRewards: { bonusChats: 999999 } } }).bonusChats,
    MAX_REFERRAL_BONUS_CHATS
  );
  assert.strictEqual(
    resolveEntitlement({ userData: { referralRewards: { bonusChats: -5 } } }).bonusChats,
    0
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 3: SERVER-SIDE PRO DETECTION (server/_admin.js)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n[Suite 3] Server-Side Plan Verification (server/_admin.js)");

const adminJs = fs.readFileSync(path.join(ROOT, "server/_admin.js"), "utf8");
const serverAdmin = require("./server/_admin");

test("server/_admin.js: SERVER_PLAN_LIMITS defines Infinity for Pro chatLimit", () => {
  assert(adminJs.includes("pro: { chatLimit: Infinity }"), "Pro limit should be Infinity");
  assert(adminJs.includes("free: { chatLimit: 20 }"), "Free limit should be 20");
});

test("server: user-doc email/role/isAdmin never grants Pro", () => {
  assert.strictEqual(
    serverAdmin.isProUserDataServer({ role: "admin", isAdmin: true, email: "premjains106@gmail.com" }),
    false
  );
});

test("SECURITY: admin email allowlist requires a verified email", () => {
  const adminEmail = "premjains106@gmail.com";
  assert.strictEqual(
    serverAdmin.isAdminClaims({ email: adminEmail, email_verified: false }),
    false
  );
  assert.strictEqual(
    serverAdmin.isAdminClaims({ email: adminEmail }),
    false
  );
  assert.strictEqual(
    serverAdmin.isAdminClaims({ email: adminEmail, email_verified: true }),
    true
  );
  assert.strictEqual(
    serverAdmin.resolveEntitlement({ claims: { email: adminEmail, email_verified: false } }).plan,
    "free"
  );
});

test("server: verified claims outrank server-owned and legacy sources", () => {
  const resolved = serverAdmin.resolveEntitlement({
    claims: { admin: true },
    entitlementData: { plan: "free" },
    entitlementExists: true,
    userData: { plan: "free" },
  });
  assert.strictEqual(resolved.plan, "pro");
  assert.strictEqual(resolved.source, "claims-admin");
});

test("server: entitlement record suppresses stale Pro user doc", () => {
  const resolved = serverAdmin.resolveEntitlement({
    claims: null,
    entitlementData: { plan: "free" },
    entitlementExists: true,
    userData: { plan: "pro" },
  });
  assert.strictEqual(resolved.plan, "free");
  assert.strictEqual(resolved.source, "entitlement");
});

test("server: expired subscription reverts to free (server-side validation)", () => {
  const past = new Date(Date.now() - 3600000).toISOString();
  const resolved = serverAdmin.resolveEntitlement({
    claims: null,
    entitlementData: { plan: "pro", subscriptionExpiresAt: past },
    entitlementExists: true,
    userData: null,
  });
  assert.strictEqual(resolved.plan, "free");
});

test("server: referral bonuses are clamped", () => {
  const resolved = serverAdmin.resolveEntitlement({
    userData: { referralRewards: { bonusChats: 999999 } },
  });
  assert.strictEqual(resolved.bonusChats, serverAdmin.MAX_REFERRAL_BONUS_CHATS);
});

test("server: chat quota increment is transactional", () => {
  assert(adminJs.includes("db.runTransaction"), "Usage increment must be atomic");
});

test("server: ID tokens are verified with checkRevoked enabled", () => {
  assert(
    adminJs.includes("verifyIdToken(token, true)"),
    "verifyIdToken must request revocation checking"
  );
  const revocationCheck = adminJs.indexOf("if (isRevocationError(adminErr))");
  const fallbackCall = adminJs.indexOf("return await verifyIdTokenWithPublicKey(token)");
  assert(revocationCheck > -1, "verifyIdToken must detect revocation errors");
  assert(
    revocationCheck < fallbackCall,
    "Revoked tokens must be rejected before the public-key fallback"
  );
});

test("server: revocation error classification covers revoked/disabled/deleted users", () => {
  assert.strictEqual(
    serverAdmin.isRevocationError({ code: "auth/id-token-revoked" }),
    true
  );
  assert.strictEqual(
    serverAdmin.isRevocationError({ errorInfo: { code: "auth/user-disabled" } }),
    true
  );
  assert.strictEqual(
    serverAdmin.isRevocationError({ code: "auth/user-not-found" }),
    true
  );
  assert.strictEqual(
    serverAdmin.isRevocationError({ code: "auth/id-token-expired" }),
    false
  );
  assert.strictEqual(serverAdmin.isRevocationError(null), false);
});

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 3B: ADMIN GRANT/REVOKE SAFETY (server/_entitlement-admin.js)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n[Suite 3B] Admin Grant/Revoke Safety");

const entitlementAdmin = require("./server/_entitlement-admin");
const entitlementHandlerJs = fs.readFileSync(
  path.join(ROOT, "server/admin-entitlements.js"),
  "utf8"
);
const ADMIN_NOW = Date.parse("2026-10-31T00:00:00Z");
const GRANT_FUTURE = ADMIN_NOW + 30 * 86400000;

test("admin grant: target uid rejects empty and path separators", () => {
  assert.strictEqual(entitlementAdmin.validateTargetUid(" abc123 "), "abc123");
  assert.throws(() => entitlementAdmin.validateTargetUid(""), /uid is required/);
  assert.throws(() => entitlementAdmin.validateTargetUid("../users/x"), /invalid characters/);
});

test("admin grant: expiry must be future and within ten years", () => {
  assert.strictEqual(
    entitlementAdmin.validateGrantExpiry(new Date(GRANT_FUTURE).toISOString(), ADMIN_NOW),
    GRANT_FUTURE
  );
  assert.throws(() => entitlementAdmin.validateGrantExpiry(null, ADMIN_NOW), /expiresAt is required/);
  assert.throws(() => entitlementAdmin.validateGrantExpiry("not-a-date", ADMIN_NOW), /not a valid date/);
  assert.throws(
    () => entitlementAdmin.validateGrantExpiry(new Date(ADMIN_NOW - 1000).toISOString(), ADMIN_NOW),
    /must be in the future/
  );
  assert.throws(
    () => entitlementAdmin.validateGrantExpiry(ADMIN_NOW + 3651 * 86400000, ADMIN_NOW),
    /cannot be more than/
  );
});

test("admin grant: bonus chats are clamped and never silently dropped", () => {
  assert.strictEqual(entitlementAdmin.resolveBonusChats({ explicit: 999999 }), 500);
  assert.strictEqual(entitlementAdmin.resolveBonusChats({ explicit: -5 }), 0);
  assert.strictEqual(
    entitlementAdmin.resolveBonusChats({ entitlementData: { referralRewards: { bonusChats: 120 } } }),
    120
  );
  assert.strictEqual(
    entitlementAdmin.resolveBonusChats({ userData: { referralRewards: { bonusChats: 200 } } }),
    200
  );
  assert.strictEqual(
    entitlementAdmin.resolveBonusChats({
      explicit: 0,
      entitlementData: { referralRewards: { bonusChats: 120 } },
    }),
    0
  );
});

test("admin revoke: every Pro claim is stripped, admin claims preserved", () => {
  const stripped = entitlementAdmin.stripProClaims({
    admin: true,
    role: "admin",
    email: "admin@example.com",
    pro: true,
    proExpiresAt: "2027-01-01T00:00:00Z",
    proUntil: "2027-01-01T00:00:00Z",
    subscriptionExpiresAt: "2027-01-01T00:00:00Z",
  });
  assert.strictEqual(stripped.changed, true);
  assert.deepStrictEqual(stripped.removed.sort(), [
    "pro",
    "proExpiresAt",
    "proUntil",
    "subscriptionExpiresAt",
  ]);
  assert.strictEqual(stripped.claims.pro, undefined);
  assert.strictEqual(stripped.claims.proExpiresAt, undefined);
  assert.strictEqual(stripped.claims.admin, true);
  assert.strictEqual(stripped.claims.role, "admin");
  assert.strictEqual(stripped.claims.email, "admin@example.com");
  assert.strictEqual(entitlementAdmin.stripProClaims(null).changed, false);
});

test("admin revoke: reason is required and length-capped", () => {
  assert.throws(
    () => entitlementAdmin.validateReason("  ", { required: true }),
    /reason is required/
  );
  assert.throws(
    () => entitlementAdmin.validateReason("x".repeat(501)),
    /cannot exceed/
  );
  assert.strictEqual(entitlementAdmin.validateReason(" support request "), "support request");
});

test("admin endpoint is admin-gated, tombstones instead of deleting", () => {
  assert(entitlementHandlerJs.includes("await requireAdmin(req, res)"), "missing requireAdmin gate");
  assert(entitlementHandlerJs.includes('status: "revoked"'), "revocation must tombstone");
  assert(entitlementHandlerJs.includes("setCustomUserClaims"), "revocation must clear Pro claims");
  assert(entitlementHandlerJs.includes("entitlementAudit"), "missing audit log write");
  assert(!entitlementHandlerJs.includes(".delete()"), "entitlements must never be deleted");
});

test("admin revoke: invalidates refresh tokens and audits the result", () => {
  assert(
    entitlementHandlerJs.includes("revokeRefreshTokens(uid)"),
    "revocation must invalidate outstanding refresh tokens"
  );
  assert(
    entitlementHandlerJs.includes("sessionsRevoked"),
    "revocation response/audit must report session invalidation"
  );
  assert(
    entitlementHandlerJs.includes("sessionsRevoked, sessionError"),
    "session invalidation must be recorded in the audit log"
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 3C: SERVER-VERIFIED ARENA BATTLES (server/_arena.js)
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n[Suite 3C] Server-Verified Arena Battles");

const arenaHelpers = require("./server/_arena");
const arenaClientJs = fs.readFileSync(path.join(ROOT, "vanilla/arena.js"), "utf8");
const learningEventJs = fs.readFileSync(
  path.join(ROOT, "server/learning-event.js"),
  "utf8"
);

const ARENA_QUESTIONS = [
  { q: "2 + 2?", options: ["3", "4", "5", "6"], answer: "B", explanation: "Addition" },
  { q: "3 + 3?", options: ["5", "6", "7", "8"], answer: "B", explanation: "Addition" },
  { q: "4 + 4?", options: ["7", "8", "9", "10"], answer: "B", explanation: "Addition" },
];

test("arena: normalizeQuestions keeps only valid MCQs and caps the count", () => {
  const raw = [
    ...ARENA_QUESTIONS,
    { q: "no options", options: [], answer: "A" },
    { q: "bad answer", options: ["a", "b"], answer: "Z" },
    { q: "answer out of range", options: ["a", "b"], answer: "D" },
    null,
    "not an object",
  ];
  const normalized = arenaHelpers.normalizeQuestions(raw, 5);
  assert.strictEqual(normalized.length, 3);
  assert.strictEqual(arenaHelpers.normalizeQuestions(raw, 2).length, 2);
  assert.strictEqual(
    arenaHelpers.normalizeQuestions({ questions: ARENA_QUESTIONS }, 5).length,
    3
  );
  assert.strictEqual(arenaHelpers.normalizeQuestions("nope", 5).length, 0);
});

test("arena: questions sent to the browser never include the answer key", () => {
  const publicQs = arenaHelpers.publicQuestions(ARENA_QUESTIONS);
  assert.strictEqual(publicQs.length, 3);
  for (const question of publicQs) {
    assert.strictEqual(question.answer, undefined);
    assert.strictEqual(question.explanation, undefined);
    assert.deepStrictEqual(Object.keys(question).sort(), ["options", "q"]);
  }
});

test("arena: answer choices are range-checked server-side", () => {
  assert.strictEqual(arenaHelpers.normalizeChoice(0, 4), 0);
  assert.strictEqual(arenaHelpers.normalizeChoice("3", 4), 3);
  assert.throws(() => arenaHelpers.normalizeChoice(4, 4), /out of range/);
  assert.throws(() => arenaHelpers.normalizeChoice(-1, 4), /out of range/);
  assert.throws(() => arenaHelpers.normalizeChoice("B", 4), /out of range/);
  assert.strictEqual(arenaHelpers.isCorrectChoice(ARENA_QUESTIONS[0], 1), true);
  assert.strictEqual(arenaHelpers.isCorrectChoice(ARENA_QUESTIONS[0], 0), false);
});

test("arena: session validation rejects foreign, completed, expired, incomplete sessions", () => {
  const questions = ARENA_QUESTIONS;
  const base = {
    uid: "alice",
    subjectKey: "physics",
    status: "active",
    questions,
    answers: [],
    expiresAt: new Date(Date.now() + 60000),
  };
  assert.throws(
    () => arenaHelpers.assertUsableSession(null, { uid: "alice" }),
    (err) => err.statusCode === 404
  );
  assert.throws(
    () => arenaHelpers.assertUsableSession(base, { uid: "bob" }),
    (err) => err.statusCode === 403
  );
  assert.throws(
    () => arenaHelpers.assertUsableSession({ ...base, status: "completed" }, { uid: "alice" }),
    (err) => err.statusCode === 409
  );
  assert.throws(
    () =>
      arenaHelpers.assertUsableSession(
        { ...base, expiresAt: new Date(Date.now() - 1000) },
        { uid: "alice" }
      ),
    (err) => err.statusCode === 410
  );
  assert.throws(
    () => arenaHelpers.assertUsableSession(base, { uid: "alice", requireComplete: true }),
    (err) => err.statusCode === 400
  );
  assert.throws(
    () => arenaHelpers.assertUsableSession(base, { uid: "alice", subjectKey: "chemistry" }),
    (err) => err.statusCode === 403
  );
  assert.doesNotThrow(() =>
    arenaHelpers.assertUsableSession(base, { uid: "alice", subjectKey: "physics" })
  );
});

test("arena: score is computed from the stored answer key, not client claims", () => {
  const answers = [
    { index: 0, choice: 1 },
    { index: 1, choice: 1 },
    { index: 2, choice: 0 },
  ];
  const scored = arenaHelpers.scoreAnswers(ARENA_QUESTIONS, answers);
  assert.deepStrictEqual(scored, { correct: 2, total: 3, score: 2 / 3 });
  assert.throws(
    () => arenaHelpers.scoreAnswers(ARENA_QUESTIONS, answers.slice(0, 2)),
    /Answer every question/
  );
  assert.throws(
    () => arenaHelpers.scoreAnswers(ARENA_QUESTIONS, [answers[0], answers[0], answers[2]]),
    /Duplicate answer/
  );
  assert.throws(
    () =>
      arenaHelpers.scoreAnswers(ARENA_QUESTIONS, [
        { index: 0, choice: 9 },
        answers[1],
        answers[2],
      ]),
    /out of range/
  );
});

test("arena: sessions expire and ids are unique", () => {
  assert(arenaHelpers.SESSION_TTL_MS > 0);
  assert(arenaHelpers.MAX_QUESTIONS >= arenaHelpers.BOSS_SIZE);
  assert.notStrictEqual(arenaHelpers.newSessionId(), arenaHelpers.newSessionId());
});

test("arena server: legacy client-scored actions are disabled", () => {
  assert(learningEventJs.includes('ARENA_LEGACY_ACTIONS = new Set(["defeat_chapter","level_complete","final_boss_attempt"])'));
  assert(learningEventJs.includes("Client-scored actions are disabled"));
  assert(learningEventJs.includes("arena.publicQuestions(questions)"));
  assert(learningEventJs.includes("arena.scoreAnswers(questions, answers)"));
});

test("arena server: finishing is idempotent and stores the verified outcome", () => {
  assert(
    learningEventJs.includes('session.status==="completed"'),
    "finish_battle must replay an already-completed session"
  );
  assert(
    learningEventJs.includes("idempotent: true"),
    "idempotent finish must be marked in the response"
  );
  assert(
    /passed, masteryScore \{?\}?\);?/.test(learningEventJs),
    "completed sessions must persist passed/mastery for retries"
  );
  assert(
    learningEventJs.includes("assertUsableSession(session, { uid, now: Date.now(), requireComplete: true, subjectKey })"),
    "finish must bind the session to the requested subject"
  );
});

test("legacy arena page: uses the same server-session actions", () => {
  const legacyArena = fs.readFileSync(path.join(ROOT, "arena.html"), "utf8");
  for (const action of ["start_battle", "submit_answer", "finish_battle"]) {
    assert(
      legacyArena.includes(`arenaAction("${action}"`),
      `arena.html must call ${action}`
    );
  }
  for (const legacy of ["defeat_chapter", "level_complete", "final_boss_attempt"]) {
    assert(!legacyArena.includes(legacy), `arena.html must not call ${legacy}`);
  }
  assert(!legacyArena.includes("/api/groq-proxy"), "arena.html must not generate questions locally");
  assert(!legacyArena.includes("makeLocalQuestions"), "arena.html must not fabricate questions");
});

test("arena client: uses server sessions and never scores locally", () => {
  for (const action of ["start_battle", "submit_answer", "finish_battle"]) {
    assert(
      arenaClientJs.includes(`arenaRequest("${action}"`),
      `arena client must call ${action}`
    );
  }
  for (const legacy of ['"defeat_chapter"', '"level_complete"', '"final_boss_attempt"']) {
    assert(
      !arenaClientJs.includes(legacy),
      `arena client must not call legacy action ${legacy}`
    );
  }
  assert(
    !arenaClientJs.includes("/api/groq-proxy"),
    "arena client must not generate questions locally"
  );
  assert(
    !arenaClientJs.includes("question.answer"),
    "arena client must not read answer keys"
  );
});


// ─────────────────────────────────────────────────────────────────────────────
// SUITE 3D: CHAT PAGE VANILLA ARCHITECTURE
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n[Suite 3D] Chat page vanilla architecture");

const chatRouteSource = fs.readFileSync(
  path.join(ROOT, "app/(dashboard)/study-host/tutor/page.tsx"),
  "utf8"
);
const chatControllerSource = fs.readFileSync(
  path.join(ROOT, "vanilla/chat.js"),
  "utf8"
);
const chatMarkupSource = fs.readFileSync(
  path.join(ROOT, "components/pages/chat/ChatMarkup.tsx"),
  "utf8"
);
const chatModulesDir = path.join(ROOT, "vanilla/chat");
const chatModuleSource = fs
  .readdirSync(chatModulesDir)
  .filter((file) => file.endsWith(".js"))
  .sort()
  .map((file) => fs.readFileSync(path.join(chatModulesDir, file), "utf8"))
  .join("\n");
// The shell is split into vanilla/chat.js (orchestrator) plus vanilla/chat/*
// feature modules; capability checks must span the whole controller.
const chatFlowsSource = chatControllerSource + "\n" + chatModuleSource;
const chatVisualSource = fs.readFileSync(
  path.join(ROOT, "vanilla/shared/visual-island.js"),
  "utf8"
);
const vanillaPageSource = fs.readFileSync(
  path.join(ROOT, "components/vanilla/VanillaPage.tsx"),
  "utf8"
);
const chatCssSource = fs.readFileSync(
  path.join(ROOT, "css/pages/chat.css"),
  "utf8"
);

test("chat route uses the VanillaPage + ChatMarkup pattern", () => {
  assert(chatRouteSource.includes('from "@/components/vanilla/VanillaPage"'), "route must import VanillaPage");
  assert(chatRouteSource.includes('from "@/components/pages/chat/ChatMarkup"'), "route must import ChatMarkup");
  assert(
    /<VanillaPage\s+page="chat"(?:\s+fill)?\s*>/.test(chatRouteSource),
    "route must render the chat page key"
  );
  assert(chatRouteSource.includes("<ChatMarkup />"), "route must render the chat markup");
  assert(!chatRouteSource.includes('"use client"'), "chat route must stay a server component");
  assert(!chatRouteSource.includes("callTutor"), "chat route must not own tutor calls");
});

test("VanillaPage registers the chat controller", () => {
  assert(vanillaPageSource.includes('| "chat"'), "PageKey must include chat");
  assert(vanillaPageSource.includes('chat: () => import("@/vanilla/chat")'), "chat loader missing");
});

test("ChatMarkup exposes the shell hooks the controller hydrates", () => {
  for (const id of [
    "chatMessages",
    "chatLog",
    "chatStarters",
    "chatThinking",
    "chatInput",
    "chatSend",
    "chatBoard",
    "chatSubject",
  ]) {
    assert(chatMarkupSource.includes(`id="${id}"`), `ChatMarkup missing #${id}`);
  }
  assert(chatMarkupSource.includes("page-chat"), "ChatMarkup must keep the scoped root class");
});

test("chat controller preserves tutor, persistence and learning-event flows", () => {
  assert(chatControllerSource.includes("export function mount(root, ctx)"), "mount export missing");
  assert(chatControllerSource.includes("createLifecycle()"), "lifecycle missing");
  assert(chatControllerSource.includes("return () => lifecycle.dispose()"), "cleanup missing");
  assert(chatFlowsSource.includes('callTutor'), "tutor calls missing");
  assert(chatFlowsSource.includes("emitLearningEvent"), "learning events missing");
  assert(chatFlowsSource.includes("summarizeConversation"), "conversation summary missing");
  assert(chatFlowsSource.includes("createChatSession"), "chat session creation missing");
  assert(chatFlowsSource.includes("loadChatSession"), "resume support missing");
  assert(chatFlowsSource.includes("saveChatMessage"), "message persistence missing");
  assert(!chatFlowsSource.includes("/api/groq-proxy"), "controller must not call the legacy proxy");
  assert(!chatFlowsSource.includes("question.answer"), "controller must not read answer keys");
});

test("chat controller exposes factory namespaces instead of flattening them", () => {
  // Regression: Object.assign(app, createX(app)) left every `app.<namespace>`
  // undefined, so the shell crashed on hydrateTopbar and never mounted.
  for (const ns of ["context", "transcript", "check", "rail", "composer"]) {
    assert(
      chatControllerSource.includes(`app.${ns} = create`),
      `chat controller must keep the ${ns} namespace`
    );
  }
  assert(
    !chatControllerSource.includes("Object.assign(app, create"),
    "factory output must not be flattened onto app"
  );
});

test("chat rail ships search, grouping, rename, pin and confirmed delete", () => {
  const railSource = fs.readFileSync(path.join(chatModulesDir, "rail.js"), "utf8");
  for (const token of [
    "listChatSessions",
    "renameChatSession",
    "setChatPinned",
    "deleteChatSession",
    "Previous 7 days",
  ]) {
    assert(railSource.includes(token), `rail missing ${token}`);
  }
  assert(chatFlowsSource.includes("#chatSearch"), "rail search binding missing");
  assert(chatFlowsSource.includes("#chatDeleteModal"), "delete confirmation binding missing");
  assert(chatMarkupSource.includes('id="chatRail"'), "rail container missing");
  assert(chatMarkupSource.includes('id="chatRailToggle"'), "rail toggle missing");
});

test("chat shell drops the non-functional model and web-search controls", () => {
  assert(!chatMarkupSource.includes('id="chatModel"'), "fake model selector must stay removed");
  assert(!chatMarkupSource.includes('id="chatWeb"'), "web search toggle must stay hidden");
});

test("chat module split keeps the owner-scoped delete path", () => {
  const manageController = fs.readFileSync(path.join(chatModulesDir, "manage.js"), "utf8");
  assert(manageController.includes('"/api/chat/manage"'), "delete must use the owner-verified endpoint");
  assert(manageController.includes('"delete_chat"'), "delete action missing");
  assert(!manageController.includes("deleteDoc"), "clients cannot delete chat docs directly");
  const manageServer = fs.readFileSync(path.join(ROOT, "server/chat-manage.js"), "utf8");
  assert(manageServer.includes("recursiveDelete("), "server must cascade delete");
  assert(manageServer.includes("verifyIdToken("), "server must verify the caller token");
  assert(manageServer.includes("users/${decoded.uid}/chats/"), "delete path must derive from the verified uid");
});

test("chat delete is consolidated into the learning-event function", () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
  const rewrites = vercel.rewrites || [];
  const mapped = (source, destination) =>
    rewrites.some((r) => r.source === source && r.destination === destination);

  assert(mapped("/api/chat/manage", "/api/learning-event?route=chat-manage"), "chat manage rewrite missing");
  // The previously consolidated routes must stay mapped.
  assert(mapped("/api/arena", "/api/learning-event?route=arena"), "arena rewrite missing");
  assert(
    mapped("/api/recommendations", "/api/learning-event?route=recommendations"),
    "recommendations rewrite missing"
  );
  assert(mapped("/api/learn-hub", "/api/study-session?route=learn-hub"), "learn-hub rewrite missing");

  assert(
    !fs.existsSync(path.join(ROOT, "app/api/chat/manage/route.ts")),
    "chat manage must not be generated as its own function"
  );
  assert(learningEventJs.includes('require("./chat-manage")'), "learning-event must host the chat manage handler");
  assert(learningEventJs.includes('route==="chat-manage"'), "chat-manage dispatch missing");

  const learningEventRoute = fs.readFileSync(
    path.join(ROOT, "app/api/learning-event/route.ts"),
    "utf8"
  );
  for (const method of ["GET", "POST", "OPTIONS"]) {
    assert(
      learningEventRoute.includes(`export async function ${method}`),
      `learning-event must keep ${method}`
    );
  }

  // Consolidated dispatches must run before the event pipeline's CORS/rate limit.
  const eventPipeline = learningEventJs.indexOf('name:"learning-event"');
  assert(eventPipeline > -1, "learning-event rate limit missing");
  for (const route of ["arena", "chat-manage"]) {
    assert(
      learningEventJs.indexOf(`route==="${route}"`) < eventPipeline,
      `${route} must dispatch before learning-event handling`
    );
  }
});

const learningBlocksSource = fs.readFileSync(
  path.join(ROOT, "vanilla/shared/learning-blocks.js"),
  "utf8"
);

test("chat and the hub share one lesson-content renderer", () => {
  assert(chatFlowsSource.includes('from "../shared/learning-blocks.js"'), "chat must import the shared renderer");
  assert(learningBlocksSource.includes("export function renderTeaching"), "shared renderTeaching missing");
  assert(learningBlocksSource.includes("export function renderExample"), "shared renderExample missing");
  assert(learningBlocksSource.includes("generatedNotice"), "generated notice support missing");
  assert(learningBlocksSource.includes("exampleFirst"), "example-first support missing");
  assert(!chatFlowsSource.includes("function renderTeaching"), "chat must not keep a duplicate renderer");
});

test("chat visuals mount on demand and unmount with the page", () => {
  assert(chatFlowsSource.includes('import("../shared/visual-island.js")'), "visual island must load on demand");
  assert(chatFlowsSource.includes("{ compact: true }"), "chat visuals must keep compact mode");
  assert(chatFlowsSource.includes("clearVisuals"), "visual cleanup missing");
  assert(chatVisualSource.includes("mountVisual"), "visual island exporter missing");
  assert(chatVisualSource.includes("root.unmount()"), "visual island must unmount");
});

test("chat CSS scopes hidden toggles and message spacing", () => {
  assert(chatCssSource.includes(".page-chat [hidden]"), "hidden rows need a scoped display rule");
  assert(chatCssSource.includes(".page-chat .chat-messages"), "message container spacing missing");
});

test("chat redesign keeps the composer anchored in the fill frame", () => {
  const shellCss = fs.readFileSync(path.join(ROOT, "css/shell.css"), "utf8");
  assert(
    /<VanillaPage\s+page="chat"\s+fill\s*>/.test(chatRouteSource),
    "chat route must opt into the definite-height frame"
  );
  assert(vanillaPageSource.includes("vanilla-page--fill"), "fill host class missing");
  assert(shellCss.includes(".vanilla-page--fill"), "fill frame rules missing");
  const dockIndex = chatCssSource.indexOf(".page-chat .chat-dock {");
  assert(dockIndex > -1, "dock rules missing");
  assert(
    chatCssSource.slice(dockIndex, dockIndex + 260).includes("flex: none"),
    "dock must stay out of the scroll flow"
  );
  assert(
    chatCssSource.slice(dockIndex, dockIndex + 260).includes("position: relative"),
    "dock must anchor the latest-message button"
  );
});

test("chat follows the profile theme and drops its own switcher", () => {
  assert(!chatMarkupSource.includes("chatThemeToggle"), "chat theme switcher must stay removed");
  assert(!chatFlowsSource.includes("toggleTheme"), "chat must not toggle the global theme");
  assert(!chatFlowsSource.includes('from "./shared/theme.js"'), "chat must not import the theme helper");
  assert(chatMarkupSource.includes("className=\"dashboard-page page-chat\""), "chat root class missing");
});

test("chat empty state offers exactly the four approved actions", () => {
  const messagesSource = fs.readFileSync(path.join(chatModulesDir, "messages.js"), "utf8");
  const labels = [
    "Explain a concept",
    "Help me understand a difficult topic",
    "Ask a question",
    "Quiz me on a topic",
  ];
  for (const label of labels) {
    assert(messagesSource.includes(label), `empty action missing: ${label}`);
  }
  assert(
    (messagesSource.match(/\n\s+label:/g) || []).length === 4,
    "exactly four empty actions are allowed"
  );
  assert(!/upload/i.test(messagesSource), "no upload action before a pipeline exists");
  assert(!messagesSource.includes("welcomeMessage"), "the scripted welcome bubble must stay removed");
  assert(chatFlowsSource.includes("beginDraft"), "empty actions must prefill the composer");
  assert(chatFlowsSource.includes("syncEmpty"), "empty state visibility is not synced");
});

test("chat icons are inline SVG rather than text glyphs", () => {
  const iconsSource = fs.readFileSync(path.join(chatModulesDir, "icons.js"), "utf8");
  for (const icon of [
    "panel",
    "plus",
    "search",
    "history",
    "pencil",
    "pin",
    "trash",
    "more",
    "copy",
    "check",
    "refresh",
    "arrowRight",
    "bulb",
    "layers",
    "message",
    "target",
    "globe",
    "arrowUp",
    "stop",
    "arrowDown",
    "spark",
  ]) {
    assert(iconsSource.includes(`${icon}:`), `icon definitions missing: ${icon}`);
  }
  assert(iconsSource.includes("currentColor"), "icons must inherit currentColor");
  assert(!chatMarkupSource.includes("⋯"), "rail menu must use an SVG icon");
  assert(
    !/[\u{1F300}-\u{1FAFF}]/u.test(chatMarkupSource + chatModuleSource),
    "chat UI must not use emoji icons"
  );
});

test("composer stops the browser request without claiming backend cancellation", () => {
  assert(chatFlowsSource.includes("controller.abort()"), "abort path missing");
  assert(chatFlowsSource.includes("abortController"), "abort controller missing");
  assert(chatFlowsSource.includes("stopGeneration"), "stop action missing");
  assert(chatFlowsSource.includes("Stopped waiting for the tutor's response"), "honest stop notice missing");
  assert(
    !/cancel(?:l)?ed the (?:generation|response)/i.test(chatFlowsSource),
    "the client cannot claim backend cancellation"
  );
  assert(chatMarkupSource.includes('data-state="send"'), "send/stop state hook missing");
  assert(chatMarkupSource.includes("chat-stop-icon"), "stop glyph missing");
});

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 3E: LEARNING HUB VANILLA ARCHITECTURE
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n[Suite 3E] Learning Hub vanilla architecture");

const hubRouteSource = fs.readFileSync(
  path.join(ROOT, "app/(dashboard)/learning-hub/page.tsx"),
  "utf8"
);
const hubControllerSource = fs.readFileSync(
  path.join(ROOT, "vanilla/learning-hub.js"),
  "utf8"
);
const hubMarkupSource = fs.readFileSync(
  path.join(ROOT, "components/pages/learning-hub/LearningHubMarkup.tsx"),
  "utf8"
);
const hubCssSource = fs.readFileSync(
  path.join(ROOT, "css/learning-hub.css"),
  "utf8"
);
const globalsSource = fs.readFileSync(
  path.join(ROOT, "app/globals.css"),
  "utf8"
);

test("learning hub route uses the VanillaPage + markup pattern", () => {
  assert(hubRouteSource.includes('from "@/components/vanilla/VanillaPage"'), "route must import VanillaPage");
  assert(hubRouteSource.includes('from "@/components/pages/learning-hub/LearningHubMarkup"'), "route must import LearningHubMarkup");
  assert(hubRouteSource.includes('<VanillaPage page="learning-hub">'), "route must render the learning-hub page key");
  assert(hubRouteSource.includes("<LearningHubMarkup />"), "route must render the hub markup");
  assert(!hubRouteSource.includes('"use client"'), "hub route must stay a server component");
  assert(!hubRouteSource.includes("callTutor"), "hub route must not own tutor calls");
});

test("VanillaPage registers the learning hub controller", () => {
  assert(vanillaPageSource.includes('| "learning-hub"'), "PageKey must include learning-hub");
  assert(vanillaPageSource.includes('"learning-hub": () => import("@/vanilla/learning-hub")'), "learning-hub loader missing");
});

test("LearningHubMarkup keeps the shell hooks the controller hydrates", () => {
  for (const id of [
    "hubSession",
    "hubSessionBody",
    "hubSessionError",
    "hubRail",
    "hubMastery",
    "hubTeaching",
    "hubPractice",
    "hubCheck",
    "hubNextBtn",
    "hubCompletion",
    "hubVisual",
    "hubPick",
    "hubCatalog",
    "hubChapters",
    "hub-search-input",
  ]) {
    assert(hubMarkupSource.includes(`id="${id}"`), `LearningHubMarkup missing #${id}`);
  }
  assert(hubMarkupSource.includes("page-learning-hub"), "hub markup must keep the scoped root class");
  assert(hubMarkupSource.includes('aria-labelledby="hub-known"'), "hub section labelling lost");
});

test("every learning hub controller hook exists in the markup", () => {
  const ids = [
    ...hubControllerSource.matchAll(/qs\(root, "#([^"]+)"\)/g),
  ].map((match) => match[1]);
  assert(ids.length >= 20, "expected the controller to bind the full shell");
  for (const id of new Set(ids)) {
    assert(hubMarkupSource.includes(`id="${id}"`), `markup missing #${id}`);
  }
});

test("learning hub controller preserves tutor, progress and learning-event flows", () => {
  assert(hubControllerSource.includes("export function mount(root, ctx)"), "mount export missing");
  assert(hubControllerSource.includes("createLifecycle()"), "lifecycle missing");
  assert(hubControllerSource.includes("lifecycle.dispose()"), "cleanup missing");
  assert(hubControllerSource.includes('"catalog"'), "catalog call missing");
  assert(hubControllerSource.includes('"lesson"'), "lesson call missing");
  assert(hubControllerSource.includes('"evaluate"'), "evaluate call missing");
  assert(hubControllerSource.includes('surface: "hub"'), "hub surface marker missing");
  assert(hubControllerSource.includes('source: "study_session"'), "learning-event source missing");
  assert(hubControllerSource.includes("formatRelativeRevision"), "revision formatting missing");
  assert(!hubControllerSource.includes('"use client"'), "controller must stay framework-free");
});

test("learning hub reuses the shared teaching renderer and visual island", () => {
  assert(hubControllerSource.includes('from "./shared/learning-blocks.js"'), "shared teaching renderer missing");
  assert(hubControllerSource.includes("renderTeaching("), "renderTeaching not used");
  assert(hubControllerSource.includes('import("./shared/visual-island.js")'), "visual island must load on demand");
  assert(hubControllerSource.includes("clearVisual"), "visual cleanup missing");
  assert(!hubControllerSource.includes("innerHTML"), "controller must not inject HTML");
});

test("learning hub CSS is route-scoped and no longer global", () => {
  assert(hubRouteSource.includes('@/css/learning-hub.css'), "route must import the hub stylesheet");
  assert(!globalsSource.includes('css/learning-hub.css'), "hub stylesheet must not be imported globally");
  assert(hubCssSource.includes(".page-learning-hub [hidden]"), "hidden panes need a scoped display rule");
});

// ─────────────────────────────────────────────────────────────────────────────
// SUITE 4: USAGE LIMITS & MODAL GATING
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n[Suite 4] Usage Limits & Modal Gating (limits.js)");

const limitsJs = fs.readFileSync(path.join(ROOT, "limits.js"), "utf8");

test("limits.js: showUpgradeModal silently exits for Pro users (no modal for Pro)", () => {
  assert(
    limitsJs.includes('if (limitResult.plan === "pro" || limitResult.limit === Infinity) return;'),
    "showUpgradeModal missing Pro guard"
  );
});

test("limits.js: showLimitModal guards against showing modal for Pro users", () => {
  assert(
    limitsJs.includes('if (res.plan === "pro" || res.limit === Infinity)'),
    "showLimitModal missing Pro guard"
  );
});

test("limits.js: preCheckLimit clears limit lock and returns true for Pro users", () => {
  assert(
    limitsJs.includes('if (r.allowed || r.plan === "pro" || r.limit === Infinity)'),
    "preCheckLimit missing Pro unlock on lock check"
  );
  assert(
    limitsJs.includes('if (result.plan === "pro" || result.limit === Infinity)'),
    "preCheckLimit missing Pro unlock on result check"
  );
});

test("limits.js: upgrade modal CTA points to /subscription (clean URL, not .html)", () => {
  assert(limitsJs.includes('href="/subscription" class="aum-cta"'), "CTA link should be /subscription");
  assert(!limitsJs.includes('href="subscription.html"'), "Found legacy subscription.html link in limits.js");
});

// ─────────────────────────────────────────────────────────────────────────────
// SUMMARY
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n" + "=" .repeat(60));
console.log(`Test Results: ${passed} passed, ${failed} failed`);
console.log("=" .repeat(60));

if (failed > 0) {
  process.exit(1);
}
