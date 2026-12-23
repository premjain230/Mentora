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
  resolveGroqModel,
  selectGeminiModelForQuery,
  GEMINI_FAST_MODEL,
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
  model,
  skipGemini = false,
  apiRoute = "/api/jarvis/message",
  requestId = generateRequestId(),
}) {
  const usageOut = {};
  const metaOut = {};
  const useGroqDirectly = skipGemini && isUsableKey(process.env.GROQ_API_KEY);
  const result = await aiComplete({
    messages,
    ...(useGroqDirectly ? { provider: "groq", allowFallback: false } : { model }),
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
    provider: metaOut.provider || (useGroqDirectly ? "groq" : "gemini"),
    model: metaOut.model || (useGroqDirectly ? "llama-3.3-70b-versatile" : resolveGeminiModel(model)),
    fallbackUsed: useGroqDirectly || Boolean(metaOut.fallbackUsed),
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
  maxTokens = 1600,
  timeoutMs,
  modelOverride,
  requestId = generateRequestId(),
}) {
  const apiKey = cleanEnvValue(process.env.GEMINI_API_KEY);
  if (!isUsableKey(apiKey)) {
    throw Object.assign(new Error("GEMINI_API_KEY is not configured."), {
      statusCode: 503,
      provider: "gemini",
    });
  }

  const targetModel = modelOverride || resolveGeminiModel();
  const { systemParts, contents } = convertMessagesToGemini(messages);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    targetModel
  )}:generateContent`;

  const body = {
    contents,
    generationConfig: {
      temperature: Math.max(0, Math.min(1, Number(temperature) || 0.25)),
      maxOutputTokens: Math.max(256, Math.min(32768, Number(maxTokens) || 1600)),
    },
    ...(systemParts.length > 0 ? { systemInstruction: { parts: systemParts } } : {}),
    ...(Array.isArray(functionDeclarations) && functionDeclarations.length > 0
      ? {
          tools: [{ functionDeclarations }],
          toolConfig: { functionCallingConfig: { mode: "AUTO" } },
        }
      : {}),
  };

  const hasGroq = isUsableKey(process.env.GROQ_API_KEY);
  const effectiveTimeout = timeoutMs || (hasGroq ? Math.min(8000, getTimeoutMs("gemini")) : getTimeoutMs("gemini"));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), effectiveTimeout);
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
      if (resp.status === 404 && !modelOverride && targetModel !== GEMINI_FAST_MODEL) {
        return callGeminiWithTools({
          messages,
          functionDeclarations,
          temperature,
          maxTokens,
          timeoutMs,
          modelOverride: GEMINI_FAST_MODEL,
          requestId,
        });
      }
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
      if (!part?.thought && typeof part?.text === "string" && part.text.trim()) {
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

    const joinedText = textParts.join("\n").trim();
    if (!joinedText && toolCalls.length === 0) {
      const finishReason = candidate?.finishReason || "EMPTY";
      throw Object.assign(
        new Error(`Gemini returned empty tool-turn content (${finishReason})`),
        { statusCode: 502, provider: "gemini", failureCategory: "empty_response" }
      );
    }

    const usageMeta = parsed?.usageMetadata || {};
    return {
      text: joinedText,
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
 * 1. Tries Gemini native function calling (when toolDeclarations are supplied).
 * 2. On recoverable failure or missing Gemini key, falls back cleanly to Groq
 *    (without re-hitting the just-failed Gemini call) using a compact tool catalog.
 */
async function runToolPlanningTurn({
  systemPrompt,
  messages,
  toolDeclarations,
  maxTokens = 1400,
  temperature = 0.25,
  model,
  provider = "auto",
  skipGemini = false,
  requestId = generateRequestId(),
}) {
  const fullMessages = [{ role: "system", content: systemPrompt }, ...messages];
  let geminiFailed = Boolean(skipGemini);

  // Respect explicit user choice for NVIDIA Nemotron or Groq in Jarvis
  if ((provider === "nvidia" || provider === "groq") && !skipGemini) {
    const directMeta = {};
    try {
      const directRes = await aiComplete({
        messages: fullMessages,
        provider,
        model,
        allowFallback: true,
        temperature,
        maxTokens,
        metaOut: directMeta,
        requestId,
        apiRoute: "/api/jarvis/message:user_selected_model",
      });
      return {
        text: String(directRes || "").trim(),
        toolCalls: [],
        provider: directMeta.provider || provider,
        model: directMeta.model || model,
        fallbackUsed: Boolean(directMeta.diagnostics?.fallbackTriggered),
        usage: {},
      };
    } catch (err) {
      geminiFailed = false;
    }
  }

  if (!skipGemini && isUsableKey(process.env.GEMINI_API_KEY)) {
    try {
      return await callGeminiWithTools({
        messages: fullMessages,
        functionDeclarations: toolDeclarations,
        maxTokens,
        temperature,
        modelOverride: model,
        requestId,
      });
    } catch (err) {
      geminiFailed = true;
      logAiEvent("warn", "JARVIS_GEMINI_TOOLS_FALLBACK", {
        requestId,
        reason: err?.message || "Gemini tool call failed",
      });
    }
  }

  const hasGroq = isUsableKey(process.env.GROQ_API_KEY);
  const useDirectGroq = geminiFailed && hasGroq;

  // Compact tool catalog to keep Groq fallback prompt well within TPM & latency budgets
  const hasTools = Array.isArray(toolDeclarations) && toolDeclarations.length > 0;
  if (!hasTools) {
    const directMeta = {};
    const directRes = await aiComplete({
      messages: fullMessages,
      ...(useDirectGroq ? { provider: "groq", allowFallback: false } : { model }),
      temperature,
      maxTokens,
      metaOut: directMeta,
      requestId,
      apiRoute: "/api/jarvis/message:direct_fallback",
    });
    return {
      text: String(directRes || "").trim(),
      toolCalls: [],
      provider: directMeta.provider || (useDirectGroq ? "groq" : "gemini"),
      model: directMeta.model || (useDirectGroq ? resolveGroqModel() : resolveGeminiModel(model)),
      fallbackUsed: geminiFailed,
      usage: {},
    };
  }

  const toolCatalogText = toolDeclarations
    .map((t) => {
      const propNames = Object.keys(t.parameters?.properties || {});
      return `- ${t.name}(${propNames.join(", ")}): ${String(t.description || "").slice(0, 90)}`;
    })
    .join("\n");

  const fallbackPrompt = `${systemPrompt}

TOOLS:
${toolCatalogText}

Reply in JSON: { "toolCalls": [{ "name": "tool_name", "args": {} }], "reply": "Concise response if no toolCalls needed." }`;

  const metaOut = {};
  const usageOut = {};
  const rawContent = await aiComplete({
    messages: [{ role: "system", content: fallbackPrompt }, ...messages],
    ...(useDirectGroq ? { provider: "groq", allowFallback: false } : { model }),
    json: false,
    temperature: 0.25,
    maxTokens: Math.min(maxTokens, 1000),
    usageOut,
    metaOut,
    requestId,
    apiRoute: "/api/jarvis/message:tool_fallback",
  });

  const parsed = typeof rawContent === "object" ? rawContent : extractJson(String(rawContent || ""));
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

  let textReply =
    typeof parsed?.reply === "string" && parsed.reply.trim()
      ? parsed.reply.trim()
      : typeof parsed?.response === "string" && parsed.response.trim()
      ? parsed.response.trim()
      : typeof parsed?.answer === "string" && parsed.answer.trim()
      ? parsed.answer.trim()
      : typeof parsed?.message === "string" && parsed.message.trim()
      ? parsed.message.trim()
      : parsed === null && typeof rawContent === "string"
      ? rawContent.trim()
      : "";

  if (toolCalls.length === 0 && !textReply) {
    const plainRes = await aiComplete({
      messages: fullMessages,
      ...(useDirectGroq ? { provider: "groq", allowFallback: false } : { model }),
      temperature,
      maxTokens: Math.min(maxTokens, 900),
      metaOut,
      requestId,
      apiRoute: "/api/jarvis/message:direct_recovery",
    });
    textReply = String(plainRes || "").trim();
  }

  return {
    text: textReply,
    toolCalls,
    provider: metaOut.provider || (useDirectGroq ? "groq" : "gemini"),
    model: metaOut.model || (useDirectGroq ? resolveGroqModel() : resolveGeminiModel()),
    fallbackUsed: true,
    usage: usageOut,
  };
}

/**
 * Provisions a short-lived Gemini Live ephemeral token for JARVIS voice mode.
 * Never exposes GEMINI_API_KEY and never pretends a non-live provider supports live audio.
 */
async function provisionJarvisVoiceToken({
  voiceName = "Sulafat",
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
                voiceName: voiceName || "Sulafat",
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
