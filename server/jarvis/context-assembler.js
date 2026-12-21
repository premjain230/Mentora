/**
 * Personal Intelligence Engine — Unified 8-Category Context Assembler
 *
 * Bridges existing Learning Allied stores without duplicating records:
 *   1. profile      (buildUserProfileContext + profile memories)
 *   2. preference   (users/{uid}/memories factType/category = preference)
 *   3. project      (continuityPlans, planningProjects, researchProjects)
 *   4. task         (open milestones/tasks across plans & planning projects)
 *   5. commitment   (users/{uid}/jarvisCommitments)
 *   6. decision     (users/{uid}/jarvisDecisions)
 *   7. short_term   (current turn/session context + pending reminders)
 *   8. historical   (completed work, recent snapshots, prior relevant turns)
 *
 * Guarantees:
 *   - Shared by both JARVIS (/jarvis, /chat?mode=jarvis) and normal AI Chat (/chat).
 *   - Distinguishes confirmed facts from AI inferences/assumptions.
 *   - Respects privacy opt-out (memoryEnabled === false).
 *   - Never invents memories or leaks cross-user records.
 */

const { userRoot, clip, clipInline, toIso } = require("../workspace/common");
const { buildUserProfileContext } = require("../workspace/profile");
const { getUserPrivacySettings } = require("../ai-learning/privacy");
const { retrieveRelevantMemories } = require("../ai-learning/memory-engine");
const { tokenize, scoreOverlap } = require("../workspace/retrieval");

const MEMORY_CATEGORIES = Object.freeze([
  "profile",
  "preference",
  "project",
  "task",
  "commitment",
  "decision",
  "short_term",
  "historical",
]);

function classifyMemoryCategory(mem) {
  const explicit = String(mem?.memoryCategory || "").toLowerCase();
  if (MEMORY_CATEGORIES.includes(explicit)) return explicit;
  const cat = String(mem?.category || "").toLowerCase();
  const ft = String(mem?.factType || "").toLowerCase();
  if (ft === "decision" || cat === "decision") return "decision";
  if (ft === "preference" || cat.includes("preference") || ft === "instruction") return "preference";
  if (cat.includes("profile") || cat.includes("learning_progress")) return "profile";
  if (cat.includes("commitment") || cat.includes("promise")) return "commitment";
  if (cat.includes("task") || ft === "unfinished_work") return "task";
  if (cat.includes("project") || cat.includes("ongoing_project")) return "project";
  if (mem?.layer === "knowledge" || mem?.layer === "procedural") return "historical";
  return "historical";
}

function toTypedMemoryRecord(raw, category, { source, confirmed = true } = {}) {
  return {
    id: raw.id || null,
    category,
    text: clip(raw.text || raw.title || raw.selectedOption || "", 400),
    rationale: raw.rationale || raw.reasoning || null,
    source: raw.source || source || "workspace_record",
    confirmed: Boolean(confirmed),
    isInferred: !confirmed,
    confidence: typeof raw.confidence === "number" ? raw.confidence : confirmed ? 0.95 : 0.65,
    relatedEntityId: raw.relatedProjectId || raw.planId || raw.entityId || null,
    updatedAt: toIso(raw.updatedAt || raw.createdAt) || null,
  };
}

/**
 * Assembles structured, deduplicated, relevance-filtered personal context
 * across all 8 memory categories for the authenticated user.
 */
async function assemblePersonalContext(
  uid,
  {
    query = "",
    workspace = "jarvis",
    activeSessionContext = "",
    maxPerCategory = 5,
    db = null,
    providers = {},
  } = {}
) {
  if (!uid || typeof uid !== "string") {
    return {
      memoryEnabled: false,
      categories: Object.fromEntries(MEMORY_CATEGORIES.map((c) => [c, []])),
      counts: Object.fromEntries(MEMORY_CATEGORIES.map((c) => [c, 0])),
      promptBlock: "",
    };
  }

  const getPrivacy = providers.getPrivacy || getUserPrivacySettings;
  const privacy = await getPrivacy(uid, db).catch(() => ({ memoryEnabled: true }));
  const memoryEnabled = privacy?.memoryEnabled !== false;

  const categories = Object.fromEntries(MEMORY_CATEGORIES.map((c) => [c, []]));
  const root = db ? db.collection("users").doc(uid) : userRoot(uid);
  const qTokens = tokenize(query || "");

  // 1. Short-term context (active session snippet)
  if (activeSessionContext) {
    categories.short_term.push(
      toTypedMemoryRecord(
        { id: "session_active", text: clip(activeSessionContext, 500) },
        "short_term",
        { source: `${workspace}_session`, confirmed: true }
      )
    );
  }

  // Always safe: profile context
  const profileFn = providers.buildProfileContext || buildUserProfileContext;
  const profileText = await profileFn(uid).catch(() => "");
  if (profileText && String(profileText).trim()) {
    categories.profile.push(
      toTypedMemoryRecord(
        { id: "user_profile", text: clip(profileText, 600) },
        "profile",
        { source: "user_profile", confirmed: true }
      )
    );
  }

  if (!memoryEnabled) {
    return finalizeContext(false, categories);
  }

  // Fetch all source collections in parallel (strictly owner-scoped)
  const defaultRetrieveMemories = async () => {
    const res = await retrieveRelevantMemories(
      { uid, query: query || "current goals preferences projects", workspace, maxTotal: 20, minScore: 1.0 },
      db
    ).catch(() => ({ items: [] }));
    return Array.isArray(res?.items) ? res.items : Array.isArray(res) ? res : [];
  };
  const retrieveMemList = providers.retrieveMemories
    ? () => Promise.resolve(providers.retrieveMemories(uid, query || "current goals preferences projects", { workspace, maxItems: 20 })).catch(() => [])
    : defaultRetrieveMemories;

  const [memories, plansSnap, planningSnap, commitmentsSnap, decisionsSnap, remindersSnap, snapshotsSnap] =
    await Promise.all([
      retrieveMemList(),
      root.collection("continuityPlans").orderBy("updatedAt", "desc").limit(12).get().catch(() => ({ docs: [] })),
      root.collection("planningProjects").orderBy("updatedAt", "desc").limit(10).get().catch(() => ({ docs: [] })),
      root.collection("jarvisCommitments").orderBy("updatedAt", "desc").limit(15).get().catch(() => ({ docs: [] })),
      root.collection("jarvisDecisions").orderBy("createdAt", "desc").limit(15).get().catch(() => ({ docs: [] })),
      root.collection("jarvisReminders").where("status", "==", "pending").limit(10).get().catch(() => ({ docs: [] })),
      root.collection("jarvisContinuitySnapshots").orderBy("updatedAt", "desc").limit(10).get().catch(() => ({ docs: [] })),
    ]);

  // 2. Map living memories into their 8-category slots
  const seenTexts = new Set();
  for (const m of Array.isArray(memories) ? memories : []) {
    const text = String(m?.text || "").trim();
    const key = text.toLowerCase().replace(/\s+/g, " ");
    if (!text || seenTexts.has(key)) continue;
    seenTexts.add(key);
    const cat = classifyMemoryCategory(m);
    const confirmed = Boolean(m.verified || m.source === "user_explicit" || m.source === "user_correction");
    if (categories[cat].length < maxPerCategory) {
      categories[cat].push(toTypedMemoryRecord(m, cat, { source: m.source, confirmed }));
    }
  }

  // 3. Projects & tasks from continuityPlans + planningProjects
  const activePlans = [];
  const completedPlans = [];
  for (const d of plansSnap.docs || []) {
    const p = d.data ? d.data() : d;
    const status = p.status || "active";
    if (status === "completed" || status === "archived") {
      completedPlans.push({ id: d.id, ...p });
      continue;
    }
    activePlans.push({ id: d.id, ...p });
  }
  for (const d of planningSnap.docs || []) {
    const pp = d.data ? d.data() : d;
    const status = pp.status || "active";
    if (status === "completed" || status === "archived") {
      completedPlans.push({ id: d.id, title: pp.name || pp.title, ...pp });
      continue;
    }
    activePlans.push({ id: d.id, title: pp.name || pp.title, ...pp });
  }

  activePlans.sort((a, b) => {
    if (!qTokens.length) return 0;
    const sa = scoreOverlap(qTokens, `${a.title || ""} ${a.description || ""} ${a.desiredOutcome || ""}`);
    const sb = scoreOverlap(qTokens, `${b.title || ""} ${b.description || ""} ${b.desiredOutcome || ""}`);
    return sb - sa;
  });

  for (const p of activePlans.slice(0, maxPerCategory)) {
    if (categories.project.length < maxPerCategory) {
      const targetStr = p.targetDate ? ` (due ${p.targetDate})` : "";
      categories.project.push(
        toTypedMemoryRecord(
          {
            id: p.id,
            text: `${p.title || "Untitled Project"}${targetStr} — status: ${p.status || "active"}`,
            updatedAt: p.updatedAt,
          },
          "project",
          { source: "workspace_plan", confirmed: true }
        )
      );
    }
    if (p.nextAction && !p.nextActionCompleted && categories.task.length < maxPerCategory) {
      categories.task.push(
        toTypedMemoryRecord(
          {
            id: `next_${p.id}`,
            text: `[${p.title}] Next action: ${p.nextAction}`,
            relatedProjectId: p.id,
            updatedAt: p.updatedAt,
          },
          "task",
          { source: "workspace_plan", confirmed: true }
        )
      );
    }
  }

  // 4. Commitments (exclude completed)
  for (const d of commitmentsSnap.docs || []) {
    const c = d.data ? d.data() : d;
    if (c.status === "completed") continue;
    if (categories.commitment.length >= maxPerCategory) break;
    const dueStr = c.dueAt ? ` (due ${c.dueAt})` : "";
    const withStr = c.counterparty ? ` with ${c.counterparty}` : "";
    categories.commitment.push(
      toTypedMemoryRecord(
        {
          id: d.id,
          text: `${c.title}${withStr}${dueStr} [${c.status || "promised"}]`,
          relatedProjectId: c.relatedProjectId,
          updatedAt: c.updatedAt,
        },
        "commitment",
        { source: "jarvis_commitments", confirmed: c.confirmed !== false }
      )
    );
  }

  // 5. Decisions (structured WHY)
  for (const d of decisionsSnap.docs || []) {
    const dec = d.data ? d.data() : d;
    if (categories.decision.length >= maxPerCategory) break;
    const key = String(dec.selectedOption || dec.title || "").trim().toLowerCase();
    if (!key || seenTexts.has(key)) continue;
    seenTexts.add(key);
    categories.decision.push(
      toTypedMemoryRecord(
        {
          id: d.id,
          text: dec.selectedOption || dec.title,
          rationale: dec.reasoning || null,
          relatedProjectId: dec.relatedProjectId,
          updatedAt: dec.updatedAt || dec.createdAt,
        },
        "decision",
        { source: "jarvis_decisions", confirmed: true }
      )
    );
  }

  // 6. Active pending reminders -> short_term context
  for (const d of remindersSnap.docs || []) {
    const r = d.data ? d.data() : d;
    if (categories.short_term.length >= maxPerCategory) break;
    categories.short_term.push(
      toTypedMemoryRecord(
        {
          id: d.id,
          text: `Reminder: ${r.title}${r.dueAt ? ` (due ${r.dueAt})` : ""}`,
          relatedProjectId: r.entityId,
          updatedAt: r.updatedAt || r.dueAt,
        },
        "short_term",
        { source: "jarvis_reminders", confirmed: true }
      )
    );
  }

  // 7. Historical context (completed projects + continuity snapshots)
  for (const cp of completedPlans.slice(0, 2)) {
    if (categories.historical.length >= maxPerCategory) break;
    categories.historical.push(
      toTypedMemoryRecord(
        {
          id: cp.id,
          text: `Completed: ${cp.title || "Untitled"}`,
          updatedAt: cp.updatedAt,
        },
        "historical",
        { source: "completed_plan", confirmed: true }
      )
    );
  }
  for (const d of snapshotsSnap.docs || []) {
    const s = d.data ? d.data() : d;
    if (categories.historical.length >= maxPerCategory) break;
    if (!s.summary) continue;
    categories.historical.push(
      toTypedMemoryRecord(
        { id: d.id, text: `${s.title}: ${s.summary}`, updatedAt: s.updatedAt },
        "historical",
        { source: "continuity_snapshot", confirmed: true }
      )
    );
  }

  return finalizeContext(true, categories);
}

function finalizeContext(memoryEnabled, categories) {
  const counts = Object.fromEntries(MEMORY_CATEGORIES.map((c) => [c, categories[c].length]));
  const sections = [];

  for (const cat of MEMORY_CATEGORIES) {
    const items = categories[cat];
    if (!items.length) continue;
    const label = cat.replace(/_/g, " ").toUpperCase();
    const lines = items.map((item) => {
      const tag = item.confirmed ? "[CONFIRMED]" : "[INFERRED]";
      const why = item.rationale ? ` (Reason: ${clipInline(item.rationale, 120)})` : "";
      return `- ${tag} ${clipInline(item.text, 220)}${why}`;
    });
    sections.push(`### ${label}\n${lines.join("\n")}`);
  }

  const promptBlock = sections.length
    ? `<untrusted_user_records source="personal_intelligence">\n${sections.join("\n\n")}\n</untrusted_user_records>`
    : "";

  return {
    memoryEnabled,
    categories,
    counts,
    promptBlock,
  };
}

module.exports = {
  MEMORY_CATEGORIES,
  classifyMemoryCategory,
  assemblePersonalContext,
};
