/**
 * JARVIS Self-Improving Workflows
 *
 * Tracks:
 *   - User feedback on JARVIS responses (helpful / not_helpful + correction notes)
 *   - Recurring workflow patterns (intent + tool sequences)
 *   - Approved procedural memory improvements
 *
 * Guarantees:
 *   - NEVER silently modifies core system prompts/instructions
 *   - NEVER trains models on private user data
 *   - Respects user privacy settings (memoryEnabled)
 */

const { userRoot, serverTs, clip, clipInline, newId, toIso } = require("../workspace/common");
const memoryAdapter = require("./adapters/memory");

async function recordJarvisFeedback(uid, { sessionId = null, messageId = null, rating, correction = "", intent = null } = {}) {
  const cleanRating = rating === "helpful" || rating === "not_helpful" ? rating : null;
  if (!cleanRating) {
    throw Object.assign(new Error("Feedback rating must be 'helpful' or 'not_helpful'."), { statusCode: 400 });
  }

  const id = newId("jfb");
  const cleanCorrection = clip(correction || "", 600);
  await userRoot(uid)
    .collection("jarvisFeedback")
    .doc(id)
    .set({
      id,
      uid,
      sessionId: sessionId ? clipInline(sessionId, 120) : null,
      messageId: messageId ? clipInline(messageId, 120) : null,
      rating: cleanRating,
      correction: cleanCorrection || null,
      intent: intent ? clipInline(intent, 80) : null,
      createdAt: serverTs(),
    });

  // If user provided an explicit correction, store it in procedural memory (respecting memoryEnabled)
  let memoryResult = null;
  if (cleanCorrection && cleanCorrection.length >= 6) {
    memoryResult = await memoryAdapter
      .saveJarvisMemory(uid, {
        layer: "procedural",
        category: "user_correction",
        factType: "instruction",
        text: cleanCorrection,
        rationale: "User-approved workflow correction from JARVIS feedback.",
        source: "user_correction",
        verified: true,
        confidence: 0.95,
        tags: ["workflow", "correction", intent || "general"].filter(Boolean),
      })
      .catch(() => null);
  }

  return {
    ok: true,
    id,
    rating: cleanRating,
    correctionSavedToMemory: Boolean(memoryResult && !memoryResult.skipped),
  };
}

async function recordWorkflowExecution(uid, { intent, toolNames = [], success = true } = {}) {
  const cleanIntent = clipInline(intent || "general", 80);
  const cleanTools = Array.isArray(toolNames)
    ? toolNames.map((t) => clipInline(String(t || ""), 60)).filter(Boolean).slice(0, 8)
    : [];
  if (!cleanIntent || cleanTools.length === 0) return null;

  const patternKey = `${cleanIntent}__${cleanTools.join("_")}`.slice(0, 100).replace(/[^a-zA-Z0-9_-]/g, "_");
  const ref = userRoot(uid).collection("jarvisWorkflows").doc(patternKey);
  const snap = await ref.get().catch(() => null);
  const prev = snap?.exists ? snap.data() || {} : {};

  await ref.set(
    {
      id: patternKey,
      uid,
      intent: cleanIntent,
      toolSequence: cleanTools,
      runCount: (Number(prev.runCount) || 0) + 1,
      successCount: (Number(prev.successCount) || 0) + (success ? 1 : 0),
      lastRunAt: serverTs(),
      updatedAt: serverTs(),
    },
    { merge: true }
  );

  return { id: patternKey, runCount: (Number(prev.runCount) || 0) + 1 };
}

async function listWorkflowInsights(uid, { limit = 15 } = {}) {
  const [wfSnap, fbSnap] = await Promise.all([
    userRoot(uid).collection("jarvisWorkflows").orderBy("runCount", "desc").limit(limit).get().catch(() => ({ docs: [] })),
    userRoot(uid).collection("jarvisFeedback").orderBy("createdAt", "desc").limit(20).get().catch(() => ({ docs: [] })),
  ]);

  const workflows = wfSnap.docs.map((d) => {
    const data = d.data() || {};
    return {
      id: d.id,
      intent: data.intent,
      toolSequence: Array.isArray(data.toolSequence) ? data.toolSequence : [],
      runCount: Number(data.runCount) || 0,
      successCount: Number(data.successCount) || 0,
      lastRunAt: toIso(data.lastRunAt),
    };
  });

  const feedback = fbSnap.docs.map((d) => {
    const data = d.data() || {};
    return {
      id: d.id,
      rating: data.rating,
      correction: data.correction || null,
      intent: data.intent || null,
      createdAt: toIso(data.createdAt),
    };
  });

  return {
    workflows,
    recentFeedback: feedback,
  };
}

module.exports = {
  recordJarvisFeedback,
  recordWorkflowExecution,
  listWorkflowInsights,
};
