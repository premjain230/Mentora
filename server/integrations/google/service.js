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

module.exports = {
  getIntegrationStatus,
  hasRequiredScopes,
  authorizedGoogleFetch,
};
