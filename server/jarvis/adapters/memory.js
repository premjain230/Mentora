/**
 * JARVIS Personal Context Engine — Living Memory Adapter
 *
 * Bridges JARVIS with Learning Allied's Multi-Layer AI Memory Engine
 * (users/{uid}/memories/*), supporting structured facts, decisions + rationale (WHY),
 * preferences, unfinished work, and user-controlled review/correction/deletion.
 */

const {
  upsertUserMemory,
  retrieveRelevantMemories,
  listUserMemories,
  updateUserMemory,
  deleteUserMemory,
  extractAndStoreMemories,
} = require("../../ai-learning/memory-engine");
const { getUserPrivacySettings } = require("../../ai-learning/privacy");

async function getRelevantMemoriesForJarvis(uid, queryText, { workspace = "jarvis", maxItems = 8 } = {}) {
  const privacy = await getUserPrivacySettings(uid).catch(() => ({ memoryEnabled: true }));
  if (!privacy.memoryEnabled) {
    return { memoryEnabled: false, memories: [] };
  }
  const memories = await retrieveRelevantMemories(uid, queryText, { workspace, maxItems }).catch(() => []);
  return {
    memoryEnabled: true,
    memories: memories.map((m) => ({
      id: m.id,
      layer: m.layer,
      category: m.category,
      factType: m.factType || (m.verified ? "confirmed_fact" : "assumption"),
      text: m.text,
      rationale: m.rationale || null,
      confidence: m.confidence,
      verified: Boolean(m.verified),
      source: m.source,
      updatedAt: m.updatedAt || null,
    })),
  };
}

async function saveJarvisMemory(uid, input = {}) {
  return upsertUserMemory(uid, {
    layer: input.layer || "long_term",
    category: input.category || "jarvis_memory",
    factType: input.factType || "confirmed_fact",
    topicKey: input.topicKey || null,
    text: input.text,
    rationale: input.rationale || null,
    relatedEntityIds: Array.isArray(input.relatedEntityIds) ? input.relatedEntityIds : [],
    source: input.source || "user_explicit",
    verified: input.verified !== undefined ? Boolean(input.verified) : true,
    confidence: typeof input.confidence === "number" ? input.confidence : 0.92,
    tags: Array.isArray(input.tags) ? input.tags : ["jarvis"],
    workspace: "jarvis",
  });
}

async function listJarvisMemories(uid, { layer = null, includeSuperseded = false, limit = 50 } = {}) {
  const memories = await listUserMemories(uid, { layer, includeSuperseded });
  return {
    total: memories.length,
    memories: memories.slice(0, limit),
  };
}

async function editJarvisMemory(uid, memoryId, patch = {}) {
  return updateUserMemory(uid, memoryId, patch);
}

async function removeJarvisMemory(uid, memoryId) {
  return deleteUserMemory(uid, memoryId);
}

async function extractJarvisConversationMemories(uid, { userMessage, assistantReply }) {
  return extractAndStoreMemories(uid, {
    userMessage,
    assistantReply,
    workspace: "jarvis",
    useAi: true,
  }).catch(() => ({ stored: [] }));
}

module.exports = {
  getRelevantMemoriesForJarvis,
  saveJarvisMemory,
  listJarvisMemories,
  editJarvisMemory,
  removeJarvisMemory,
  extractJarvisConversationMemories,
};
