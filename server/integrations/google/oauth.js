/**
 * Google Workspace OAuth 2.0 Authorization Foundation
 *
 * Implements:
 *   - Progressive, separated scopes (profile, drive.file, gmail.send)
 *   - Mailbox-reading scopes explicitly disabled pending review
 *   - User-bound cryptographically random OAuth state + PKCE (S256)
 *   - HttpOnly SameSite=Lax cookie binding + single-use server state anti-replay
 *   - Server-side authorization-code exchange & AES-256-GCM token storage
 *   - Automatic access token refresh, error flagging, and revocation on disconnect
 */

const crypto = require("crypto");
const {
  userRoot,
  firestore,
  serverTs,
  isSafeId,
  clipInline,
  toIso,
} = require("../../workspace/common");
const {
  encryptSecret,
  decryptSecret,
  signCookiePayload,
  verifyCookiePayload,
  sha256Base64Url,
} = require("./crypto");

const PRODUCTION_CALLBACK_URL = "https://www.learningallied.world/api/integrations/google/callback";
const LOCAL_CALLBACK_URL = "http://localhost:3000/api/integrations/google/callback";
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OAUTH_COOKIE_NAME = "la_google_oauth_state";

/**
 * Separated, minimum-necessary scopes for progressive authorization.
 * Mailbox-reading scopes (gmail.readonly, gmail.modify, mail.google.com) and
 * unrestricted Drive scopes are intentionally NOT activated.
 */
const SERVICE_SCOPE_MAP = {
  profile: ["openid", "email", "profile"],
  drive_file: ["https://www.googleapis.com/auth/drive.file"],
  drive_readonly: ["https://www.googleapis.com/auth/drive.readonly"],
  docs_readonly: ["https://www.googleapis.com/auth/documents.readonly"],
  calendar_readonly: ["https://www.googleapis.com/auth/calendar.readonly"],
  calendar_events: ["https://www.googleapis.com/auth/calendar.events"],
  gmail_send: ["https://www.googleapis.com/auth/gmail.send"],
  gmail_read: ["https://www.googleapis.com/auth/gmail.readonly"],
  gmail_compose: ["https://www.googleapis.com/auth/gmail.compose"],
};

const BLOCKED_SCOPES = new Set([
  "https://mail.google.com/",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/drive",
]);

function cleanEnv(val) {
  return String(val || "").trim().replace(/^["']|["']$/g, "");
}

function getGoogleOAuthConfig() {
  const clientId = cleanEnv(process.env.GOOGLE_CLIENT_ID);
  const clientSecret = cleanEnv(process.env.GOOGLE_CLIENT_SECRET);
  if (!clientId || !clientSecret) {
    throw Object.assign(
      new Error("Google Workspace OAuth is not configured on the server (missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET)."),
      { statusCode: 503, code: "GOOGLE_OAUTH_NOT_CONFIGURED" }
    );
  }
  const redirectUri = resolveAllowedRedirectUri();
  return { clientId, clientSecret, redirectUri };
}

function resolveAllowedRedirectUri() {
  const explicit = cleanEnv(process.env.GOOGLE_REDIRECT_URI);
  const isProd = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
  const allowedSet = new Set([PRODUCTION_CALLBACK_URL]);
  if (!isProd) {
    allowedSet.add(LOCAL_CALLBACK_URL);
  }
  if (explicit) {
    // Allow explicit configured URI only if it matches strict allowed callback path & origin rules
    let parsed;
    try {
      parsed = new URL(explicit);
    } catch {
      throw Object.assign(new Error("Invalid GOOGLE_REDIRECT_URI configuration."), {
        statusCode: 500,
        code: "INVALID_REDIRECT_URI",
      });
    }
    const isValidPath = parsed.pathname === "/api/integrations/google/callback";
    const isAllowedHost =
      parsed.toString() === PRODUCTION_CALLBACK_URL ||
      (!isProd && parsed.hostname === "localhost" && parsed.protocol === "http:");
    if (!isValidPath || !isAllowedHost) {
      throw Object.assign(new Error("GOOGLE_REDIRECT_URI does not match an authorized callback origin."), {
        statusCode: 500,
        code: "DISALLOWED_REDIRECT_URI",
      });
    }
    return parsed.toString();
  }
  return isProd ? PRODUCTION_CALLBACK_URL : LOCAL_CALLBACK_URL;
}

function normalizeRequestedServices(servicesInput = []) {
  const requested = Array.isArray(servicesInput) ? servicesInput : [];
  const enabled = new Set(["profile"]);
  for (const s of requested) {
    const clean = clipInline(s, 32).toLowerCase();
    if (clean === "drive" || clean === "drive_file") enabled.add("drive_file");
    else if (clean === "drive_readonly" || clean === "drive_read") enabled.add("drive_readonly");
    else if (clean === "docs" || clean === "docs_readonly" || clean === "docs_read") enabled.add("docs_readonly");
    else if (clean === "calendar" || clean === "calendar_readonly" || clean === "calendar_read") enabled.add("calendar_readonly");
    else if (clean === "calendar_events" || clean === "calendar_write") enabled.add("calendar_events");
    else if (clean === "gmail_send") enabled.add("gmail_send");
    else if (clean === "gmail_read" || clean === "gmail_readonly") enabled.add("gmail_read");
    else if (clean === "gmail_compose" || clean === "gmail_draft") enabled.add("gmail_compose");
  }
  const scopes = [];
  const scopeSet = new Set();
  for (const svc of enabled) {
    for (const sc of SERVICE_SCOPE_MAP[svc] || []) {
      if (!BLOCKED_SCOPES.has(sc) && !scopeSet.has(sc)) {
        scopeSet.add(sc);
        scopes.push(sc);
      }
    }
  }
  return { services: Array.from(enabled), scopes };
}

function classifyGrantedServices(scopes = []) {
  const set = new Set(Array.isArray(scopes) ? scopes : []);
  return {
    profile: set.has("openid") || set.has("email") || set.has("profile"),
    drive_file: set.has("https://www.googleapis.com/auth/drive.file"),
    drive_readonly: set.has("https://www.googleapis.com/auth/drive.readonly"),
    docs_readonly: set.has("https://www.googleapis.com/auth/documents.readonly"),
    calendar_readonly: set.has("https://www.googleapis.com/auth/calendar.readonly"),
    calendar_events: set.has("https://www.googleapis.com/auth/calendar.events"),
    gmail_send: set.has("https://www.googleapis.com/auth/gmail.send"),
    gmail_read: set.has("https://www.googleapis.com/auth/gmail.readonly"),
    gmail_compose: set.has("https://www.googleapis.com/auth/gmail.compose"),
  };
}

/**
 * Starts a Google OAuth 2.0 Authorization Code + PKCE flow bound to the authenticated Firebase UID.
 */
async function createGoogleAuthorizationUrl(uid, { services = ["profile"] } = {}) {
  if (!isSafeId(uid)) {
    throw Object.assign(new Error("Authenticated user ID is required."), { statusCode: 401 });
  }

  const { clientId, redirectUri } = getGoogleOAuthConfig();
  const { services: normalizedServices, scopes } = normalizeRequestedServices(services);

  const stateToken = crypto.randomBytes(32).toString("base64url");
  const stateHash = sha256Base64Url(stateToken);
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = sha256Base64Url(codeVerifier);
  const expiresAtIso = new Date(Date.now() + OAUTH_STATE_TTL_MS).toISOString();

  // Encrypt PKCE verifier before persisting server-side
  const codeVerifierEnc = encryptSecret(codeVerifier);

  await firestore()
    .collection("oauthStates")
    .doc(stateHash)
    .set({
      uid,
      provider: "google",
      stateHash,
      codeVerifierEnc,
      requestedServices: normalizedServices,
      requestedScopes: scopes,
      redirectUri,
      used: false,
      expiresAt: expiresAtIso,
      createdAt: serverTs(),
    });

  // Check if user already has a valid connection to decide prompt behavior
  const existingSnap = await userRoot(uid).collection("integrations").doc("google").get().catch(() => null);
  const hasRefreshToken = Boolean(existingSnap?.exists && existingSnap.data()?.refreshTokenEnc);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: scopes.join(" "),
    state: stateToken,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: hasRefreshToken ? "consent" : "consent select_account",
  });

  const cookieValue = signCookiePayload({
    uid,
    stateHash,
    exp: Date.now() + OAUTH_STATE_TTL_MS,
  });

  return {
    authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    cookieName: OAUTH_COOKIE_NAME,
    cookieValue,
    expiresInSec: Math.floor(OAUTH_STATE_TTL_MS / 1000),
    redirectUri,
    services: normalizedServices,
  };
}

/**
 * Handles Google's OAuth 2.0 callback:
 *   - Validates state + HttpOnly cookie binding + single-use replay protection
 *   - Exchanges code + PKCE code_verifier server-side
 *   - Verifies Google userinfo & prevents cross-user duplicate account takeover
 *   - Stores AES-256-GCM encrypted credentials under users/{uid}/integrations/google
 */
async function handleGoogleOAuthCallback({
  code,
  state,
  oauthError,
  cookieValue,
  fetchFn = fetch,
}) {
  if (oauthError) {
    // Best-effort cleanup of single-use state if present
    if (typeof state === "string" && state) {
      const stateHash = sha256Base64Url(state);
      await firestore().collection("oauthStates").doc(stateHash).delete().catch(() => {});
    }
    return {
      ok: false,
      status: oauthError === "access_denied" ? "cancelled" : "error",
      errorCode: String(oauthError),
      message:
        oauthError === "access_denied"
          ? "Google connection was cancelled."
          : "Google authorization did not complete.",
    };
  }

  if (typeof code !== "string" || !code.trim() || typeof state !== "string" || !state.trim()) {
    throw Object.assign(new Error("Missing required OAuth callback parameters (code or state)."), {
      statusCode: 400,
      code: "INVALID_CALLBACK_PARAMS",
    });
  }

  // Verify HttpOnly cookie binding
  const cookiePayload = verifyCookiePayload(cookieValue);
  const stateHash = sha256Base64Url(state.trim());
  if (
    !cookiePayload ||
    cookiePayload.stateHash !== stateHash ||
    !isSafeId(cookiePayload.uid) ||
    typeof cookiePayload.exp !== "number" ||
    Date.now() > cookiePayload.exp
  ) {
    throw Object.assign(new Error("Invalid or expired OAuth browser session state."), {
      statusCode: 400,
      code: "INVALID_STATE_COOKIE",
    });
  }

  const db = firestore();
  const stateRef = db.collection("oauthStates").doc(stateHash);

  // Atomically validate and consume state to prevent replay attacks
  const stateData = await db.runTransaction(async (tx) => {
    const snap = await tx.get(stateRef);
    if (!snap.exists) {
      throw Object.assign(new Error("OAuth state not found or already consumed."), {
        statusCode: 400,
        code: "STATE_NOT_FOUND",
      });
    }
    const data = snap.data();
    if (data.used === true) {
      throw Object.assign(new Error("OAuth state has already been used."), {
        statusCode: 400,
        code: "STATE_REPLAY",
      });
    }
    if (data.uid !== cookiePayload.uid) {
      throw Object.assign(new Error("OAuth state does not match the authenticated session."), {
        statusCode: 403,
        code: "STATE_UID_MISMATCH",
      });
    }
    if (!data.expiresAt || Date.now() > new Date(data.expiresAt).getTime()) {
      tx.update(stateRef, { used: true, expired: true });
      throw Object.assign(new Error("OAuth state has expired. Please try connecting again."), {
        statusCode: 400,
        code: "STATE_EXPIRED",
      });
    }
    tx.update(stateRef, { used: true, consumedAt: serverTs() });
    return data;
  });

  const uid = stateData.uid;
  const { clientId, clientSecret } = getGoogleOAuthConfig();
  const expectedRedirectUri = resolveAllowedRedirectUri();
  if (stateData.redirectUri !== expectedRedirectUri) {
    throw Object.assign(new Error("OAuth redirect URI validation failed."), {
      statusCode: 400,
      code: "REDIRECT_URI_MISMATCH",
    });
  }

  const codeVerifier = decryptSecret(stateData.codeVerifierEnc);

  // Server-side authorization code exchange
  const tokenResp = await fetchFn("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: code.trim(),
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: stateData.redirectUri,
      grant_type: "authorization_code",
      code_verifier: codeVerifier,
    }).toString(),
  });

  const tokenJson = await tokenResp.json().catch(() => null);
  if (!tokenResp.ok || !tokenJson?.access_token) {
    throw Object.assign(
      new Error(tokenJson?.error_description || tokenJson?.error || "Failed to exchange Google authorization code."),
      { statusCode: 400, code: "TOKEN_EXCHANGE_FAILED" }
    );
  }

  // Fetch verified Google user identity
  const userInfoResp = await fetchFn("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  const userInfo = await userInfoResp.json().catch(() => null);
  if (!userInfoResp.ok || !userInfo?.sub || !userInfo?.email) {
    throw Object.assign(new Error("Could not verify Google account identity."), {
      statusCode: 400,
      code: "USERINFO_FAILED",
    });
  }

  const googleSubHash = sha256Base64Url(`google:${userInfo.sub}`);
  const integrationRef = userRoot(uid).collection("integrations").doc("google");
  const linkRef = db.collection("googleAccountLinks").doc(googleSubHash);

  const grantedScopes = String(tokenJson.scope || "")
    .split(/\s+/)
    .map((s) => s.trim())
    .filter((s) => s && !BLOCKED_SCOPES.has(s));

  const expiresInSec = Math.max(60, Number(tokenJson.expires_in) || 3600);
  const accessTokenExpiresAt = new Date(Date.now() + expiresInSec * 1000).toISOString();

  await db.runTransaction(async (tx) => {
    const [linkSnap, existingIntSnap] = await Promise.all([tx.get(linkRef), tx.get(integrationRef)]);
    if (linkSnap.exists && linkSnap.data()?.uid && linkSnap.data().uid !== uid) {
      throw Object.assign(
        new Error("This Google account is already connected to another Learning Allied account."),
        { statusCode: 409, code: "GOOGLE_ACCOUNT_IN_USE" }
      );
    }

    const existingData = existingIntSnap.exists ? existingIntSnap.data() : null;
    const prevScopes = Array.isArray(existingData?.scopes) ? existingData.scopes : [];
    const mergedScopes = Array.from(new Set([...prevScopes, ...grantedScopes]));

    // Preserve prior encrypted refresh token if Google omits refresh_token on incremental re-consent
    const refreshTokenEnc = tokenJson.refresh_token
      ? encryptSecret(tokenJson.refresh_token)
      : existingData?.refreshTokenEnc || null;

    if (!refreshTokenEnc) {
      throw Object.assign(
        new Error("Google did not issue a refresh token. Please disconnect and reconnect with consent."),
        { statusCode: 400, code: "MISSING_REFRESH_TOKEN" }
      );
    }

    // If user is switching Google accounts on the same UID, clean old link doc
    if (existingData?.googleSubHash && existingData.googleSubHash !== googleSubHash) {
      tx.delete(db.collection("googleAccountLinks").doc(existingData.googleSubHash));
    }

    tx.set(linkRef, {
      uid,
      googleSubHash,
      email: clipInline(userInfo.email, 200),
      updatedAt: serverTs(),
    });

    tx.set(integrationRef, {
      provider: "google",
      uid,
      googleSubHash,
      email: clipInline(userInfo.email, 200),
      emailVerified: Boolean(userInfo.email_verified),
      displayName: clipInline(userInfo.name || userInfo.email, 120),
      scopes: mergedScopes,
      services: classifyGrantedServices(mergedScopes),
      accessTokenEnc: encryptSecret(tokenJson.access_token),
      refreshTokenEnc,
      accessTokenExpiresAt,
      status: "connected",
      lastError: null,
      connectedAt: existingData?.connectedAt || serverTs(),
      updatedAt: serverTs(),
    });
  });

  // Delete consumed state document cleanly
  await stateRef.delete().catch(() => {});

  return {
    ok: true,
    status: "connected",
    email: userInfo.email,
    services: classifyGrantedServices(grantedScopes),
  };
}

/**
 * Returns sanitized connection status for Settings → Integrations.
 * NEVER exposes encrypted tokens, plaintext tokens, or client secrets.
 */
async function getGoogleIntegrationStatus(uid) {
  if (!isSafeId(uid)) {
    throw Object.assign(new Error("Authenticated user ID is required."), { statusCode: 401 });
  }
  const snap = await userRoot(uid).collection("integrations").doc("google").get();
  if (!snap.exists) {
    return {
      provider: "google",
      status: "not_connected",
      connected: false,
      email: null,
      displayName: null,
      services: { profile: false, drive_file: false, gmail_send: false, gmail_read: false },
      scopes: [],
      accessTokenExpiresAt: null,
      lastError: null,
      updatedAt: null,
    };
  }

  const d = snap.data() || {};
  const status =
    d.status === "needs_attention" || d.status === "expired"
      ? "needs_attention"
      : d.refreshTokenEnc
      ? "connected"
      : "needs_attention";

  return {
    provider: "google",
    status,
    connected: status === "connected",
    email: d.email || null,
    displayName: d.displayName || null,
    services: d.services || classifyGrantedServices(d.scopes || []),
    scopes: Array.isArray(d.scopes) ? d.scopes : [],
    accessTokenExpiresAt: d.accessTokenExpiresAt || null,
    lastError: d.lastError || null,
    updatedAt: toIso(d.updatedAt),
  };
}

/**
 * Retrieves a valid, refreshed Google access token server-side for authorized backend services.
 * Never returns tokens to client endpoints.
 */
async function getValidAccessToken(uid, { requiredScopes = [], fetchFn = fetch } = {}) {
  if (!isSafeId(uid)) {
    throw Object.assign(new Error("Authenticated user ID is required."), { statusCode: 401 });
  }

  const intRef = userRoot(uid).collection("integrations").doc("google");
  const snap = await intRef.get();
  if (!snap.exists) {
    throw Object.assign(new Error("Google Workspace is not connected."), {
      statusCode: 403,
      code: "GOOGLE_NOT_CONNECTED",
    });
  }

  const data = snap.data() || {};
  const grantedSet = new Set(Array.isArray(data.scopes) ? data.scopes : []);
  for (const reqScope of requiredScopes) {
    if (BLOCKED_SCOPES.has(reqScope) || !grantedSet.has(reqScope)) {
      throw Object.assign(
        new Error(`Required Google permission (${reqScope}) has not been granted.`),
        { statusCode: 403, code: "MISSING_GOOGLE_SCOPE" }
      );
    }
  }

  const expMs = data.accessTokenExpiresAt ? new Date(data.accessTokenExpiresAt).getTime() : 0;
  if (data.accessTokenEnc && expMs - Date.now() > 60_000) {
    return {
      accessToken: decryptSecret(data.accessTokenEnc),
      scopes: Array.from(grantedSet),
      email: data.email,
    };
  }

  if (!data.refreshTokenEnc) {
    await intRef.update({
      status: "needs_attention",
      lastError: "Refresh token missing. Please reconnect Google.",
      updatedAt: serverTs(),
    });
    throw Object.assign(new Error("Google connection expired. Please reconnect."), {
      statusCode: 401,
      code: "GOOGLE_NEEDS_REAUTH",
    });
  }

  const refreshToken = decryptSecret(data.refreshTokenEnc);
  const { clientId, clientSecret } = getGoogleOAuthConfig();

  const refreshResp = await fetchFn("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }).toString(),
  });

  const refreshJson = await refreshResp.json().catch(() => null);
  if (!refreshResp.ok || !refreshJson?.access_token) {
    await intRef.update({
      status: "needs_attention",
      lastError:
        refreshJson?.error === "invalid_grant"
          ? "Google access was revoked or expired. Please reconnect."
          : "Could not refresh Google access token.",
      updatedAt: serverTs(),
    });
    throw Object.assign(new Error("Google authorization expired or was revoked. Please reconnect."), {
      statusCode: 401,
      code: "GOOGLE_TOKEN_REFRESH_FAILED",
    });
  }

  const nextExpIso = new Date(Date.now() + Math.max(60, Number(refreshJson.expires_in) || 3600) * 1000).toISOString();
  const nextScopes = refreshJson.scope
    ? String(refreshJson.scope)
        .split(/\s+/)
        .filter((s) => s && !BLOCKED_SCOPES.has(s))
    : Array.from(grantedSet);

  await intRef.update({
    accessTokenEnc: encryptSecret(refreshJson.access_token),
    ...(refreshJson.refresh_token ? { refreshTokenEnc: encryptSecret(refreshJson.refresh_token) } : {}),
    accessTokenExpiresAt: nextExpIso,
    scopes: nextScopes,
    services: classifyGrantedServices(nextScopes),
    status: "connected",
    lastError: null,
    updatedAt: serverTs(),
  });

  return {
    accessToken: refreshJson.access_token,
    scopes: nextScopes,
    email: data.email,
  };
}

/**
 * Revokes Google OAuth token (best-effort) and deletes stored credentials + account link.
 */
async function disconnectGoogleIntegration(uid, { fetchFn = fetch } = {}) {
  if (!isSafeId(uid)) {
    throw Object.assign(new Error("Authenticated user ID is required."), { statusCode: 401 });
  }
  const db = firestore();
  const intRef = userRoot(uid).collection("integrations").doc("google");
  const snap = await intRef.get();
  if (!snap.exists) {
    return { disconnected: true, revoked: false };
  }

  const data = snap.data() || {};
  let revoked = false;

  const tokenToRevoke = data.refreshTokenEnc
    ? decryptSecret(data.refreshTokenEnc)
    : data.accessTokenEnc
    ? decryptSecret(data.accessTokenEnc)
    : null;

  if (tokenToRevoke) {
    try {
      const resp = await fetchFn(
        `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`,
        { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" } }
      );
      revoked = resp.ok;
    } catch {
      revoked = false;
    }
  }

  const batch = db.batch();
  batch.delete(intRef);
  if (data.googleSubHash) {
    batch.delete(db.collection("googleAccountLinks").doc(data.googleSubHash));
  }
  await batch.commit();

  return { disconnected: true, revoked };
}

module.exports = {
  OAUTH_COOKIE_NAME,
  PRODUCTION_CALLBACK_URL,
  LOCAL_CALLBACK_URL,
  SERVICE_SCOPE_MAP,
  BLOCKED_SCOPES,
  normalizeRequestedServices,
  classifyGrantedServices,
  resolveAllowedRedirectUri,
  createGoogleAuthorizationUrl,
  handleGoogleOAuthCallback,
  getGoogleIntegrationStatus,
  getValidAccessToken,
  disconnectGoogleIntegration,
};
