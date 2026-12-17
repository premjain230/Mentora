/**
 * JARVIS AI Provider Abstraction
 *
 * Separates capability selection across:
 *   - generalReasoning (Gemini primary -> Groq controlled fallback)
 *   - toolOrchestration (Gemini native function calling -> structured JSON fallback)
 *   - realtimeVoice (Gemini Live ephemeral token; never spoofs text fallback as live voice)
 *   - speechRecognition / speechSynthesis (Live native audio or browser Web Speech API)
 *
 * Reuses server/_ai.js so existing normal Gemini chat is untouched.
 */

const { GoogleGenAI } = require("@google/genai");
const {
  aiComplete,
  aiStream,
  extractJson,
  cleanEnvValue,
  isUsableKey,
  sanitizeKey,
  resolveGeminiModel,
  convertMessagesToGemini,
  getTimeoutMs,
  generateRequestId,
  logAiEvent,
} = require("../_ai");

const DEFAULT_LIVE_MODEL = "models/gemini-2.5-flash-native-audio-preview-12-2025";
const CANDIDATE_LIVE_MODELS = [
  process.env.GEMINI_LIVE_MODEL,
  DEFAULT_LIVE_MODEL,
  "models/gemini-2.0-flash-live-001",
  "models/gemini-2.0-flash-exp",
  "models/gemini-2.0-flash",
].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

function getProviderCapabilities() {
  const hasGemini = isUsableKey(process.env.GEMINI_API_KEY);
  const hasGroq = isUsableKey(process.env.GROQ_API_KEY);
  return {
    generalReasoning: {
      primary: "gemini",
      fallback: hasGroq ? "groq" : null,
      available: hasGemini || hasGroq,
    },
    toolOrchestration: {
      primary: hasGemini ? "gemini_native_tools" : hasGroq ? "groq_structured_tools" : null,
      fallback: hasGroq ? "groq_structured_tools" : null,
      available: hasGemini || hasGroq,
    },
    realtimeVoice: {
      provider: hasGemini ? "gemini_live" : null,
      available: hasGemini,
      note: hasGemini
        ? "Gemini Live low-latency bidirectional audio"
        : "Live voice requires GEMINI_API_KEY; browser speech fallback or text remains available.",
    },
    speechRecognition: {
      primary: hasGemini ? "gemini_live_audio_transcription" : "browser_web_speech",
      fallback: "browser_web_speech",
    },
    speechSynthesis: {
      primary: hasGemini ? "gemini_live_native_audio" : "browser_speech_synthesis",
      fallback: "browser_speech_synthesis",
    },
  };
}

/**
 * Generates a text or structured JSON response using Gemini primary + Groq fallback.
 */
async function generateCompletion({
  messages,
  json = false,
  temperature = 0.35,
  maxTokens = 1800,
  timeoutMs,
  apiRoute = "/api/jarvis/message",
  requestId = generateRequestId(),
}) {
  const usageOut = {};
  const metaOut = {};
  const result = await aiComplete({
    messages,
    json,
    temperature,
    maxTokens,
    timeoutMs,
    usageOut,
    metaOut,
    requestId,
    apiRoute,
  });
  return {
    content: result,
    provider: metaOut.provider || "gemini",
    model: metaOut.model || resolveGeminiModel(),
    fallbackUsed: Boolean(metaOut.fallbackUsed),
    usage: usageOut,
    requestId,
  };
}

/**
 * Streams a conversational text response with automatic Gemini -> Groq failover.
 */
async function streamCompletion({
  messages,
  temperature = 0.4,
  maxTokens = 1800,
  timeoutMs,
  signal,
  apiRoute = "/api/jarvis/stream",
  requestId = generateRequestId(),
}) {
  const metaOut = {};
  const upstream = await aiStream({
    messages,
    temperature,
    maxTokens,
    timeoutMs,
    signal,
    metaOut,
    requestId,
    apiRoute,
  });
  return {
    stream: upstream,
    metaOut,
    requestId,
  };
}

/**
 * Attempts native Gemini function calling via REST v1beta.
 * Returns { text, toolCalls: [{ id, name, args }], provider, model, usage } or throws on failure.
 */
async function callGeminiWithTools({
  messages,
  functionDeclarations,
  temperature = 0.25,
  maxTokens = 1800,
  timeoutMs,
  requestId = generateRequestId(),
}) {
  const apiKey = cleanEnvValue(process.env.GEMINI_API_KEY);
  if (!isUsableKey(apiKey)) {
    throw Object.assign(new Error("GEMINI_API_KEY is not configured."), {
      statusCode: 503,
      provider: "gemini",
    });
  }

  const targetModel = resolveGeminiModel();
  const { systemParts, contents } = convertMessagesToGemini(messages);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    targetModel
  )}:generateContent`;

  const body = {
    contents,
    generationConfig: {
      temperature: Math.max(0, Math.min(1, Number(temperature) || 0.25)),
      maxOutputTokens: Math.max(256, Math.min(4096, Number(maxTokens) || 1800)),
    },
    ...(systemParts.length > 0 ? { systemInstruction: { parts: systemParts } } : {}),
    ...(Array.isArray(functionDeclarations) && functionDeclarations.length > 0
      ? {
          tools: [{ functionDeclarations }],
          toolConfig: { functionCallingConfig: { mode: "AUTO" } },
        }
      : {}),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), getTimeoutMs("gemini", timeoutMs));
  try {
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const raw = await resp.text();
    if (!resp.ok) {
      throw Object.assign(
        new Error(sanitizeKey(`Gemini tool call failed (${resp.status}): ${raw.slice(0, 240)}`, apiKey)),
        { statusCode: resp.status, provider: "gemini" }
      );
    }
    const parsed = JSON.parse(raw);
    const candidate = parsed?.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const textParts = [];
    const toolCalls = [];

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (typeof part?.text === "string" && part.text.trim()) {
        textParts.push(part.text);
      }
      if (part?.functionCall && typeof part.functionCall.name === "string") {
        toolCalls.push({
          id: `fc_${Date.now().toString(36)}_${i}`,
          name: part.functionCall.name,
          args:
            part.functionCall.args && typeof part.functionCall.args === "object"
              ? part.functionCall.args
              : {},
        });
      }
    }

    const usageMeta = parsed?.usageMetadata || {};
    return {
      text: textParts.join("\n").trim(),
      toolCalls,
      provider: "gemini",
      model: targetModel,
      fallbackUsed: false,
      usage: {
        promptTokens: usageMeta.promptTokenCount || 0,
        completionTokens: usageMeta.candidatesTokenCount || 0,
        totalTokens: usageMeta.totalTokenCount || 0,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Provider-agnostic tool orchestration turn:
 * 1. Tries Gemini native function calling.
 * 2. On recoverable failure or missing Gemini key, falls back to structured JSON
 *    tool routing via aiComplete (Groq/Gemini) so tools still work reliably.
 */
async function runToolPlanningTurn({
  systemPrompt,
  messages,
  toolDeclarations,
  requestId = generateRequestId(),
}) {
  const fullMessages = [{ role: "system", content: systemPrompt }, ...messages];

  if (isUsableKey(process.env.GEMINI_API_KEY)) {
    try {
      return await callGeminiWithTools({
        messages: fullMessages,
        functionDeclarations: toolDeclarations,
        requestId,
      });
    } catch (err) {
      logAiEvent("warn", "JARVIS_GEMINI_TOOLS_FALLBACK", {
        requestId,
        reason: err?.message || "Gemini tool call failed",
      });
    }
  }

  // Controlled fallback: structured JSON planning turn via aiComplete (Groq or Gemini JSON)
  const toolCatalogText = (toolDeclarations || [])
    .map((t) => `- ${t.name}: ${t.description} | params: ${JSON.stringify(t.parameters?.properties || {})}`)
    .join("\n");

  const fallbackPrompt = `${systemPrompt}

AVAILABLE TOOLS:
${toolCatalogText}

Respond in strict JSON (no markdown fences):
{
  "toolCalls": [
    { "name": "tool_name", "args": { ... } }
  ],
  "reply": "Direct helpful response if no toolCalls are needed, or empty string if calling tools."
}`;

  const res = await generateCompletion({
    messages: [{ role: "system", content: fallbackPrompt }, ...messages],
    json: true,
    temperature: 0.2,
    maxTokens: 1600,
    requestId,
    apiRoute: "/api/jarvis/message:tool_fallback",
  });

  const parsed = typeof res.content === "object" ? res.content : extractJson(String(res.content || ""));
  const toolCalls = Array.isArray(parsed?.toolCalls)
    ? parsed.toolCalls
        .filter((tc) => tc && typeof tc.name === "string")
        .slice(0, 5)
        .map((tc, idx) => ({
          id: `fb_${Date.now().toString(36)}_${idx}`,
          name: tc.name.trim(),
          args: tc.args && typeof tc.args === "object" ? tc.args : {},
        }))
    : [];

  return {
    text: typeof parsed?.reply === "string" ? parsed.reply.trim() : "",
    toolCalls,
    provider: res.provider,
    model: res.model,
    fallbackUsed: true,
    usage: res.usage,
  };
}

/**
 * Provisions a short-lived Gemini Live ephemeral token for JARVIS voice mode.
 * Never exposes GEMINI_API_KEY and never pretends a non-live provider supports live audio.
 */
async function provisionJarvisVoiceToken({
  voiceName = "Puck",
  systemInstruction = "",
  functionDeclarations = [],
  customGenAiClient,
  apiKey,
} = {}) {
  const activeKey = cleanEnvValue(apiKey || process.env.GEMINI_API_KEY);
  if (!isUsableKey(activeKey)) {
    const err = new Error("Gemini Live voice is unavailable because GEMINI_API_KEY is not configured.");
    err.statusCode = 503;
    err.code = "VOICE_PROVIDER_UNAVAILABLE";
    throw err;
  }

  const now = Date.now();
  const expireTime = new Date(now + 30 * 60 * 1000).toISOString();
  const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString();

  const ai =
    customGenAiClient ||
    new GoogleGenAI({
      apiKey: activeKey,
      httpOptions: { apiVersion: "v1alpha" },
    });

  let lastErr = null;
  for (const activeModel of CANDIDATE_LIVE_MODELS) {
    const tokenConfig = {
      uses: 1,
      expireTime,
      newSessionExpireTime,
      liveConnectConstraints: {
        model: activeModel,
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: voiceName || "Puck",
              },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          ...(Array.isArray(functionDeclarations) && functionDeclarations.length > 0
            ? { tools: [{ functionDeclarations }] }
            : {}),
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
        throw new Error("Gemini Live responded without an ephemeral token.");
      }
      const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(
        tokenName
      )}`;
      return {
        token: tokenName,
        model: activeModel,
        voiceName: voiceName || "Puck",
        expiresAt: expireTime,
        newSessionExpiresAt: newSessionExpireTime,
        wsUrl,
        provider: "gemini_live",
      };
    } catch (err) {
      lastErr = err;
      const status = err?.status || err?.statusCode;
      if (status && status !== 404 && status !== 400) break;
    }
  }

  const sanitized = sanitizeKey(lastErr?.message || String(lastErr), activeKey);
  const err = new Error(sanitized || "Could not provision Gemini Live voice token.");
  err.statusCode = lastErr?.status || lastErr?.statusCode || 503;
  err.code = "VOICE_TOKEN_FAILED";
  throw err;
}

module.exports = {
  getProviderCapabilities,
  generateCompletion,
  streamCompletion,
  callGeminiWithTools,
  runToolPlanningTurn,
  provisionJarvisVoiceToken,
};
