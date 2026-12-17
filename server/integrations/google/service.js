/**
 * Reusable Google Workspace Provider / Service Layer
 *
 * Designed for future JARVIS Tool Registry consumption while keeping all
 * OAuth credentials, token refresh, and scope verification server-side.
 * (No Gmail/Drive AI actions are registered yet — OAuth foundation only.)
 */

const {
  getGoogleIntegrationStatus,
  getValidAccessToken,
  SERVICE_SCOPE_MAP,
} = require("./oauth");
const { clip, clipInline } = require("../../workspace/common");

async function getIntegrationStatus(uid) {
  return getGoogleIntegrationStatus(uid);
}

async function hasRequiredScopes(uid, serviceKey) {
  const required = SERVICE_SCOPE_MAP[serviceKey];
  if (!required) return false;
  const status = await getGoogleIntegrationStatus(uid);
  if (!status.connected) return false;
  const granted = new Set(status.scopes || []);
  return required.every((s) => granted.has(s));
}

async function authorizedGoogleFetch(uid, url, { requiredScopes = [], fetchOptions = {}, fetchFn = fetch } = {}) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || !parsed.hostname.endsWith(".googleapis.com")) {
    throw Object.assign(new Error("Only HTTPS *.googleapis.com requests are permitted."), {
      statusCode: 400,
    });
  }
  const { accessToken } = await getValidAccessToken(uid, { requiredScopes, fetchFn });
  const headers = {
    ...(fetchOptions.headers || {}),
    Authorization: `Bearer ${accessToken}`,
  };
  return fetchFn(parsed.toString(), {
    ...fetchOptions,
    headers,
  });
}

function isValidEmailAddress(email) {
  const clean = String(email || "").trim();
  if (!clean || clean.length > 254 || /[\r\n]/.test(clean)) return false;
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(clean);
}

function toBase64Url(str) {
  return Buffer.from(str, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function sendGmailMessage(uid, { to, subject, body, fetchFn = fetch } = {}) {
  const cleanTo = clipInline(to, 254);
  const cleanSubject = clipInline(subject || "", 200).replace(/[\r\n]+/g, " ").trim();
  const cleanBody = clip(body || "", 16000);

  if (!isValidEmailAddress(cleanTo)) {
    throw Object.assign(new Error("A valid recipient email address is required."), { statusCode: 400 });
  }
  if (!cleanSubject) {
    throw Object.assign(new Error("Email subject is required."), { statusCode: 400 });
  }
  if (!cleanBody) {
    throw Object.assign(new Error("Email body cannot be empty."), { statusCode: 400 });
  }

  const status = await getGoogleIntegrationStatus(uid);
  if (!status.connected) {
    throw Object.assign(
      new Error("Google Workspace is not connected. Please connect Gmail Send in Settings -> Integrations."),
      { statusCode: 403, code: "GOOGLE_NOT_CONNECTED" }
    );
  }
  const granted = new Set(status.scopes || []);
  const required = SERVICE_SCOPE_MAP.gmail_send;
  if (!required.every((s) => granted.has(s))) {
    throw Object.assign(
      new Error("Gmail Send permission is not enabled. Reconnect Google with Gmail Send in Settings -> Integrations."),
      { statusCode: 403, code: "GMAIL_SEND_SCOPE_MISSING" }
    );
  }

  const rawMime = [
    `To: ${cleanTo}`,
    `Subject: ${cleanSubject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "",
    cleanBody,
  ].join("\r\n");

  const resp = await authorizedGoogleFetch(
    uid,
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      requiredScopes: required,
      fetchFn,
      fetchOptions: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raw: toBase64Url(rawMime) }),
      },
    }
  );

  const payload = await resp.json().catch(() => null);
  if (!resp.ok || !payload?.id) {
    throw Object.assign(
      new Error(payload?.error?.message || `Gmail send failed (${resp.status}).`),
      { statusCode: resp.status || 502, code: "GMAIL_SEND_FAILED" }
    );
  }

  return {
    verified: true,
    messageId: payload.id,
    threadId: payload.threadId || null,
    to: cleanTo,
    subject: cleanSubject,
    href: "/settings",
  };
}

module.exports = {
  getIntegrationStatus,
  hasRequiredScopes,
  authorizedGoogleFetch,
  isValidEmailAddress,
  sendGmailMessage,
};
