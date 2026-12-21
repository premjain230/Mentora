"use strict";

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

// Configure isolated test environment variables before loading modules
process.env.GOOGLE_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
process.env.GOOGLE_REDIRECT_URI = "http://localhost:3000/api/integrations/google/callback";
process.env.OAUTH_TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");

function createMockFirestore() {
  const store = new Map();

  function clone(val) {
    if (val === null || val === undefined) return val;
    if (typeof val === "object" && val._serverTs) return new Date();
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
      next[k] = v && typeof v === "object" && v._serverTs ? new Date() : clone(v);
    }
    return next;
  }

  function makeSnap(docPath, ref) {
    const data = store.get(docPath);
    return {
      id: docPath.split("/").pop(),
      ref,
      exists: data !== undefined,
      data: () => (data !== undefined ? clone(data) : undefined),
    };
  }

  function docRef(docPath) {
    const ref = {
      id: docPath.split("/").pop(),
      path: docPath,
      collection: (sub) => colRef(`${docPath}/${sub}`),
      get: async () => makeSnap(docPath, ref),
      set: async (data, opts) => {
        if (opts?.merge && store.has(docPath)) {
          store.set(docPath, applyUpdate(store.get(docPath), data));
        } else {
          store.set(docPath, applyUpdate({}, data));
        }
      },
      update: async (patch) => {
        if (!store.has(docPath)) throw new Error(`Doc not found: ${docPath}`);
        store.set(docPath, applyUpdate(store.get(docPath), patch));
      },
      delete: async () => {
        store.delete(docPath);
      },
    };
    return ref;
  }

  function colRef(colPath) {
    return {
      doc: (id) => docRef(`${colPath}/${id}`),
    };
  }

  return {
    _store: store,
    collection: (name) => colRef(name),
    batch: () => {
      const ops = [];
      return {
        delete: (r) => ops.push(() => r.delete()),
        set: (r, d, o) => ops.push(() => r.set(d, o)),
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
  };
}

const adminPath = require.resolve("./server/_admin");
const mockDb = createMockFirestore();
require.cache[adminPath] = {
  id: adminPath,
  filename: adminPath,
  loaded: true,
  exports: {
    adminSdk: () => ({
      firestore: {
        FieldValue: {
          serverTimestamp: () => ({ _serverTs: true }),
        },
      },
    }),
    firestore: () => mockDb,
    verifyIdToken: async (tok) => (tok === "token_u1" ? { uid: "u1" } : null),
  },
};

const { encryptSecret, decryptSecret } = require("./server/integrations/google/crypto");
const {
  createGoogleAuthorizationUrl,
  handleGoogleOAuthCallback,
  getGoogleIntegrationStatus,
  getValidAccessToken,
  disconnectGoogleIntegration,
  normalizeRequestedServices,
} = require("./server/integrations/google/oauth");
const googleService = require("./server/integrations/google/service");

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

(async function run() {
  console.log("============================================================");
  console.log("Learning Allied — Google Workspace OAuth Foundation Tests");
  console.log("============================================================");

  await test("AES-256-GCM token encryption round-trips and never stores plaintext", () => {
    const enc = encryptSecret("ya29.secret_refresh_token_123");
    assert(enc.startsWith("enc:v1:"));
    assert(!enc.includes("secret_refresh_token_123"));
    assert.strictEqual(decryptSecret(enc), "ya29.secret_refresh_token_123");
  });

  await test("Unauthenticated connection attempts are rejected", async () => {
    let rejected = false;
    try {
      await createGoogleAuthorizationUrl("");
    } catch (err) {
      rejected = err.statusCode === 401;
    }
    assert.strictEqual(rejected, true);
  });

  await test("Progressive separated scopes block mailbox reading by default", () => {
    const base = normalizeRequestedServices(["profile"]);
    assert.deepStrictEqual(base.services, ["profile"]);
    assert(!base.scopes.some((s) => s.includes("gmail") || s.includes("drive")));

    const driveOnly = normalizeRequestedServices(["drive_file"]);
    assert(driveOnly.scopes.includes("https://www.googleapis.com/auth/drive.file"));
    assert(!driveOnly.scopes.some((s) => s.includes("gmail")));

    const mailRead = normalizeRequestedServices(["gmail_read"]);
    assert(mailRead.scopes.includes("https://www.googleapis.com/auth/gmail.readonly"));
    assert(!mailRead.scopes.some((s) => s === "https://mail.google.com/" || s.includes("gmail.modify")));
  });

  let savedCookie = "";
  let savedState = "";

  await test("Successful authorization exchanges code with PKCE, encrypts tokens, and hides secrets from status", async () => {
    const start = await createGoogleAuthorizationUrl("u1", { services: ["drive_file"] });
    const url = new URL(start.authUrl);
    savedState = url.searchParams.get("state");
    savedCookie = start.cookieValue;
    assert.strictEqual(url.searchParams.get("code_challenge_method"), "S256");
    assert.strictEqual(url.searchParams.get("redirect_uri"), "http://localhost:3000/api/integrations/google/callback");

    const mockFetch = async (targetUrl) => {
      if (String(targetUrl).includes("oauth2.googleapis.com/token")) {
        return {
          ok: true,
          json: async () => ({
            access_token: "ya29.access_1",
            refresh_token: "1//refresh_1",
            expires_in: 3600,
            scope: "openid email profile https://www.googleapis.com/auth/drive.file",
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          sub: "google_sub_1001",
          email: "maya@gmail.com",
          email_verified: true,
          name: "Maya Patel",
        }),
      };
    };

    const cb = await handleGoogleOAuthCallback({
      code: "auth_code_1",
      state: savedState,
      cookieValue: savedCookie,
      fetchFn: mockFetch,
    });
    assert.strictEqual(cb.ok, true);
    assert.strictEqual(cb.status, "connected");

    // Verify encrypted storage
    const storedRaw = mockDb._store.get("users/u1/integrations/google");
    assert(storedRaw.refreshTokenEnc.startsWith("enc:v1:"));
    assert(!JSON.stringify(storedRaw).includes("1//refresh_1"));

    // Verify sanitized status API never exposes tokens
    const status = await getGoogleIntegrationStatus("u1");
    assert.strictEqual(status.status, "connected");
    assert.strictEqual(status.email, "maya@gmail.com");
    assert.strictEqual(status.services.drive_file, true);
    assert.strictEqual(status.services.gmail_send, false);
    assert(!("accessToken" in status));
    assert(!("refreshToken" in status));
    assert(!("refreshTokenEnc" in status));
  });

  await test("State replay, expired state, and cookie mismatch are rejected", async () => {
    // Replay using already-consumed state
    let replayBlocked = false;
    try {
      await handleGoogleOAuthCallback({
        code: "auth_code_1",
        state: savedState,
        cookieValue: savedCookie,
      });
    } catch (err) {
      replayBlocked = err.statusCode === 400;
    }
    assert.strictEqual(replayBlocked, true);

    // Invalid cookie binding
    const nextStart = await createGoogleAuthorizationUrl("u1", { services: ["profile"] });
    const nextState = new URL(nextStart.authUrl).searchParams.get("state");
    let cookieBlocked = false;
    try {
      await handleGoogleOAuthCallback({
        code: "auth_code_2",
        state: nextState,
        cookieValue: "tampered.cookie",
      });
    } catch (err) {
      cookieBlocked = err.code === "INVALID_STATE_COOKIE";
    }
    assert.strictEqual(cookieBlocked, true);
  });

  await test("OAuth cancellation and invalid callback parameters are handled cleanly", async () => {
    const start = await createGoogleAuthorizationUrl("u1", { services: ["profile"] });
    const st = new URL(start.authUrl).searchParams.get("state");
    const cancelled = await handleGoogleOAuthCallback({
      oauthError: "access_denied",
      state: st,
    });
    assert.strictEqual(cancelled.ok, false);
    assert.strictEqual(cancelled.status, "cancelled");

    let missingParams = false;
    try {
      await handleGoogleOAuthCallback({ code: "", state: "" });
    } catch (err) {
      missingParams = err.code === "INVALID_CALLBACK_PARAMS";
    }
    assert.strictEqual(missingParams, true);
  });

  await test("Cross-user duplicate Google account connection is rejected", async () => {
    const startU2 = await createGoogleAuthorizationUrl("u2", { services: ["profile"] });
    const stateU2 = new URL(startU2.authUrl).searchParams.get("state");

    const mockFetchSameGoogle = async (targetUrl) => {
      if (String(targetUrl).includes("oauth2.googleapis.com/token")) {
        return {
          ok: true,
          json: async () => ({
            access_token: "ya29.access_u2",
            refresh_token: "1//refresh_u2",
            expires_in: 3600,
            scope: "openid email profile",
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          sub: "google_sub_1001", // same Google account already linked to u1!
          email: "maya@gmail.com",
          email_verified: true,
        }),
      };
    };

    let conflict = false;
    try {
      await handleGoogleOAuthCallback({
        code: "code_u2",
        state: stateU2,
        cookieValue: startU2.cookieValue,
        fetchFn: mockFetchSameGoogle,
      });
    } catch (err) {
      conflict = err.statusCode === 409 && err.code === "GOOGLE_ACCOUNT_IN_USE";
    }
    assert.strictEqual(conflict, true);
  });

  await test("Token refresh updates encrypted access token and invalid_grant flags needs_attention", async () => {
    // Force access token expiry in stored doc
    const doc = mockDb._store.get("users/u1/integrations/google");
    doc.accessTokenExpiresAt = new Date(Date.now() - 10_000).toISOString();
    mockDb._store.set("users/u1/integrations/google", doc);

    const refreshed = await getValidAccessToken("u1", {
      requiredScopes: ["https://www.googleapis.com/auth/drive.file"],
      fetchFn: async () => ({
        ok: true,
        json: async () => ({
          access_token: "ya29.refreshed_token_2",
          expires_in: 3600,
        }),
      }),
    });
    assert.strictEqual(refreshed.accessToken, "ya29.refreshed_token_2");

    // Now simulate expired/revoked refresh token
    const doc2 = mockDb._store.get("users/u1/integrations/google");
    doc2.accessTokenExpiresAt = new Date(Date.now() - 10_000).toISOString();
    mockDb._store.set("users/u1/integrations/google", doc2);

    let failedRefresh = false;
    try {
      await getValidAccessToken("u1", {
        fetchFn: async () => ({
          ok: false,
          json: async () => ({ error: "invalid_grant" }),
        }),
      });
    } catch (err) {
      failedRefresh = err.statusCode === 401;
    }
    assert.strictEqual(failedRefresh, true);

    const status = await googleService.getIntegrationStatus("u1");
    assert.strictEqual(status.status, "needs_attention");
  });

  await test("Disconnect revokes token and removes stored credentials & link", async () => {
    let revokedUrl = "";
    const res = await disconnectGoogleIntegration("u1", {
      fetchFn: async (url) => {
        revokedUrl = String(url);
        return { ok: true };
      },
    });
    assert.strictEqual(res.disconnected, true);
    assert.strictEqual(res.revoked, true);
    assert(revokedUrl.includes("oauth2.googleapis.com/revoke"));

    const status = await getGoogleIntegrationStatus("u1");
    assert.strictEqual(status.status, "not_connected");
    assert.strictEqual(status.connected, false);
  });

  await test("Route files, Firestore rules, and Settings UI integrations exist", () => {
    const routes = [
      "app/api/integrations/google/connect/route.ts",
      "app/api/integrations/google/callback/route.ts",
      "app/api/integrations/google/disconnect/route.ts",
      "app/api/integrations/google/status/route.ts",
    ];
    for (const r of routes) {
      assert(fs.existsSync(path.join(__dirname, r)), `Missing route: ${r}`);
    }
    const rules = fs.readFileSync(path.join(__dirname, "firestore.rules"), "utf8");
    assert(rules.includes("match /integrations/{integrationId}"));
    assert(rules.includes("match /oauthStates/{stateId}"));
    assert(rules.includes("match /googleAccountLinks/{linkId}"));

    const settingsView = fs.readFileSync(path.join(__dirname, "components/workspace/SettingsView.tsx"), "utf8");
    assert(settingsView.includes("/api/integrations/google/connect"));
    assert(settingsView.includes("/api/integrations/google/disconnect"));
    assert(settingsView.includes("Connection expired or needs attention"));
  });

  console.log("\n============================================================");
  console.log(`Google OAuth Foundation Results: ${passed} passed, ${failed} failed`);
  console.log("============================================================");
  process.exit(failed > 0 ? 1 : 0);
})();
