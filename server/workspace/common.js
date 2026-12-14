const crypto = require("crypto");
const { applyCors, rateLimit, readJsonBody, sendError } = require("../_shared");
const {
  adminSdk,
  firestore,
  verifyIdToken,
  checkAndIncrementChat,
  getVerifiedEntitlement,
} = require("../_admin");

const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;

function isSafeId(value) {
  return typeof value === "string" && SAFE_ID_RE.test(value.trim());
}

function clip(value, max = 500) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\r/g, "").trim().slice(0, max);
}

function clipInline(value, max = 200) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanStringArray(arr, { maxItems = 20, maxLen = 120 } = {}) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const clean = clipInline(item, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function safeHttpsUrl(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString().slice(0, 1000);
    }
    return null;
  } catch {
    return null;
  }
}

function safeAvatarUrl(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return null;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(raw) && raw.length <= 65000) {
    return raw;
  }
  return safeHttpsUrl(raw);
}

function toIso(value) {
  if (!value) return null;
  try {
    if (typeof value.toDate === "function") {
      return value.toDate().toISOString();
    }
    if (typeof value.seconds === "number") {
      return new Date(value.seconds * 1000).toISOString();
    }
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  } catch {
    return null;
  }
}

function newId(prefix = "item") {
  if (typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(6).toString("hex")}`;
}

function serverTs() {
  return adminSdk().firestore.FieldValue.serverTimestamp();
}

function userRoot(uid) {
  if (!isSafeId(uid)) {
    throw Object.assign(new Error("Invalid user identifier."), { statusCode: 400 });
  }
  return firestore().collection("users").doc(uid);
}

async function authenticateRequest(req, res) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const decoded = await verifyIdToken(token);
  if (!decoded || !decoded.uid) {
    res.status(401).json({ error: "Not authenticated. Please sign in and try again." });
    return null;
  }
  return decoded;
}

async function recordActivity(uid, { workspace, action, entityId, entityTitle, summary, href }) {
  try {
    const id = newId("act");
    await userRoot(uid)
      .collection("workspaceActivity")
      .doc(id)
      .set({
        id,
        uid,
        workspace: clipInline(workspace, 32) || "research",
        action: clipInline(action, 60) || "updated",
        entityId: clipInline(entityId, 120),
        entityTitle: clipInline(entityTitle, 200),
        summary: clipInline(summary, 300),
        href: clipInline(href, 240) || "/home",
        createdAt: serverTs(),
      });
  } catch (err) {
    console.warn("[workspace:activity] failed:", err?.message || err);
  }
}

/**
 * Prevents duplicate project creation when clients retry with an idempotencyKey.
 */
async function findByIdempotencyKey(collectionRef, key) {
  const cleanKey = clipInline(key, 120);
  if (!cleanKey) return null;
  try {
    const snap = await collectionRef.where("idempotencyKey", "==", cleanKey).limit(1).get();
    if (!snap.empty) return snap.docs[0];
  } catch {
    return null;
  }
  return null;
}

module.exports = {
  applyCors,
  rateLimit,
  readJsonBody,
  sendError,
  authenticateRequest,
  checkAndIncrementChat,
  getVerifiedEntitlement,
  firestore,
  adminSdk,
  userRoot,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  cleanStringArray,
  safeHttpsUrl,
  safeAvatarUrl,
  toIso,
  newId,
  recordActivity,
  findByIdempotencyKey,
};
