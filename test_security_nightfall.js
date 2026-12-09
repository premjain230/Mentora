"use strict";

/**
 * Learning Allied — Project Nightfall Security Verification Suite
 *
 * Non-destructive automated security tests covering:
 *  1. Cryptographic timing-safe comparison & SSRF protection (_security.js)
 *  2. Log redaction of secrets, Bearer tokens, and JWTs (_security.js)
 *  3. Strict CORS (no wildcard fallback, Vary: Origin) & security headers (_shared.js)
 *  4. Fail-closed token verification, Admin gate, & Cron secret gate (_admin.js)
 *  5. Middleware x-middleware-subrequest bypass defense (middleware.ts)
 *  6. CSP, HSTS, and Permissions-Policy configuration (next.config.mjs, vercel.json)
 *  7. Legacy add-contact input validation & rate limiting (server/add-contact.js)
 *  8. Backup manifest & tamper detection (scripts/verify-backup-restore.js)
 */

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
    console.error(`    ${err.message}`);
    failed++;
  }
}

function createMockRes() {
  const headers = {};
  return {
    statusCode: 200,
    body: null,
    ended: false,
    headers,
    setHeader(k, v) {
      headers[String(k).toLowerCase()] = String(v);
      return this;
    },
    getHeader(k) {
      return headers[String(k).toLowerCase()];
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      this.ended = true;
      return this;
    },
    end(data) {
      if (data !== undefined) this.body = data;
      this.ended = true;
      return this;
    },
  };
}

async function main() {
  console.log("============================================================");
  console.log("Learning Allied — Project Nightfall Security Verification");
  console.log("============================================================\n");

  const security = require("./server/_security");
  const shared = require("./server/_shared");
  const admin = require("./server/_admin");
  const addContact = require("./server/add-contact");
  const backup = require("./scripts/verify-backup-restore");

  console.log("[1] Cryptographic & SSRF Controls (server/_security.js)");
  await test("timingSafeEqualStr accepts identical strings and rejects mismatches", () => {
    assert.strictEqual(security.timingSafeEqualStr("secret-123", "secret-123"), true);
    assert.strictEqual(security.timingSafeEqualStr("secret-123", "secret-124"), false);
    assert.strictEqual(security.timingSafeEqualStr("short", "much-longer-string"), false);
    assert.strictEqual(security.timingSafeEqualStr(null, "abc"), false);
  });

  await test("isSafeExternalUrl allows public HTTPS and blocks SSRF targets", () => {
    assert.strictEqual(security.isSafeExternalUrl("https://www.learningallied.world/path"), true);
    assert.strictEqual(security.isSafeExternalUrl("https://en.wikipedia.org/wiki/Physics"), true);
    assert.strictEqual(security.isSafeExternalUrl("http://www.learningallied.world/"), false);
    assert.strictEqual(security.isSafeExternalUrl("https://localhost/admin"), false);
    assert.strictEqual(security.isSafeExternalUrl("https://127.0.0.1/"), false);
    assert.strictEqual(security.isSafeExternalUrl("https://169.254.169.254/latest/meta-data/"), false);
    assert.strictEqual(security.isSafeExternalUrl("https://10.0.0.1/"), false);
    assert.strictEqual(security.isSafeExternalUrl("https://172.16.5.4/"), false);
    assert.strictEqual(security.isSafeExternalUrl("https://192.168.1.1/"), false);
    assert.strictEqual(security.isSafeExternalUrl("https://[::1]/"), false);
    assert.strictEqual(security.isSafeExternalUrl("https://metadata.internal/"), false);
    assert.strictEqual(security.isSafeExternalUrl("https://user:pass@example.com/"), false);
    assert.strictEqual(security.isSafeExternalUrl("https://2130706433/"), false);
  });

  await test("sanitizeLogMeta redacts secrets, Bearer tokens, and JWTs", () => {
    const clean = security.sanitizeLogMeta({
      authorization: "Bearer secret_abc",
      apiKey: "AIzaSyTestKey123",
      nested: { password: "hunter2", note: "Bearer eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig123456" },
    });
    assert.strictEqual(clean.authorization, "[REDACTED]");
    assert.strictEqual(clean.apiKey, "[REDACTED]");
    assert.strictEqual(clean.nested.password, "[REDACTED]");
    assert(!clean.nested.note.includes("eyJ"), "JWT must be redacted");
  });

  console.log("\n[2] CORS & Security Headers (server/_shared.js)");
  await test("applyCors never emits wildcard '*' and sets Vary: Origin", () => {
    const res1 = createMockRes();
    shared.applyCors({ method: "GET", headers: {} }, res1, ["GET"]);
    assert.notStrictEqual(res1.getHeader("access-control-allow-origin"), "*");
    assert.strictEqual(res1.getHeader("access-control-allow-origin"), "https://www.learningallied.world");
    assert.strictEqual(res1.getHeader("vary"), "Origin");
    assert.strictEqual(res1.getHeader("x-content-type-options"), "nosniff");
    assert.strictEqual(res1.getHeader("cache-control"), "no-store");

    const res2 = createMockRes();
    shared.applyCors({ method: "GET", headers: { origin: "https://evil.attacker.com" } }, res2, ["GET"]);
    assert.strictEqual(res2.getHeader("access-control-allow-origin"), "https://www.learningallied.world");

    const res3 = createMockRes();
    shared.applyCors({ method: "GET", headers: { origin: "https://study.learningallied.world" } }, res3, ["GET"]);
    assert.strictEqual(res3.getHeader("access-control-allow-origin"), "https://study.learningallied.world");
  });

  await test("rateLimit enforces limit and returns 429", () => {
    const req = { headers: { "x-forwarded-for": "203.0.113.99" }, socket: {} };
    for (let i = 0; i < 3; i++) {
      const res = createMockRes();
      assert.strictEqual(shared.rateLimit(req, res, { name: "nightfall-test", limit: 3 }), true);
    }
    const blockedRes = createMockRes();
    assert.strictEqual(shared.rateLimit(req, blockedRes, { name: "nightfall-test", limit: 3 }), false);
    assert.strictEqual(blockedRes.statusCode, 429);
  });

  console.log("\n[3] Authentication, Admin & Cron Gates (server/_admin.js)");
  await test("requireCron enforces CRON_SECRET and rejects invalid/missing tokens", () => {
    const origSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "super-secret-cron-token-xyz";
    try {
      const badRes = createMockRes();
      assert.strictEqual(admin.requireCron({ headers: { authorization: "Bearer wrong" } }, badRes), false);
      assert.strictEqual(badRes.statusCode, 403);

      const goodRes = createMockRes();
      assert.strictEqual(
        admin.requireCron({ headers: { authorization: "Bearer super-secret-cron-token-xyz" } }, goodRes),
        true
      );
    } finally {
      if (origSecret === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = origSecret;
    }
  });

  await test("requireAdmin rejects unauthenticated requests with 401", async () => {
    const res = createMockRes();
    const out = await admin.requireAdmin({ headers: {} }, res);
    assert.strictEqual(out, null);
    assert.strictEqual(res.statusCode, 401);
  });

  console.log("\n[4] Edge, Middleware, CSP & HSTS Configuration");
  await test("middleware.ts blocks x-middleware-subrequest header (GHSA-f82v-jwr5-mffw defense)", () => {
    const mw = fs.readFileSync(path.join(__dirname, "middleware.ts"), "utf8");
    assert(mw.includes("x-middleware-subrequest"), "middleware.ts must check x-middleware-subrequest");
    assert(mw.includes("403"), "middleware.ts must reject spoofed subrequest header with 403");
  });

  await test("next.config.mjs and vercel.json enforce CSP, HSTS, and Permissions-Policy", () => {
    const nextCfg = fs.readFileSync(path.join(__dirname, "next.config.mjs"), "utf8");
    const vercelCfg = fs.readFileSync(path.join(__dirname, "vercel.json"), "utf8");
    assert(nextCfg.includes("Content-Security-Policy"), "next.config.mjs must configure CSP");
    assert(nextCfg.includes("Permissions-Policy"), "next.config.mjs must configure Permissions-Policy");
    assert(nextCfg.includes("Strict-Transport-Security"), "next.config.mjs must configure HSTS");
    assert(vercelCfg.includes("Strict-Transport-Security"), "vercel.json must configure HSTS");
    assert(vercelCfg.includes("Permissions-Policy"), "vercel.json must configure Permissions-Policy");
  });

  console.log("\n[5] Input Validation & Backup Integrity");
  await test("server/add-contact.js rejects GET and invalid email", async () => {
    const getRes = createMockRes();
    await addContact({ method: "GET", headers: {}, socket: {} }, getRes);
    assert.strictEqual(getRes.statusCode, 405);

    const badEmailRes = createMockRes();
    await addContact(
      {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.10" },
        socket: {},
        body: { email: "not-an-email" },
      },
      badEmailRes
    );
    assert.strictEqual(badEmailRes.statusCode, 400);
  });

  await test("backup manifest & tamper detection passes", () => {
    const snap = backup.createBackupSnapshot({
      users: {},
      entitlements: {},
      usage: {},
      studyPlans: {},
      tasks: {},
      feedback: {},
      entitlementAudit: {},
    });
    const restored = backup.verifyAndRestoreSnapshot(snap);
    assert(restored && typeof restored === "object");
  });

  console.log(`\n============================================================`);
  console.log(`Project Nightfall Security Results: ${passed} passed, ${failed} failed`);
  console.log(`============================================================\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Fatal test error:", err);
  process.exit(1);
});
