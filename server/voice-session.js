// server/voice-session.js
// Dedicated backend handler for Learning Allied Gemini Live Voice session initialization.
//
// Responsibilities:
// 1. Verify user authentication via Firebase ID Token (Bearer token).
// 2. Enforce strict rate limiting to prevent token generation abuse.
// 3. Provision a short-lived ephemeral token using the official Google Gen AI SDK (@google/genai).
// 4. Lock down session constraints (model, audio modality, voice, system prompt, session resumption, context compression).
// 5. Fail closed if ephemeral credentials cannot be provisioned.
// 6. NEVER expose the permanent GEMINI_API_KEY to the client.
// 7. Zero interaction with or modification of existing text chat or Groq fallback.

const { GoogleGenAI } = require("@google/genai");
const { applyCors, rateLimit, readJsonBody, sendError } = require("./_shared");
const { verifyIdToken } = require("./_admin");
const { buildUserProfileContext } = require("./workspace/profile");
const {
  reserveCredits,
  settleCredits,
  releaseCreditReservation,
} = require("./_credits");

const DEFAULT_LIVE_MODEL = "models/gemini-2.5-flash-native-audio-preview-12-2025";
const ALLOWED_VOICES = new Set([
  "Sulafat",
  "Zephyr",
  "Leda",
  "Achird",
  "Aoede",
  "Kore",
  "Puck",
  "Charon",
  "Fenrir",
]);
const DEFAULT_NATURAL_VOICE = "Sulafat";
const CANDIDATE_LIVE_MODELS = [
  process.env.GEMINI_LIVE_MODEL,
  DEFAULT_LIVE_MODEL,
  "models/gemini-2.0-flash-live-001",
  "models/gemini-2.0-flash-exp",
  "models/gemini-2.0-flash",
].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);
const VOICE_INIT_RATE_LIMIT = { name: "voice-session-init", limit: 5 }; // max 5 per minute per IP

/**
 * Validates and retrieves the server-side GEMINI_API_KEY.
 */
function getGeminiApiKey() {
  const key = process.env.GEMINI_API_KEY;
  if (!key || typeof key !== "string") return null;
  const cleaned = key.trim().replace(/^["']|["']$/g, "");
  if (!cleaned || cleaned === "[SENSITIVE]" || cleaned.length < 5) {
    return null;
  }
  return cleaned;
}

/**
 * Strips secret API keys from error messages or logs.
 */
function sanitizeKey(text, key) {
  if (!text || typeof text !== "string") return text;
  if (!key || typeof key !== "string" || key.length < 6) return text;
  return text.split(key).join("[REDACTED_API_KEY]");
}

/**
 * Creates an ephemeral token using Google Gen AI SDK.
 * Exported for independent unit testing and dependency injection.
 */
async function createEphemeralToken({ apiKey, model, customGenAiClient, userProfileContext = "", voiceName = DEFAULT_NATURAL_VOICE } = {}) {
  const activeKey = apiKey || getGeminiApiKey();
  const safeVoice = ALLOWED_VOICES.has(voiceName) ? voiceName : DEFAULT_NATURAL_VOICE;
  if (!activeKey) {
    const err = new Error("GEMINI_API_KEY is not configured or invalid on the server.");
    err.statusCode = 503;
    err.code = "API_KEY_UNAVAILABLE";
    throw err;
  }

  const modelsToTry = model ? [model] : CANDIDATE_LIVE_MODELS;
  const now = Date.now();
  const expireTime = new Date(now + 30 * 60 * 1000).toISOString();          // 30-minute session duration ceiling
  const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString(); // 2-minute connection window

  // Ephemeral authTokens.create() is only available on v1alpha
  const ai = customGenAiClient || new GoogleGenAI({
    apiKey: activeKey,
    httpOptions: { apiVersion: "v1alpha" },
  });

  let lastRawErr = null;
  for (const activeModel of modelsToTry) {
    const tokenConfig = {
      uses: 1, // Single initial use; resuming a Live API session does not count as a use per official API specs
      expireTime: expireTime,
      newSessionExpireTime: newSessionExpireTime,
      liveConnectConstraints: {
        model: activeModel,
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: safeVoice,
              },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: {
            parts: [
              {
                text: `You are Learning Allied voice tutor, a crisp, helpful conversational tutor for students.
SPEECH BREVITY RULE: Keep replies concise, natural, and spoken-friendly — typically 1 to 3 short sentences. Speak in a warm, natural, human conversational cadence without robotic phrasing. Never read out long lists, markdown formatting, or walls of text unprompted. Only expand briefly when the user specifically asks a deep question or requests a step-by-step walkthrough.${
                  userProfileContext ? `\n\nPersonalize your tone, examples, and guidance using this learner profile:\n${userProfileContext}` : ""
                }`,
              },
            ],
          },
          sessionResumption: {},
          contextWindowCompression: {
            slidingWindow: {},
          },
        },
      },
    };

    try {
      const tokenResponse = await ai.authTokens.create({ config: tokenConfig });
      const tokenName = tokenResponse && (tokenResponse.name || tokenResponse.token);
      if (!tokenName) {
        throw new Error("Gemini API responded without a valid token identifier.");
      }

      const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(tokenName)}`;

      return {
        token: tokenName,
        model: activeModel,
        expiresAt: expireTime,
        newSessionExpiresAt: newSessionExpireTime,
        wsUrl: wsUrl,
      };
    } catch (rawErr) {
      lastRawErr = rawErr;
      const status = rawErr && (rawErr.status || rawErr.statusCode);
      // Only retry with fallback models when the failure looks model-specific (404 / 400); fail fast on auth/rate errors
      if (status && status !== 404 && status !== 400) {
        break;
      }
    }
  }

  const sanitizedMsg = sanitizeKey(lastRawErr && lastRawErr.message ? lastRawErr.message : String(lastRawErr), activeKey);
  const rawStatus = lastRawErr && (lastRawErr.status || lastRawErr.statusCode);
  const err = new Error(sanitizedMsg);
  // Never propagate upstream Google 401/403 as HTTP 401 (which clients treat as logged-out Firebase auth)
  err.statusCode = rawStatus && rawStatus !== 401 && rawStatus !== 403 ? rawStatus : 503;
  err.code = (lastRawErr && lastRawErr.code) || "TOKEN_GENERATION_FAILED";
  throw err;
}

/**
 * Main HTTP Handler for /api/voice-session.
 */
async function handler(req, res, { customVerifier, customTokenCreator } = {}) {
  if (!applyCors(req, res, ["POST", "OPTIONS"])) return;

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  // 1. Verify Authentication (Firebase ID Token)
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return res.status(401).json({ error: "Authentication required. Please sign in to use voice mode." });
  }

  const verifier = customVerifier || verifyIdToken;
  let decoded;
  try {
    decoded = await verifier(token);
  } catch (authErr) {
    console.error("[voice-session] Auth verification failed:", authErr && authErr.message ? authErr.message : authErr);
    return res.status(401).json({ error: "Invalid or expired authentication token. Please sign in again." });
  }

  if (!decoded || !decoded.uid) {
    return res.status(401).json({ error: "Unauthorized. Valid student account required." });
  }

  // 2. Enforce Rate Limiting
  if (!rateLimit(req, res, VOICE_INIT_RATE_LIMIT)) return;

  // 3. Parse and validate JSON body (optional parameters such as voiceName if permitted)
  let requestedVoice = DEFAULT_NATURAL_VOICE;
  try {
    const parsedBody = await readJsonBody(req);
    if (parsedBody && typeof parsedBody.voiceName === "string" && ALLOWED_VOICES.has(parsedBody.voiceName)) {
      requestedVoice = parsedBody.voiceName;
    }
  } catch (_) {
    // Non-fatal if body is empty or malformed; voice session uses defaults
  }

  const voiceCreditReqId = `voice_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const reservation = await reserveCredits(decoded.uid, decoded, {
    estimatedTokens: 10_000,
    requestId: voiceCreditReqId,
    source: "voice-session",
    ttlMs: 30 * 60 * 1000, // 30-min voice reservation window for actual reconciliation
  }).catch(() => ({ allowed: true }));
  if (!reservation.allowed) {
    return res.status(reservation.status || 429).json({
      error: reservation.error || "Insufficient credits for a voice session.",
    });
  }

  // 4. Provision Ephemeral Token (personalized with user's profile)
  const userProfileContext = await buildUserProfileContext(decoded.uid).catch(() => "");
  const tokenCreator = customTokenCreator || createEphemeralToken;
  try {
    const sessionData = await tokenCreator({ userProfileContext, voiceName: requestedVoice });
    // Keep reservation open until reconciled with actual session usage (or released on expiry).
    // Returns creditReservationId so the client/transcript endpoint can settle exact tokens.
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    return res.status(200).json({ ...sessionData, creditReservationId: voiceCreditReqId });
  } catch (err) {
    await releaseCreditReservation(decoded.uid, voiceCreditReqId, "voice_provision_failed").catch(() => {});
    const activeKey = getGeminiApiKey();
    const statusCode = err.statusCode || 503;
    const rawMsg = err && err.message ? err.message : String(err);
    const sanitizedMsg = sanitizeKey(rawMsg, activeKey);
    console.error(`[voice-session] Ephemeral token provision failed (HTTP ${statusCode}):`, sanitizedMsg);

    return res.status(statusCode).json({
      error: "Voice session initialization unavailable. Ephemeral credentials could not be provisioned.",
    });
  }
}

module.exports = handler;
module.exports.createEphemeralToken = createEphemeralToken;
module.exports.getGeminiApiKey = getGeminiApiKey;
module.exports.sanitizeKey = sanitizeKey;
module.exports.DEFAULT_LIVE_MODEL = DEFAULT_LIVE_MODEL;
