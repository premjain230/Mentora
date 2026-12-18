/**
 * JARVIS Universal Search Engine
 *
 * Searches across all authorized Learning Allied modules for the authenticated user:
 *   - Plans (continuityPlans & planningProjects)
 *   - Research Workspace
 *   - Knowledge Library
 *   - General AI Conversations & JARVIS Sessions
 *   - Living Memories & Decisions
 *   - Shared Spaces (membership-checked)
 *   - Connected Google Drive / Calendar (only if user has authorized OAuth scopes)
 */

const { clip, clipInline, userRoot, toIso } = require("../workspace/common");
const { tokenize, scoreOverlap } = require("../workspace/retrieval");
const plansAdapter = require("./adapters/plans");
const planningAdapter = require("./adapters/planning");
const researchAdapter = require("./adapters/research");
const libraryAdapter = require("./adapters/library");
const conversationsAdapter = require("./adapters/conversations");
const sharedSpaceAdapter = require("./adapters/sharedSpace");
const memoryAdapter = require("./adapters/memory");

async function universalSearch(
  uid,
  query,
  { modules = null, type = null, dateFrom = null, dateTo = null, limit = 20, includeGoogle = true } = {}
) {
  const cleanQuery = clipInline(query || "", 240);
  if (!cleanQuery) {
    return { query: "", total: 0, results: [], searchedModules: [] };
  }

  const allowed = Array.isArray(modules) && modules.length > 0 ? new Set(modules) : null;
  const shouldSearch = (m) => !allowed || allowed.has(m);
  const qTokens = tokenize(cleanQuery);
  const lowerPhrase = cleanQuery.toLowerCase();
  const boostExact = (hay, baseScore) =>
    String(hay || "").toLowerCase().includes(lowerPhrase) ? (baseScore || 5) + 25 : baseScore;
  const results = [];
  const searchedModules = [];

  const tasks = [];

  if (shouldSearch("plans")) {
    searchedModules.push("plans");
    tasks.push(
      plansAdapter
        .searchPlans(uid, cleanQuery)
        .then((res) => {
          for (const p of res.matches || []) {
            results.push({
              id: p.id,
              module: "plans",
              type: "plan",
              title: p.title,
              snippet: clip(p.description || p.desiredOutcome || p.nextAction || "", 200),
              score: p.matchScore || 10,
              href: p.href,
              updatedAt: p.updatedAt || null,
            });
          }
        })
        .catch(() => {})
    );
  }

  if (shouldSearch("planning")) {
    searchedModules.push("planning");
    tasks.push(
      planningAdapter
        .searchPlanningProjects(uid, cleanQuery, { limit: 8 })
        .then((res) => {
          for (const p of res.matches || []) {
            results.push({
              id: p.id,
              module: "planning",
              type: "planning_project",
              title: p.name,
              snippet: clip(p.objective || p.overview || p.description || "", 200),
              score: p.matchScore || 10,
              href: p.href,
              updatedAt: p.updatedAt || null,
            });
          }
        })
        .catch(() => {})
    );
  }

  if (shouldSearch("research")) {
    searchedModules.push("research");
    tasks.push(
      researchAdapter
        .searchResearch(uid, cleanQuery, { limit: 8 })
        .then((res) => {
          for (const r of res.matches || []) {
            results.push({
              id: r.id,
              module: "research",
              type: "research_project",
              title: r.name,
              snippet: clip(r.objective || r.overview || r.description || "", 200),
              score: r.matchScore || 10,
              href: r.href,
              updatedAt: r.updatedAt || null,
            });
          }
        })
        .catch(() => {})
    );
  }

  if (shouldSearch("library")) {
    searchedModules.push("library");
    tasks.push(
      libraryAdapter
        .searchLibrary(uid, cleanQuery, { limit: 8 })
        .then((res) => {
          for (const item of res.matches || []) {
            results.push({
              id: item.id,
              module: "library",
              type: item.resourceType || "document",
              title: item.title,
              snippet: clip(item.summary || item.textContent || "", 200),
              score: item.matchScore || 10,
              href: item.href,
              updatedAt: item.updatedAt || null,
            });
          }
        })
        .catch(() => {})
    );
  }

  if (shouldSearch("conversations")) {
    searchedModules.push("conversations");
    tasks.push(
      conversationsAdapter
        .searchConversations(uid, cleanQuery, { limit: 8 })
        .then((res) => {
          for (const c of res.conversations || []) {
            const hay = `${c.title || ""} ${c.preview || c.summary || ""}`;
            const score = scoreOverlap(qTokens, hay);
            results.push({
              id: c.id,
              module: "conversations",
              type: "conversation",
              title: c.title || "Conversation",
              snippet: clip(c.preview || c.summary || "", 200),
              score: score || 5,
              href: c.href || "/chat",
              updatedAt: c.updatedAt || null,
            });
          }
        })
        .catch(() => {})
    );
  }

  if (shouldSearch("memory")) {
    searchedModules.push("memory");
    tasks.push(
      memoryAdapter
        .getRelevantMemoriesForJarvis(uid, cleanQuery, { maxItems: 8 })
        .then((res) => {
          for (const m of res.memories || []) {
            const score = scoreOverlap(qTokens, `${m.text} ${m.rationale || ""}`);
            if (score > 0 || !qTokens.length) {
              results.push({
                id: m.id,
                module: "memory",
                type: m.factType || "memory",
                title: clipInline(m.text, 90),
                snippet: m.rationale ? `Why: ${clip(m.rationale, 160)}` : clip(m.text, 200),
                score: (score || 4) + (m.verified ? 2 : 0),
                href: "/jarvis?tab=memory",
                updatedAt: m.updatedAt || null,
              });
            }
          }
        })
        .catch(() => {})
    );
  }

  if (shouldSearch("shared_space")) {
    searchedModules.push("shared_space");
    tasks.push(
      sharedSpaceAdapter
        .getSharedSpaces(uid)
        .then((res) => {
          for (const s of res.spaces || []) {
            const hay = `${s.name || ""} ${s.description || ""}`;
            const score = scoreOverlap(qTokens, hay);
            if (score > 0) {
              results.push({
                id: s.id,
                module: "shared_space",
                type: "shared_space",
                title: s.name || "Shared Space",
                snippet: clip(s.description || "", 200),
                score,
                href: s.href || `/collab/${s.id}`,
                updatedAt: s.updatedAt || null,
              });
            }
          }
        })
        .catch(() => {})
    );
  }

  if (includeGoogle && shouldSearch("google_workspace")) {
    tasks.push(
      (async () => {
        try {
          const googleAdapter = require("./adapters/googleWorkspace");
          const status = await googleAdapter.getGoogleStatus(uid);
          if (status.hasDriveRead) {
            searchedModules.push("google_drive");
            const driveRes = await googleAdapter.searchDriveFiles(uid, { query: cleanQuery, pageSize: 5 });
            for (const f of driveRes.files || []) {
              results.push({
                id: f.id,
                module: "google_drive",
                type: "drive_file",
                title: f.name,
                snippet: `Google Drive (${f.mimeType})`,
                score: 8,
                href: f.webViewLink || "/settings",
                updatedAt: f.modifiedTime || null,
              });
            }
          }
        } catch {}
      })()
    );
  }

  if (shouldSearch("decisions")) {
    searchedModules.push("decisions");
    tasks.push(
      userRoot(uid)
        .collection("jarvisDecisions")
        .orderBy("createdAt", "desc")
        .limit(30)
        .get()
        .then((snap) => {
          for (const d of snap.docs) {
            const data = d.data() || {};
            const hay = `${data.title || ""} ${data.selectedOption || ""} ${data.reasoning || ""} ${data.context || ""}`;
            const score = boostExact(hay, scoreOverlap(qTokens, hay));
            if (score > 0) {
              results.push({
                id: d.id,
                module: "decisions",
                type: "decision",
                title: data.title || data.selectedOption || "Decision",
                snippet: clip(data.reasoning || data.context || "", 200),
                score,
                href: "/jarvis?tab=memory",
                updatedAt: toIso(data.updatedAt || data.createdAt),
              });
            }
          }
        })
        .catch(() => {})
    );
  }

  if (shouldSearch("captures")) {
    searchedModules.push("captures");
    tasks.push(
      userRoot(uid)
        .collection("jarvisCaptures")
        .orderBy("createdAt", "desc")
        .limit(30)
        .get()
        .then((snap) => {
          for (const d of snap.docs) {
            const data = d.data() || {};
            const hay = `${data.title || ""} ${data.rawText || ""} ${(data.tags || []).join(" ")}`;
            const score = boostExact(hay, scoreOverlap(qTokens, hay));
            if (score > 0) {
              results.push({
                id: d.id,
                module: "captures",
                type: data.category || "capture",
                title: data.title || clipInline(data.rawText || "Captured item", 80),
                snippet: clip(data.rawText || "", 200),
                score,
                href: "/jarvis?tab=capture",
                updatedAt: toIso(data.createdAt),
              });
            }
          }
        })
        .catch(() => {})
    );
  }

  await Promise.all(tasks);

  let filtered = results;
  if (type) {
    filtered = filtered.filter((r) => r.type === type);
  }
  if (dateFrom) {
    filtered = filtered.filter((r) => !r.updatedAt || r.updatedAt >= dateFrom);
  }
  if (dateTo) {
    filtered = filtered.filter((r) => !r.updatedAt || r.updatedAt <= dateTo);
  }

  filtered.sort((a, b) => (b.score || 0) - (a.score || 0));

  return {
    query: cleanQuery,
    total: filtered.length,
    searchedModules,
    results: filtered.slice(0, limit),
  };
}

module.exports = {
  universalSearch,
};
