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

async function assertGoogleServiceScope(uid, serviceKeys) {
  const status = await getGoogleIntegrationStatus(uid);
  if (!status.connected) {
    throw Object.assign(
      new Error("Google Workspace is not connected. Connect it in Settings -> Integrations."),
      { statusCode: 403, code: "GOOGLE_NOT_CONNECTED" }
    );
  }
  const granted = new Set(status.scopes || []);
  const keys = Array.isArray(serviceKeys) ? serviceKeys : [serviceKeys];
  const matched = keys.some((k) => {
    const reqs = SERVICE_SCOPE_MAP[k];
    return reqs && reqs.every((s) => granted.has(s));
  });
  if (!matched) {
    throw Object.assign(
      new Error(`Required Google permission (${keys.join(" or ")}) is not enabled. Reconnect in Settings -> Integrations.`),
      { statusCode: 403, code: "GOOGLE_SCOPE_MISSING" }
    );
  }
  return status;
}

async function listCalendarEvents(uid, { timeMin, timeMax, maxResults = 15, fetchFn = fetch } = {}) {
  await assertGoogleServiceScope(uid, ["calendar_readonly", "calendar_events"]);
  const url = new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", String(Math.min(25, Math.max(1, Number(maxResults) || 15))));
  url.searchParams.set("timeMin", timeMin || new Date().toISOString());
  if (timeMax) url.searchParams.set("timeMax", timeMax);

  const resp = await authorizedGoogleFetch(uid, url.toString(), { fetchFn });
  const payload = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw Object.assign(new Error(payload?.error?.message || `Calendar list failed (${resp.status}).`), {
      statusCode: resp.status || 502,
    });
  }
  const events = (payload?.items || []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || "Untitled Event",
    start: ev.start?.dateTime || ev.start?.date || null,
    end: ev.end?.dateTime || ev.end?.date || null,
    location: ev.location || null,
    htmlLink: ev.htmlLink || null,
  }));
  return { events };
}

async function createCalendarEvent(uid, { summary, startIso, endIso, description = "", fetchFn = fetch } = {}) {
  await assertGoogleServiceScope(uid, ["calendar_events"]);
  const cleanSummary = clipInline(summary || "", 200);
  if (!cleanSummary || !startIso || !endIso) {
    throw Object.assign(new Error("Event summary, startIso, and endIso are required."), { statusCode: 400 });
  }
  const resp = await authorizedGoogleFetch(
    uid,
    "https://www.googleapis.com/calendar/v3/calendars/primary/events",
    {
      fetchFn,
      fetchOptions: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: cleanSummary,
          description: clip(description || "", 2000),
          start: { dateTime: startIso },
          end: { dateTime: endIso },
        }),
      },
    }
  );
  const payload = await resp.json().catch(() => null);
  if (!resp.ok || !payload?.id) {
    throw Object.assign(new Error(payload?.error?.message || `Calendar create failed (${resp.status}).`), {
      statusCode: resp.status || 502,
    });
  }
  return {
    verified: true,
    eventId: payload.id,
    summary: payload.summary,
    htmlLink: payload.htmlLink || null,
  };
}

async function searchDriveFiles(uid, { query = "", pageSize = 10, fetchFn = fetch } = {}) {
  await assertGoogleServiceScope(uid, ["drive_readonly", "drive_file"]);
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("pageSize", String(Math.min(20, Math.max(1, Number(pageSize) || 10))));
  url.searchParams.set("fields", "files(id,name,mimeType,modifiedTime,webViewLink)");
  const cleanQuery = clipInline(query || "", 120).replace(/'/g, "\\'");
  if (cleanQuery) {
    url.searchParams.set("q", `trashed = false and name contains '${cleanQuery}'`);
  } else {
    url.searchParams.set("q", "trashed = false");
  }
  const resp = await authorizedGoogleFetch(uid, url.toString(), { fetchFn });
  const payload = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw Object.assign(new Error(payload?.error?.message || `Drive search failed (${resp.status}).`), {
      statusCode: resp.status || 502,
    });
  }
  return { files: payload?.files || [] };
}

async function readGoogleDoc(uid, documentId, { fetchFn = fetch } = {}) {
  await assertGoogleServiceScope(uid, ["docs_readonly", "drive_readonly"]);
  const cleanId = clipInline(documentId || "", 120);
  if (!/^[a-zA-Z0-9_-]{8,120}$/.test(cleanId)) {
    throw Object.assign(new Error("Invalid Google Doc documentId."), { statusCode: 400 });
  }
  const resp = await authorizedGoogleFetch(
    uid,
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(cleanId)}`,
    { fetchFn }
  );
  const payload = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw Object.assign(new Error(payload?.error?.message || `Google Docs read failed (${resp.status}).`), {
      statusCode: resp.status || 502,
    });
  }
  const parts = [];
  for (const el of payload?.body?.content || []) {
    for (const pEl of el?.paragraph?.elements || []) {
      if (pEl?.textRun?.content) parts.push(pEl.textRun.content);
    }
  }
  return {
    documentId: payload.documentId || cleanId,
    title: payload.title || "Untitled Google Doc",
    textContent: clip(parts.join(""), 6000),
  };
}

module.exports = {
  getIntegrationStatus,
  hasRequiredScopes,
  authorizedGoogleFetch,
  isValidEmailAddress,
  sendGmailMessage,
  listCalendarEvents,
  createCalendarEvent,
  searchDriveFiles,
  readGoogleDoc,
};
