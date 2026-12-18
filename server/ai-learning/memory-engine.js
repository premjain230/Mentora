/**
 * Learning Allied — Multi-Layer AI Memory System
 *
 * Layers:
 *   A. Short-term memory  — active conversation turns, current task, projectMemory decisions
 *   B. Long-term memory   — user preferences, ongoing projects, instructions, corrections, learning progress
 *   C. Knowledge memory   — verified research findings, reliable docs, approved educational facts
 *   D. Procedural memory  — recurring workflows, successful problem-solving approaches, tool usage patterns
 *
 * Guarantees:
 *   - Strict user-level isolation (users/{uid}/memories/*)
 *   - Automatic relevance scoring (never dumps irrelevant memories into every prompt)
 *   - Duplicate & contradiction detection (merges duplicates, supersedes outdated facts)
 *   - Confidence & source tracking
 *   - Unverified user claims NEVER become global AI knowledge
 *   - Supports editing, deletion, retention expiry, and privacy opt-out
 */

const crypto = require("crypto");
const { firestore, adminSdk } = require("../_admin");
const { tokenize, scoreOverlap } = require("../workspace/retrieval");
const { scrubPiiAndSecrets, detectPromptInjection, getUserPrivacySettings } = require("./privacy");
const { aiComplete, extractJson, isUsableKey } = require("../_ai");
const { checkLearningBudget, recordLearningCost, estimateCostUsd } = require("./telemetry");

const MIN_EXTRACTION_CONFIDENCE = 0.72;

const serverTs = () => adminSdk().firestore.FieldValue.serverTimestamp();
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;

function assertSafeId(val, label = "id") {
  if (typeof val !== "string" || !SAFE_ID_RE.test(val.trim())) {
    throw Object.assign(new Error(`Invalid ${label}.`), { statusCode: 400 });
  }
  return val.trim();
}

const MEMORY_LAYERS = new Set(["long_term", "knowledge", "procedural"]);
const MEMORY_SOURCES = new Set([
  "user_explicit",
  "user_correction",
  "research_verified",
  "system_observed",
  "admin_verified",
  "legacy_migration",
]);

function newMemoryId(prefix = "mem") {
  if (typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString("hex")}`;
}

function jaccardSimilarity(textA, textB) {
  const a = new Set(tokenize(textA));
  const b = new Set(tokenize(textB));
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) {
    if (b.has(t)) inter += 1;
  }
  return inter / (a.size + b.size - inter);
}

/**
 * Layer A: Short-Term Memory Builder
 * Summarizes current conversation context, active task/objectives, and recent decisions.
 */
function buildShortTermMemory({ messages = [], projectMemory = null, activeTask = "", maxRecentTurns = 8 } = {}) {
  const recentTurns = (Array.isArray(messages) ? messages : []).slice(-maxRecentTurns);
  const objectives = [];
  const decisions = [];

  if (projectMemory && typeof projectMemory === "object") {
    if (projectMemory.goal) objectives.push(`Goal: ${String(projectMemory.goal).slice(0, 240)}`);
    if (Array.isArray(projectMemory.decisions)) {
      for (const d of projectMemory.decisions.slice(0, 5)) {
        decisions.push(String(d).slice(0, 180));
      }
    }
    if (Array.isArray(projectMemory.openIssues) && projectMemory.openIssues.length) {
      objectives.push(`Open issues: ${projectMemory.openIssues.slice(0, 3).join("; ")}`);
    }
  }
  if (activeTask) {
    objectives.push(`Active task: ${String(activeTask).slice(0, 200)}`);
  }

  return {
    layer: "short_term",
    recentTurnsCount: recentTurns.length,
    objectives,
    decisions,
    formatted: [
      objectives.length ? `Current Objectives:\n${objectives.map((o) => `- ${o}`).join("\n")}` : "",
      decisions.length ? `Recent Decisions:\n${decisions.map((d) => `- ${d}`).join("\n")}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

/**
 * Normalizes a memory record for safe storage.
 */
function normalizeMemoryInput(uid, input = {}) {
  const layer = MEMORY_LAYERS.has(input.layer) ? input.layer : "long_term";
  const source = MEMORY_SOURCES.has(input.source) ? input.source : "system_observed";
  const rawText = scrubPiiAndSecrets(String(input.text || input.content || "").trim()).slice(0, 800);
  if (!rawText || rawText.length < 4) return null;

  const inj = detectPromptInjection(rawText);
  if (inj.suspicious) return null;

  const confidenceRaw = Number(input.confidence);
  const confidence = Number.isFinite(confidenceRaw)
    ? Math.min(1, Math.max(0.1, Number(confidenceRaw.toFixed(2))))
    : source === "user_explicit" || source === "user_correction" || source === "research_verified"
    ? 0.9
    : 0.7;

  const topicKey = input.topicKey
    ? String(input.topicKey)
        .toLowerCase()
        .replace(/[^a-z0-9_:-]/g, "_")
        .slice(0, 80)
    : null;

  const tags = Array.isArray(input.tags)
    ? [...new Set(input.tags.map((t) => String(t).trim().toLowerCase().slice(0, 40)).filter(Boolean))].slice(0, 8)
    : [];

  const VALID_FACT_TYPES = new Set([
    "confirmed_fact",
    "assumption",
    "preference",
    "decision",
    "unfinished_work",
    "instruction",
  ]);
  const factType = VALID_FACT_TYPES.has(input.factType)
    ? input.factType
    : input.category === "decision"
    ? "decision"
    : input.category === "preference"
    ? "preference"
    : source === "user_explicit" || source === "user_correction" || source === "research_verified"
    ? "confirmed_fact"
    : "assumption";

  const rawRationale = input.rationale
    ? scrubPiiAndSecrets(String(input.rationale).trim()).slice(0, 500)
    : "";
  const rationaleInj = rawRationale ? detectPromptInjection(rawRationale) : { suspicious: false };
  const rationale = rationaleInj.suspicious ? "" : rawRationale;

  const relatedEntityIds = Array.isArray(input.relatedEntityIds)
    ? [...new Set(input.relatedEntityIds.map((id) => String(id).trim().slice(0, 120)).filter(Boolean))].slice(0, 8)
    : [];

  return {
    uid,
    layer,
    category: String(input.category || "general").slice(0, 50),
    factType,
    topicKey,
    text: rawText,
    rationale: rationale || null,
    relatedEntityIds,
    source,
    verified: Boolean(
      input.verified === true ||
        source === "user_explicit" ||
        source === "user_correction" ||
        source === "research_verified" ||
        source === "admin_verified" ||
        factType === "confirmed_fact"
    ),
    confidence,
    tags,
    workspace: String(input.workspace || "all").slice(0, 40),
    status: "active",
    version: Math.max(1, Number(input.version) || 1),
    supersedesId: input.supersedesId || null,
    supersededBy: null,
    accessCount: Number(input.accessCount) || 0,
  };
}

/**
 * Upserts a user-scoped memory with automatic duplicate & contradiction detection.
 */
async function upsertUserMemory(uid, candidate, db = null) {
  assertSafeId(uid, "uid");
  const fs = db || firestore();
  const privacy = await getUserPrivacySettings(uid, fs);
  if (!privacy.memoryEnabled) {
    return { skipped: true, reason: "memory_disabled" };
  }

  const normalized = normalizeMemoryInput(uid, candidate);
  if (!normalized) {
    return { skipped: true, reason: "invalid_or_unsafe_memory" };
  }

  const col = fs.collection("users").doc(uid).collection("memories");
  const existingSnap = await col.where("status", "==", "active").limit(120).get().catch(() => ({ docs: [] }));
  const existingDocs = existingSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  // 1. Duplicate detection (high lexical similarity in same layer)
  for (const prev of existingDocs) {
    if (prev.layer !== normalized.layer) continue;
    const sim = jaccardSimilarity(prev.text, normalized.text);
    if (sim >= 0.8) {
      const mergedConfidence = Math.min(1, Number(Math.max(prev.confidence || 0.7, normalized.confidence).toFixed(2)));
      await col.doc(prev.id).set(
        {
          confidence: mergedConfidence,
          accessCount: (Number(prev.accessCount) || 0) + 1,
          lastConfirmedAt: serverTs(),
          updatedAt: serverTs(),
        },
        { merge: true }
      );
      return { action: "deduplicated_reinforced", id: prev.id, memory: { ...prev, confidence: mergedConfidence } };
    }
  }

  // 2. Contradiction / update detection (same topicKey in same layer with different content)
  let supersededId = null;
  let nextVersion = 1;
  if (normalized.topicKey) {
    const conflicting = existingDocs.find(
      (prev) => prev.layer === normalized.layer && prev.topicKey === normalized.topicKey
    );
    if (conflicting) {
      supersededId = conflicting.id;
      nextVersion = (Number(conflicting.version) || 1) + 1;
    }
  }

  const id = newMemoryId("mem");
  const expiresAt = new Date(Date.now() + privacy.retentionDays * 86400_000).toISOString();
  const docData = {
    id,
    ...normalized,
    version: nextVersion,
    supersedesId: supersededId,
    expiresAt,
    createdAt: serverTs(),
    updatedAt: serverTs(),
    lastAccessedAt: null,
  };

  await col.doc(id).set(docData);

  if (supersededId) {
    await col.doc(supersededId).set(
      {
        status: "superseded",
        supersededBy: id,
        updatedAt: serverTs(),
      },
      { merge: true }
    );
  }

  // Track memory creation metric & learning history (anonymized)
  await Promise.all([
    fs
      .collection("ai_memory_stats")
      .doc("global")
      .set(
        {
          totalCreated: adminSdk().firestore.FieldValue.increment(1),
          [`byLayer.${normalized.layer}`]: adminSdk().firestore.FieldValue.increment(1),
          updatedAt: serverTs(),
        },
        { merge: true }
      )
      .catch(() => {}),
    fs
      .collection("ai_learning_history")
      .doc(newMemoryId("lhist"))
      .set({
        type: supersededId ? "memory_superseded" : "memory_created",
        layer: normalized.layer,
        category: normalized.category,
        topicKey: normalized.topicKey || null,
        confidence: normalized.confidence,
        summary: `${supersededId ? "Superseded" : "Created"} ${normalized.layer}/${normalized.category} memory`,
        createdAt: serverTs(),
      })
      .catch(() => {}),
  ]);

  return {
    action: supersededId ? "superseded_updated" : "created",
    id,
    supersededId,
    memory: docData,
  };
}

function isTemporaryContext(text) {
  const q = String(text || "").trim();
  if (
    /\b(?:just\s+for\s+(?:now|this\s+(?:question|message|chat))|right\s+now\s+i(?:'m|\s+am)|today\s+i(?:'m|\s+am)\s+(?:tired|busy|sick)|in\s+\d+\s+(?:min|minutes|hours))\b/i.test(
      q
    )
  ) {
    return true;
  }
  return false;
}

function inferPreferenceTopicKey(phrase) {
  if (/\b(python|javascript|typescript|java|c\+\+|rust|go|golang|sql)\b/i.test(phrase)) {
    return "preferred_coding_language";
  }
  if (/\b(concise|brief|short|detailed|step[- ]by[- ]step|bullet|analog(?:y|ies)|emoji|intro)\b/i.test(phrase)) {
    return "preferred_response_style";
  }
  if (/\b(jee|neet|cbse|icse|sat|upsc|gate|board|class\s*\d+|grade\s*\d+)\b/i.test(phrase)) {
    return "target_exam_or_board";
  }
  return null;
}

/**
 * Intelligent Memory Extractor:
 * Distinguishes:
 *   - Temporary context (ignored for long-term storage)
 *   - User preferences & negative instructions
 *   - Language / stack / goal switches (tagged with topicKey for superseding)
 *   - Project knowledge & learning profile
 *   - Unverified user claims (user-scoped only, marked requiresVerification: true)
 *   - Procedural workflow patterns
 */
function extractCandidateMemories({ question = "", answer = "", workspace = "chat", mode = "general" } = {}) {
  const q = String(question || "").trim();
  const candidates = [];
  if (!q || q.length < 14) return candidates;

  // Skip pure greetings / trivial acks / temporary transient state
  if (/^(hi|hello|hey|thanks|thank you|ok|okay|cool|yes|no|bye)[!.?]*$/i.test(q)) {
    return candidates;
  }
  if (isTemporaryContext(q)) {
    return candidates;
  }

  // 1. Explicit user instruction / preference / negative constraint
  const prefMatch = q.match(
    /\b(?:remember\s+(?:that\s+)?|from\s+now\s+on\s+|always\s+|i\s+prefer\s+|please\s+use\s+|don't\s+use\s+|do\s+not\s+use\s+|stop\s+using\s+|keep\s+answers?\s+|explain\s+(?:with|using)\s+|switched\s+(?:from\s+\w+\s+)?to\s+)([^.!?\n]{4,200})/i
  );
  if (prefMatch) {
    const phrase = prefMatch[0].trim();
    candidates.push({
      layer: "long_term",
      category: "preference_or_instruction",
      topicKey: inferPreferenceTopicKey(phrase),
      text: phrase,
      source: "user_explicit",
      confidence: 0.92,
      workspace,
      tags: ["preference", mode],
    });
  }

  // 2. User correction or unverified factual claim (strictly user-scoped, never global knowledge)
  if (/^(?:actually|no,\s*i\s+meant|that'?s\s+(?:wrong|incorrect)|you\s+misunderstood|correction:)/i.test(q)) {
    const topicKey = inferPreferenceTopicKey(q);
    const isPersonalSwitch = Boolean(topicKey) || /\bi\s+(?:meant|switched|use|prefer|am)\b/i.test(q);
    candidates.push({
      layer: "long_term",
      category: isPersonalSwitch ? "user_correction" : "unverified_user_claim",
      topicKey,
      text: `User correction in ${workspace}: ${q.slice(0, 260)}`,
      source: "user_correction",
      verified: false,
      confidence: isPersonalSwitch ? 0.88 : 0.55,
      workspace,
      tags: [isPersonalSwitch ? "correction" : "requires_verification", workspace],
    });
  }

  // 3. Ongoing project / student profile / study goal
  const goalMatch = q.match(
    /\b(?:i\s+am\s+(?:a\s+[\w\s-]{2,30}\s+student|building|working\s+on|preparing\s+for|studying\s+for)|i'm\s+(?:a\s+[\w\s-]{2,30}\s+student|building|working\s+on|preparing\s+for)|my\s+(?:project|goal|exam)\s+is|our\s+app\s+uses)\s+([^.!?\n]{4,180})/i
  );
  if (goalMatch) {
    const isExam = /\b(exam|jee|neet|cbse|sat|upsc|gate|interview|student|class\s*\d+)\b/i.test(goalMatch[0]);
    candidates.push({
      layer: "long_term",
      category: isExam ? "learning_progress" : "ongoing_project",
      topicKey: isExam ? "target_exam_or_board" : "active_user_project",
      text: goalMatch[0].trim(),
      source: "user_explicit",
      confidence: 0.86,
      workspace,
      tags: [isExam ? "learning" : "project", workspace],
    });
  }

  // 4. Procedural workflow pattern (successful multi-step / coding / research workflow)
  if (
    answer &&
    answer.length > 400 &&
    /\b(workflow|pipeline|how\s+to\s+fix|steps?\s+to|deploy|debug|architecture)\b/i.test(q) &&
    !/\berror\b|\bfailed\b|\bcannot\b/i.test(answer.slice(0, 180))
  ) {
    candidates.push({
      layer: "procedural",
      category: "workflow_pattern",
      text: `Workflow for "${q.slice(0, 120)}": ${workspace} (${mode})`,
      source: "system_observed",
      confidence: 0.72,
      workspace,
      tags: ["workflow", workspace],
    });
  }

  return candidates.slice(0, 3);
}

const VALID_SEMANTIC_CATEGORIES = new Set([
  "preference",
  "project_info",
  "project_decision",
  "tech_stack_change",
  "correction",
  "learning_progress",
  "procedural_pattern",
  "unverified_claim",
]);

/**
 * Validates and normalizes AI-extracted semantic memory candidates.
 * Enforces MIN_EXTRACTION_CONFIDENCE and discards temporary noise.
 */
function parseAiExtractedMemories(raw, { workspace = "chat", mode = "general" } = {}) {
  const parsed = typeof raw === "string" ? extractJson(raw) : raw;
  const items = Array.isArray(parsed?.memories) ? parsed.memories : Array.isArray(parsed) ? parsed : [];
  const out = [];

  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const cat = String(item.category || "").trim().toLowerCase();
    if (cat === "temporary" || !VALID_SEMANTIC_CATEGORIES.has(cat)) continue;

    const conf = Number(item.confidence);
    if (!Number.isFinite(conf) || conf < MIN_EXTRACTION_CONFIDENCE) continue;

    const text = scrubPiiAndSecrets(String(item.text || "").trim()).slice(0, 320);
    if (!text || text.length < 8 || detectPromptInjection(text).suspicious) continue;

    const isProcedural = cat === "procedural_pattern";
    const isUnverified = cat === "unverified_claim";
    const topicKey = item.topicKey
      ? String(item.topicKey).toLowerCase().replace(/[^a-z0-9_:-]/g, "_").slice(0, 60)
      : inferPreferenceTopicKey(text) || (cat === "project_info" ? "active_user_project" : cat === "project_decision" ? "project_architecture_decision" : null);

    out.push({
      layer: isProcedural ? "procedural" : "long_term",
      category: isUnverified ? "unverified_user_claim" : cat,
      topicKey,
      text,
      source: cat === "correction" ? "user_correction" : "user_explicit",
      verified: false,
      confidence: Number(Math.min(0.95, conf).toFixed(2)),
      workspace,
      tags: [cat, mode],
    });
    if (out.length >= 3) break;
  }
  return out;
}

/**
 * Cost-controlled two-stage intelligent memory extraction:
 *   1. Deterministic fast-path (0 cost)
 *   2. Semantic LLM extractor (only for substantive messages when deterministic yields 0 items,
 *      API key is configured, and daily learning budget allows).
 */
async function extractMemoriesIntelligent(
  { uid, question = "", answer = "", workspace = "chat", mode = "general", useAi = true, extractorFn = null } = {},
  db = null
) {
  if (!uid) return [];
  const q = String(question || "").trim();
  if (!q || q.length < 14 || isTemporaryContext(q)) return [];

  let candidates = extractCandidateMemories({ question: q, answer, workspace, mode });

  const hasLiveProvider = isUsableKey(process.env.GEMINI_API_KEY) || isUsableKey(process.env.GROQ_API_KEY);
  if (candidates.length === 0 && q.length >= 35 && useAi && (typeof extractorFn === "function" || hasLiveProvider)) {
    const budget = await checkLearningBudget(0.002, db);
    if (budget.allowed) {
      const promptText = `Extract ONLY durable, non-temporary user memories from this message. Ignore one-off questions, greetings, and temporary states ("today", "right now").
Message: "${scrubPiiAndSecrets(q).slice(0, 800)}"
Return JSON: {"memories":[{"category":"preference|project_info|project_decision|tech_stack_change|correction|learning_progress|procedural_pattern|unverified_claim|temporary","topicKey":"optional_canonical_key","text":"concise third-person or first-person fact","confidence":0.0}]}`;

      try {
        let rawOut;
        if (typeof extractorFn === "function") {
          rawOut = await extractorFn(promptText);
        } else {
          const metaOut = {};
          rawOut = await aiComplete({
            messages: [
              { role: "system", content: "You extract durable AI memory facts strictly as JSON. Set confidence < 0.7 if unsure." },
              { role: "user", content: promptText },
            ],
            model: "llama-3.1-8b-instant",
            temperature: 0.1,
            maxTokens: 280,
            json: true,
            metaOut,
            apiRoute: "ai-learning:memory-extractor",
          });
          const cost = estimateCostUsd({
            model: metaOut.model || "llama-3.1-8b-instant",
            usage: metaOut.usage,
            promptChars: promptText.length,
            completionChars: String(rawOut || "").length,
          });
          await recordLearningCost({ spendUsd: cost.estimatedCostUsd, category: "memory_extraction", tokens: cost.totalTokens }, db);
        }
        candidates = parseAiExtractedMemories(rawOut, { workspace, mode });
      } catch {
        // Fail open: never block chat if semantic extraction fails
      }
    }
  }

  if (!candidates.length) return [];
  const results = [];
  for (const cand of candidates) {
    const res = await upsertUserMemory(uid, cand, db).catch(() => null);
    if (res && !res.skipped) results.push(res);
  }
  return results;
}

/**
 * Automatically extracts and stores eligible memories after a turn.
 */
async function extractAndStoreMemories({ uid, question, answer, workspace = "chat", mode = "general", useAi = true }, db = null) {
  return extractMemoriesIntelligent({ uid, question, answer, workspace, mode, useAi }, db);
}

/**
 * Automatic Relevance Retrieval across Long-Term, Knowledge, and Procedural layers.
 * Strictly avoids dumping irrelevant memories into every prompt.
 */
async function retrieveRelevantMemories(
  { uid, query, workspace = "chat", history = [], maxTotal = 8, maxCharBudget = 2400, minScore = 2.2 },
  db = null
) {
  if (!uid) return { items: [], formatted: "", stats: { retrieved: 0, layers: {} } };
  const fs = db || firestore();
  const privacy = await getUserPrivacySettings(uid, fs);
  if (!privacy.memoryEnabled) {
    return { items: [], formatted: "", stats: { retrieved: 0, disabled: true, layers: {} } };
  }

  const recentContext = Array.isArray(history)
    ? history
        .slice(-3)
        .map((m) => String(m?.content || ""))
        .join(" ")
    : "";
  const queryTokens = tokenize(`${query || ""} ${recentContext.slice(0, 300)}`);
  const nowIso = new Date().toISOString();

  // Load user-isolated memories + legacy learning/memory + approved global knowledge/procedural
  const [userMemSnap, legacyMemSnap, globalKnowledgeSnap, globalProcSnap] = await Promise.all([
    fs.collection("users").doc(uid).collection("memories").where("status", "==", "active").limit(80).get().catch(() => ({ docs: [] })),
    fs.collection("users").doc(uid).collection("learning").doc("memory").get().catch(() => null),
    fs.collection("ai_knowledge_memory").where("status", "==", "approved").limit(40).get().catch(() => ({ docs: [] })),
    fs.collection("ai_procedural_memory").where("status", "==", "approved").limit(30).get().catch(() => ({ docs: [] })),
  ]);

  const pool = [];

  for (const d of userMemSnap.docs || []) {
    const m = d.data();
    if (m.expiresAt && m.expiresAt < nowIso) continue;
    pool.push({
      id: d.id,
      scope: "user",
      layer: m.layer || "long_term",
      category: m.category || "general",
      text: m.text || "",
      confidence: Number(m.confidence) || 0.7,
      source: m.source || "system_observed",
      verified: Boolean(m.verified),
      tags: Array.isArray(m.tags) ? m.tags : [],
      workspace: m.workspace || "all",
    });
  }

  // Legacy compatibility: users/{uid}/learning/memory items
  if (legacyMemSnap?.exists && Array.isArray(legacyMemSnap.data()?.items)) {
    for (const item of legacyMemSnap.data().items.slice(0, 25)) {
      if (!item?.text) continue;
      pool.push({
        id: item.id || "legacy",
        scope: "user",
        layer: "long_term",
        category: "legacy_memory",
        text: String(item.text),
        confidence: 0.75,
        source: "legacy_migration",
        verified: false,
        tags: [],
        workspace: "all",
      });
    }
  }

  // Approved global knowledge memory (never unverified user claims)
  for (const d of globalKnowledgeSnap.docs || []) {
    const m = d.data();
    pool.push({
      id: d.id,
      scope: "global",
      layer: "knowledge",
      category: m.category || "verified_knowledge",
      text: m.text || "",
      confidence: Number(m.confidence) || 0.9,
      source: m.source || "research_verified",
      verified: true,
      tags: Array.isArray(m.tags) ? m.tags : [],
      workspace: m.workspace || "all",
    });
  }

  // Approved global procedural memory
  for (const d of globalProcSnap.docs || []) {
    const m = d.data();
    pool.push({
      id: d.id,
      scope: "global",
      layer: "procedural",
      category: m.category || "workflow",
      text: m.text || "",
      confidence: Number(m.confidence) || 0.85,
      source: m.source || "admin_verified",
      verified: true,
      tags: Array.isArray(m.tags) ? m.tags : [],
      workspace: m.workspace || "all",
    });
  }

  const scored = [];
  for (const mem of pool) {
    const searchText = `${mem.text} ${mem.category} ${mem.tags.join(" ")}`;
    const baseOverlap = queryTokens.length
      ? scoreOverlap(queryTokens, searchText, mem.workspace === workspace ? 0.5 : 0, mem.verified ? 0.4 : 0)
      : 0;

    // Explicit user preferences/instructions get a modest relevance boost when query relates or is non-trivial
    const isInstruction = mem.category === "preference_or_instruction" || mem.category === "user_correction";
    const weightedScore = baseOverlap * (0.6 + 0.4 * mem.confidence) + (isInstruction && queryTokens.length >= 1 ? 1.0 : 0);

    if (weightedScore >= minScore) {
      scored.push({ ...mem, score: Number(weightedScore.toFixed(2)) });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const selected = [];
  let chars = 0;
  const layerCounts = { long_term: 0, knowledge: 0, procedural: 0 };

  for (const item of scored) {
    if (selected.length >= maxTotal) break;
    const line = `[${item.layer.toUpperCase()} | ${item.source} | conf:${item.confidence}] ${item.text}`;
    if (chars + line.length > maxCharBudget) continue;
    chars += line.length;
    selected.push(item);
    layerCounts[item.layer] = (layerCounts[item.layer] || 0) + 1;
  }

  if (selected.length > 0) {
    fs.collection("ai_memory_stats")
      .doc("global")
      .set(
        {
          totalRetrievals: adminSdk().firestore.FieldValue.increment(1),
          totalItemsRetrieved: adminSdk().firestore.FieldValue.increment(selected.length),
          updatedAt: serverTs(),
        },
        { merge: true }
      )
      .catch(() => {});
  }

  const formatted = selected
    .map((m) => `- [${m.layer}] ${m.text} (source: ${m.source}, confidence: ${m.confidence})`)
    .join("\n");

  return {
    items: selected,
    formatted,
    stats: {
      poolSize: pool.length,
      retrieved: selected.length,
      layers: layerCounts,
    },
  };
}

/**
 * User-scoped memory CRUD (strictly isolated by uid).
 */
async function listUserMemories(uid, { layer = null, includeSuperseded = false, limit = 100 } = {}, db = null) {
  if (!uid) return [];
  const fs = db || firestore();
  const snap = await fs.collection("users").doc(uid).collection("memories").limit(Math.min(200, limit)).get();
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((m) => (includeSuperseded ? true : m.status === "active"))
    .filter((m) => (layer && MEMORY_LAYERS.has(layer) ? m.layer === layer : true));
}

async function updateUserMemory(uid, memoryId, updates = {}, db = null) {
  assertSafeId(uid, "uid");
  assertSafeId(memoryId, "memoryId");
  const fs = db || firestore();
  const ref = fs.collection("users").doc(uid).collection("memories").doc(memoryId);
  const snap = await ref.get();
  if (!snap.exists) throw Object.assign(new Error("Memory not found."), { statusCode: 404 });

  const prev = snap.data();
  if (prev.uid && prev.uid !== uid) {
    throw Object.assign(new Error("Forbidden"), { statusCode: 403 });
  }

  const patch = { updatedAt: serverTs() };
  if (typeof updates.text === "string") {
    const clean = scrubPiiAndSecrets(updates.text.trim()).slice(0, 800);
    if (!clean || detectPromptInjection(clean).suspicious) {
      throw Object.assign(new Error("Invalid or unsafe memory content."), { statusCode: 400 });
    }
    patch.text = clean;
  }
  if (updates.layer && MEMORY_LAYERS.has(updates.layer)) patch.layer = updates.layer;
  if (Array.isArray(updates.tags)) patch.tags = updates.tags.slice(0, 8).map((t) => String(t).slice(0, 40));
  if (typeof updates.confidence === "number") patch.confidence = Math.min(1, Math.max(0.1, updates.confidence));

  await ref.set(patch, { merge: true });
  const updated = await ref.get();
  return { id: updated.id, ...updated.data() };
}

async function deleteUserMemory(uid, memoryId, db = null) {
  assertSafeId(uid, "uid");
  assertSafeId(memoryId, "memoryId");
  const fs = db || firestore();
  const ref = fs.collection("users").doc(uid).collection("memories").doc(memoryId);
  const snap = await ref.get();
  if (!snap.exists) throw Object.assign(new Error("Memory not found."), { statusCode: 404 });
  if (snap.data()?.uid && snap.data().uid !== uid) {
    throw Object.assign(new Error("Forbidden"), { statusCode: 403 });
  }
  await ref.delete();
  return { deleted: true, id: memoryId };
}

async function clearUserMemories(uid, db = null) {
  if (!uid) throw Object.assign(new Error("uid is required"), { statusCode: 400 });
  const fs = db || firestore();
  const snap = await fs.collection("users").doc(uid).collection("memories").get();
  let deleted = 0;
  for (const d of snap.docs) {
    await d.ref.delete();
    deleted += 1;
  }
  return { deleted };
}

/**
 * Global Knowledge & Procedural Memory (strictly verified/admin-approved).
 * Unverified user claims can NEVER be written directly as approved global knowledge.
 */
async function proposeGlobalKnowledge(
  { text, category = "educational", source = "research_verified", citations = [], confidence = 0.75, proposedBy = "learning_engine" },
  db = null
) {
  const clean = scrubPiiAndSecrets(String(text || "").trim()).slice(0, 1200);
  if (!clean || detectPromptInjection(clean).suspicious) {
    throw Object.assign(new Error("Invalid or unsafe knowledge candidate."), { statusCode: 400 });
  }
  const fs = db || firestore();
  const id = newMemoryId("know");
  const docData = {
    id,
    layer: "knowledge",
    category: String(category).slice(0, 60),
    text: clean,
    source: MEMORY_SOURCES.has(source) ? source : "research_verified",
    citations: Array.isArray(citations) ? citations.slice(0, 8) : [],
    confidence: Math.min(1, Math.max(0.1, Number(confidence) || 0.75)),
    status: "pending_review", // Must be verified/approved before entering global retrieval
    proposedBy: String(proposedBy).slice(0, 80),
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };
  await fs.collection("ai_knowledge_memory").doc(id).set(docData);
  return docData;
}

async function approveGlobalKnowledge(id, { approvedBy, approve = true }, db = null) {
  const fs = db || firestore();
  const ref = fs.collection("ai_knowledge_memory").doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw Object.assign(new Error("Knowledge item not found."), { statusCode: 404 });
  const status = approve ? "approved" : "rejected";
  await ref.set(
    {
      status,
      verified: approve,
      reviewedBy: String(approvedBy || "admin").slice(0, 128),
      reviewedAt: serverTs(),
      updatedAt: serverTs(),
    },
    { merge: true }
  );
  return { id, status };
}

module.exports = {
  MEMORY_LAYERS,
  MEMORY_SOURCES,
  jaccardSimilarity,
  buildShortTermMemory,
  normalizeMemoryInput,
  upsertUserMemory,
  extractCandidateMemories,
  parseAiExtractedMemories,
  extractMemoriesIntelligent,
  extractAndStoreMemories,
  MIN_EXTRACTION_CONFIDENCE,
  retrieveRelevantMemories,
  listUserMemories,
  updateUserMemory,
  deleteUserMemory,
  clearUserMemories,
  proposeGlobalKnowledge,
  approveGlobalKnowledge,
};
