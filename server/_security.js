"use strict";

/**
 * Centralized Security Utilities & Monitoring for Learning Allied
 *
 * Provides:
 * - Constant-time secret comparison (timingSafeEqualStr)
 * - SSRF-safe external URL validation (isSafeExternalUrl)
 * - Log/metadata redaction for tokens, keys, passwords, and PII (sanitizeLogMeta)
 * - Structured security event logging + optional Firestore persistence (logSecurityEvent)
 */

const crypto = require("crypto");

const SENSITIVE_KEY_RE =
  /(authorization|cookie|token|secret|password|passwd|api[-_]?key|private[-_]?key|credential|session)/i;

const PRIVATE_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?|\[?fe80:.*|\[?fc[0-9a-f]{2}:.*|\[?fd[0-9a-f]{2}:.*|.*\.local|.*\.internal)$/i;

/**
 * Constant-time string comparison via SHA-256 digests so lengths never leak.
 */
function timingSafeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Extracts best-effort client IP from Vercel/Node headers.
 */
function getClientIp(req) {
  if (!req || !req.headers) return "unknown";
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim().slice(0, 64);
  }
  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim().slice(0, 64);
  }
  return String(req.socket?.remoteAddress || "unknown").slice(0, 64);
}

/**
 * Validates that a URL is HTTPS and does not target private/loopback/link-local
 * IP ranges or internal hostnames (SSRF mitigation).
 */
function isSafeExternalUrl(rawUrl) {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase();
  if (!host || PRIVATE_HOST_RE.test(host)) return false;

  // Block 172.16.0.0/12 (172.16.x.x - 172.31.x.x)
  const m172 = host.match(/^172\.(\d+)\.\d+\.\d+$/);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return false;
  }

  // Block decimal/hex/octal IP obfuscation (e.g., http://2130706433)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return false;

  return true;
}

/**
 * Recursively redacts sensitive keys and Bearer/JWT tokens from log metadata.
 */
function sanitizeLogMeta(value, depth = 0) {
  if (depth > 4) return "[MAX_DEPTH]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    return value
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
      .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, "[REDACTED_JWT]")
      .slice(0, 500);
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogMeta(item, depth + 1));
  }
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 30)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeLogMeta(v, depth + 1);
      }
    }
    return out;
  }
  return String(value).slice(0, 120);
}

/**
 * Logs a structured security event. High/critical events can optionally be
 * persisted to Firestore `security_events` (best-effort, non-blocking).
 */
function logSecurityEvent({
  type = "security_event",
  severity = "info",
  uid = null,
  ip = null,
  route = null,
  detail = null,
  persist = false,
} = {}) {
  const entry = {
    ts: new Date().toISOString(),
    tag: "SECURITY_EVENT",
    type: String(type).slice(0, 80),
    severity: ["info", "warn", "high", "critical"].includes(severity) ? severity : "info",
    uid: uid ? String(uid).slice(0, 128) : null,
    ip: ip ? String(ip).slice(0, 64) : null,
    route: route ? String(route).slice(0, 120) : null,
    detail: detail ? sanitizeLogMeta(detail) : null,
  };

  if (entry.severity === "critical" || entry.severity === "high") {
    console.error("[SECURITY_EVENT]", JSON.stringify(entry));
  } else if (entry.severity === "warn") {
    console.warn("[SECURITY_EVENT]", JSON.stringify(entry));
  } else {
    console.log("[SECURITY_EVENT]", JSON.stringify(entry));
  }

  if (
    persist &&
    process.env.NODE_ENV !== "test" &&
    (process.env.FIREBASE_SERVICE_ACCOUNT ||
      process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
      process.env.GOOGLE_ADMIN_SA)
  ) {
    try {
      const { firestore, adminSdk } = require("./_admin");
      const db = firestore();
      db.collection("security_events")
        .add({
          ...entry,
          createdAt: adminSdk().firestore.FieldValue.serverTimestamp(),
        })
        .catch(() => {});
    } catch {
      // Never throw from security telemetry
    }
  }

  return entry;
}

module.exports = {
  timingSafeEqualStr,
  getClientIp,
  isSafeExternalUrl,
  sanitizeLogMeta,
  logSecurityEvent,
};
