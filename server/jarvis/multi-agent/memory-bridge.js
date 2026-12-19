/**
 * JARVIS Multi-Agent Memory Bridge
 *
 * Two memory levels:
 *   1. Shared Memory — long-term confirmed preferences, project context,
 *      prior decisions, verified research (reuses existing memory-engine via
 *      server/jarvis/adapters/memory.js).
 *   2. Task Memory — strictly scoped to a single taskId (progress, results,
 *      decisions, unresolved issues, evidence).
 *
 * Guarantees:
 *   - Separates verified facts from unverified agent suggestions.
 *   - Preserves source attribution.
 *   - Deduplicates identical memories.
 *   - Respects user privacy (memoryEnabled).
 *   - Never leaks private task memory into unrelated tasks/agents.
 */

const crypto = require("crypto");
const { clip, clipInline } = require("../../workspace/common");

function memoryFingerprint(text) {
  return crypto
    .createHash("sha256")
    .update(String(text || "").trim().toLowerCase().replace(/\s+/g, " "))
    .digest("hex")
    .slice(0, 16);
}

const MAX_TASK_MEMORIES = 200;

class MemoryBridge {
  constructor({ sharedMemoryAdapter = null, maxTaskMemories = MAX_TASK_MEMORIES } = {}) {
    this.sharedAdapter = sharedMemoryAdapter;
    this.maxTaskMemories = maxTaskMemories;
    // Bounded task-scoped in-memory cache (also persisted inside agentTasks doc via store)
    this.taskMemories = new Map();
  }

  clearTaskMemory(taskId) {
    this.taskMemories.delete(taskId);
  }

  _getAdapter() {
    if (this.sharedAdapter) return this.sharedAdapter;
    try {
      return require("../adapters/memory");
    } catch {
      return null;
    }
  }

  async retrieveSharedMemory(uid, query, { maxItems = 6 } = {}) {
    const adapter = this._getAdapter();
    if (!adapter || !uid) return { memoryEnabled: true, memories: [] };
    try {
      const res = await adapter.getRelevantMemoriesForJarvis(uid, query || "", { maxItems });
      if (!res || res.memoryEnabled === false) {
        return { memoryEnabled: false, memories: [] };
      }
      const seen = new Set();
      const deduped = [];
      for (const m of res.memories || []) {
        const fp = memoryFingerprint(m.text);
        if (seen.has(fp)) continue;
        seen.add(fp);
        deduped.push({
          id: m.id,
          scope: "shared",
          factType: m.verified ? "verified_fact" : "suggestion",
          verified: Boolean(m.verified),
          text: clip(m.text || "", 400),
          rationale: m.rationale ? clip(m.rationale, 240) : null,
          source: m.source || "user_memory",
          confidence: typeof m.confidence === "number" ? m.confidence : 0.7,
        });
      }
      return { memoryEnabled: true, memories: deduped };
    } catch {
      return { memoryEnabled: true, memories: [] };
    }
  }

  async saveVerifiedFact(uid, { text, source, rationale = null, tags = ["jarvis", "multi_agent"] } = {}) {
    const cleanText = clip(text || "", 500);
    if (!cleanText || !source) {
      return { saved: false, reason: "Verified facts require text and an explicit source." };
    }
    const adapter = this._getAdapter();
    if (!adapter || !uid) return { saved: false, reason: "Memory adapter unavailable." };
    try {
      const res = await adapter.saveJarvisMemory(uid, {
        layer: "long_term",
        category: "verified_research",
        factType: "confirmed_fact",
        text: cleanText,
        rationale: rationale ? clip(rationale, 300) : null,
        source: clipInline(source, 80),
        verified: true,
        confidence: 0.9,
        tags,
      });
      return { saved: !res?.skipped, result: res };
    } catch (err) {
      return { saved: false, reason: err?.message || "Failed to save memory." };
    }
  }

  ensureTaskMemory(taskId, uid) {
    if (!this.taskMemories.has(taskId)) {
      if (this.taskMemories.size >= this.maxTaskMemories) {
        const oldestKey = this.taskMemories.keys().next().value;
        if (oldestKey !== undefined) this.taskMemories.delete(oldestKey);
      }
      this.taskMemories.set(taskId, {
        taskId,
        uid,
        facts: [],
        suggestions: [],
        decisions: [],
        unresolvedIssues: [],
        _fingerprints: new Set(),
      });
    }
    return this.taskMemories.get(taskId);
  }

  recordTaskMemory(taskId, uid, { kind = "suggestion", text, sourceAgent, evidenceRefs = [], verified = false }) {
    const bucket = this.ensureTaskMemory(taskId, uid);
    if (bucket.uid !== uid) {
      throw new Error("Cross-user task memory access denied.");
    }
    const cleanText = clip(text || "", 800);
    if (!cleanText) return { added: false, reason: "Empty memory text." };
    const fp = memoryFingerprint(`${kind}:${cleanText}`);
    if (bucket._fingerprints.has(fp)) {
      return { added: false, reason: "duplicate" };
    }
    bucket._fingerprints.add(fp);

    const entry = {
      kind: verified ? "verified_fact" : kind,
      verified: Boolean(verified),
      text: cleanText,
      sourceAgent: clipInline(sourceAgent || "jarvis", 60),
      evidenceRefs: Array.isArray(evidenceRefs) ? evidenceRefs.slice(0, 8) : [],
      timestamp: new Date().toISOString(),
    };

    if (entry.verified && kind === "fact") {
      bucket.facts.push(entry);
    } else if (kind === "decision") {
      bucket.decisions.push(entry);
    } else if (kind === "unresolved_issue") {
      bucket.unresolvedIssues.push(entry);
    } else {
      // Unverified agent output is ALWAYS stored as suggestion, never established fact.
      bucket.suggestions.push(entry);
    }
    return { added: true, entry };
  }

  getTaskMemory(taskId, uid) {
    const bucket = this.taskMemories.get(taskId);
    if (!bucket || bucket.uid !== uid) {
      return { taskId, facts: [], suggestions: [], decisions: [], unresolvedIssues: [] };
    }
    return {
      taskId: bucket.taskId,
      facts: [...bucket.facts],
      suggestions: [...bucket.suggestions],
      decisions: [...bucket.decisions],
      unresolvedIssues: [...bucket.unresolvedIssues],
    };
  }
}

module.exports = {
  MemoryBridge,
  memoryFingerprint,
};
