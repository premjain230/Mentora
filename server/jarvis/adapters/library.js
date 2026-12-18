/**
 * JARVIS Personal Context Engine — Knowledge Library Adapter
 *
 * Owner-isolated adapter over users/{uid}/libraryResources.
 */

const { userRoot, clipInline } = require("../../workspace/common");
const { serializeResource } = require("../../workspace/library");
const { tokenize, scoreOverlap } = require("../../workspace/retrieval");

async function listLibraryItems(uid, { folder, limit = 20 } = {}) {
  const snap = await userRoot(uid)
    .collection("libraryResources")
    .orderBy("updatedAt", "desc")
    .limit(50)
    .get()
    .catch(() => ({ docs: [] }));

  let items = snap.docs
    .map((d) => serializeResource(d, false))
    .filter((r) => !r.archived)
    .map((r) => ({
      ...r,
      href: `/library`,
    }));

  if (folder) {
    items = items.filter((r) => String(r.folder || "").toLowerCase() === String(folder).toLowerCase());
  }

  return {
    total: items.length,
    items: items.slice(0, limit),
  };
}

async function searchLibrary(uid, query, { limit = 10 } = {}) {
  const cleanQuery = clipInline(query || "", 200);
  if (!cleanQuery) return { matches: [] };
  const qTokens = tokenize(cleanQuery);
  const { items } = await listLibraryItems(uid, { limit: 40 });

  const matches = items
    .map((item) => {
      const hay = `${item.title} ${item.summary} ${item.textContent} ${(item.tags || []).join(" ")} ${item.folder}`;
      return { item, score: scoreOverlap(qTokens, hay) };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((m) => ({
      ...m.item,
      matchScore: m.score,
    }));

  return { matches };
}

module.exports = {
  listLibraryItems,
  searchLibrary,
};
