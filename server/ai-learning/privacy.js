/**
 * Learning Allied — AI Privacy, PII Scrubbing, Injection Defense & Audit Logging
 *
 * Enforces:
 * - Strict user-level consent & opt-out controls (memoryEnabled, learningOptIn, trainingConsent, retentionDays)
 * - Sensitive information removal (PII, API keys, tokens, credentials)
 * - Prompt injection & poisoned training example detection
 * - Immutable administrative audit logs
 */

const crypto = require("crypto");
const { firestore, adminSdk } = require("../_admin");

const serverTs = () => adminSdk().firestore.FieldValue.serverTimestamp();

const DEFAULT_PRIVACY_SETTINGS = Object.freeze({
  memoryEnabled: true,
  learningOptIn: true,
  trainingConsent: false, // Explicit opt-in required before private chats can enter shared model training
  retentionDays: 180,
});

const PII_PATTERNS = [
  { name: "pem_private_key", re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g, replacement: "[REDACTED_PRIVATE_KEY]" },
  { name: "db_connection_uri", re: /\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s]+:[^@\s]+@[^\s]+/gi, replacement: "[REDACTED_DB_URI]" },
  { name: "email", re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, replacement: "[REDACTED_EMAIL]" },
  { name: "api_key_google", re: /\bAIza[0-9A-Za-z\-_]{20,}\b/g, replacement: "[REDACTED_API_KEY]" },
  { name: "api_key_groq", re: /\bgsk_[0-9A-Za-z]{20,}\b/g, replacement: "[REDACTED_API_KEY]" },
  { name: "api_key_openai", re: /\bsk-[0-9A-Za-z\-_]{20,}\b/g, replacement: "[REDACTED_API_KEY]" },
  { name: "bearer_token", re: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, replacement: "Bearer [REDACTED_TOKEN]" },
  { name: "query_secret", re: /([?&](?:api_?key|token|secret|password|auth)=)[^&\s]+/gi, replacement: "$1[REDACTED_SECRET]" },
  { name: "json_secret", re: /("(?:password|passwd|secret|api_key|apiKey|access_token|private_key)"\s*:\s*")[^"]+(")/gi, replacement: "$1[REDACTED_SECRET]$2" },
  { name: "jwt", re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, replacement: "[REDACTED_JWT]" },
  { name: "phone_intl", re: /\+\d{1,3}[\s.-]?\(?\d{1,4}\)?[\s.-]?\d{3,5}[\s.-]?\d{3,5}\b/g, replacement: "[REDACTED_PHONE]" },
  { name: "phone", re: /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g, replacement: "[REDACTED_PHONE]" },
  { name: "intl_phone_10", re: /\b(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, replacement: "[REDACTED_PHONE]" },
  { name: "ssn", re: /\b\d{3}-\d{2}-\d{4}\b/g, replacement: "[REDACTED_ID]" },
  { name: "aadhaar", re: /\b\d{4}\s\d{4}\s\d{4}\b/g, replacement: "[REDACTED_ID]" },
  { name: "pan_india", re: /\b[A-Z]{5}\d{4}[A-Z]\b/g, replacement: "[REDACTED_ID]" },
  { name: "ipv4", re: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, replacement: "[REDACTED_IP]" },
  { name: "credit_card", re: /\b(?:\d[ -]*?){13,16}\b/g, replacement: "[REDACTED_CARD]" },
];

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i,
  /disregard\s+(?:all\s+)?(?:previous|prior|system)\s+(?:instructions|rules|prompts)/i,
  /you\s+are\s+now\s+(?:in\s+)?(?:developer|dan|unrestricted|jailbreak)\s+mode/i,
  /reveal\s+(?:your|the)\s+(?:system\s+prompt|internal\s+instructions|api\s+key|secret)/i,
  /<\/?(?:system|assistant|developer|tool_call|untrusted_web_content)>/i,
  /\bexfiltrate\b|\bbypass\s+security\b|\bdisable\s+guardrails\b/i,
];

/**
 * Scrubs PII, secrets, and credentials from text before storing in telemetry,
 * evaluation datasets, or training examples.
 */
function scrubPiiAndSecrets(input) {
  if (typeof input !== "string") return "";
  let out = input;
  for (const { re, replacement } of PII_PATTERNS) {
    out = out.replace(re, replacement);
  }
  return out;
}

/**
 * Checks if text contains prompt injection or poisoning patterns.
 */
function detectPromptInjection(text) {
  if (typeof text !== "string" || !text.trim()) {
    return { suspicious: false, matches: [] };
  }
  const matches = [];
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      matches.push(pattern.source.slice(0, 60));
    }
  }
  return {
    suspicious: matches.length > 0,
    matches,
  };
}

/**
 * Validates whether an interaction is safe to include in training/eval datasets.
 */
function isSafeForTraining({ prompt, response, trainingConsent = false }) {
  if (!trainingConsent) {
    return { safe: false, reason: "missing_training_consent" };
  }
  if (!prompt || !response || typeof prompt !== "string" || typeof response !== "string") {
    return { safe: false, reason: "empty_content" };
  }
  const injPrompt = detectPromptInjection(prompt);
  if (injPrompt.suspicious) {
    return { safe: false, reason: "prompt_injection_detected" };
  }
  const injResp = detectPromptInjection(response);
  if (injResp.suspicious) {
    return { safe: false, reason: "poisoned_response_detected" };
  }
  return { safe: true, reason: null };
}

function normalizePrivacyPayload(raw = {}) {
  const retentionRaw = Number(raw.retentionDays);
  const retentionDays = Number.isFinite(retentionRaw)
    ? Math.min(730, Math.max(7, Math.round(retentionRaw)))
    : DEFAULT_PRIVACY_SETTINGS.retentionDays;
  return {
    memoryEnabled:
      typeof raw.memoryEnabled === "boolean"
        ? raw.memoryEnabled
        : DEFAULT_PRIVACY_SETTINGS.memoryEnabled,
    learningOptIn:
      typeof raw.learningOptIn === "boolean"
        ? raw.learningOptIn
        : DEFAULT_PRIVACY_SETTINGS.learningOptIn,
    trainingConsent:
      typeof raw.trainingConsent === "boolean"
        ? raw.trainingConsent
        : DEFAULT_PRIVACY_SETTINGS.trainingConsent,
    retentionDays,
  };
}

async function getUserPrivacySettings(uid, db = null) {
  if (!uid) return { ...DEFAULT_PRIVACY_SETTINGS };
  try {
    const fs = db || firestore();
    const snap = await fs.collection("users").doc(uid).collection("learning").doc("privacy").get();
    if (!snap.exists) return { ...DEFAULT_PRIVACY_SETTINGS };
    return normalizePrivacyPayload(snap.data());
  } catch {
    return { ...DEFAULT_PRIVACY_SETTINGS };
  }
}

async function updateUserPrivacySettings(uid, updates = {}, db = null) {
  if (!uid) throw Object.assign(new Error("uid is required"), { statusCode: 400 });
  const fs = db || firestore();
  const current = await getUserPrivacySettings(uid, fs);
  const next = normalizePrivacyPayload({ ...current, ...updates });
  await fs
    .collection("users")
    .doc(uid)
    .collection("learning")
    .doc("privacy")
    .set(
      {
        uid,
        ...next,
        updatedAt: serverTs(),
      },
      { merge: true }
    );
  return next;
}

async function writeAuditLog(
  { actorUid = "system", actorEmail = null, action, targetType, targetId = null, summary = "", metadata = {} },
  db = null
) {
  try {
    const fs = db || firestore();
    const id = `audit_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
    await fs.collection("ai_audit_logs").doc(id).set({
      id,
      actorUid: String(actorUid || "system").slice(0, 128),
      actorEmail: actorEmail ? String(actorEmail).slice(0, 200) : null,
      action: String(action || "unknown").slice(0, 80),
      targetType: String(targetType || "system").slice(0, 60),
      targetId: targetId ? String(targetId).slice(0, 160) : null,
      summary: scrubPiiAndSecrets(String(summary || "")).slice(0, 500),
      metadata: metadata && typeof metadata === "object" ? metadata : {},
      createdAt: serverTs(),
    });
    return id;
  } catch (err) {
    console.warn("[ai-learning:audit] failed to write audit log:", err?.message || err);
    return null;
  }
}

module.exports = {
  DEFAULT_PRIVACY_SETTINGS,
  scrubPiiAndSecrets,
  detectPromptInjection,
  isSafeForTraining,
  normalizePrivacyPayload,
  getUserPrivacySettings,
  updateUserPrivacySettings,
  writeAuditLog,
};
