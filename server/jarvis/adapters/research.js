/**
 * JARVIS Personal Context Engine — Research Workspace Adapter
 *
 * Owner-isolated read/search adapter over users/{uid}/researchProjects,
 * their notes, sources, and generated documents.
 */

const { userRoot, isSafeId, clip, clipInline, toIso } = require("../../workspace/common");
const { serializeProject } = require("../../workspace/research");
const { tokenize, scoreOverlap } = require("../../workspace/retrieval");

async function listResearchProjects(uid, { status, limit = 20 } = {}) {
  const snap = await userRoot(uid)
    .collection("researchProjects")
    .orderBy("updatedAt", "desc")
    .limit(40)
    .get()
    .catch(() => ({ docs: [] }));

  let projects = snap.docs.map((d) => {
    const p = serializeProject(d);
    return {
      ...p,
      href: `/research/${p.id}`,
    };
  });

  if (status) {
    projects = projects.filter((p) => p.status === status);
  } else {
    projects = projects.filter((p) => p.status !== "archived");
  }

  return {
    total: projects.length,
    projects: projects.slice(0, limit),
  };
}

async function getResearchProjectDetail(uid, projectId) {
  if (!isSafeId(projectId)) return null;
  const ref = userRoot(uid).collection("researchProjects").doc(projectId);
  const snap = await ref.get();
  if (!snap.exists) return null;

  const project = serializeProject(snap);
  const [notesSnap, sourcesSnap, docsSnap] = await Promise.all([
    ref.collection("notes").orderBy("updatedAt", "desc").limit(15).get().catch(() => ({ docs: [] })),
    ref.collection("sources").orderBy("createdAt", "desc").limit(15).get().catch(() => ({ docs: [] })),
    ref.collection("documents").orderBy("updatedAt", "desc").limit(10).get().catch(() => ({ docs: [] })),
  ]);

  return {
    ...project,
    href: `/research/${project.id}`,
    notes: notesSnap.docs.map((d) => {
      const data = d.data() || {};
      return {
        id: d.id,
        title: data.title || "Untitled Note",
        content: clip(data.content || "", 400),
        findingType: data.findingType || "summary",
        pinned: data.pinned === true,
        updatedAt: toIso(data.updatedAt),
      };
    }),
    sources: sourcesSnap.docs.map((d) => {
      const data = d.data() || {};
      return {
        id: d.id,
        title: data.title || "Untitled Source",
        type: data.type || "web",
        url: data.url || null,
        snippet: clip(data.snippet || "", 240),
        credibility: data.credibility || "web",
      };
    }),
    documents: docsSnap.docs.map((d) => {
      const data = d.data() || {};
      return {
        id: d.id,
        title: data.title || "Untitled Document",
        docType: data.docType || "report",
        summary: clip(data.content || data.summary || "", 320),
        updatedAt: toIso(data.updatedAt),
      };
    }),
  };
}

async function searchResearch(uid, query, { limit = 10 } = {}) {
  const cleanQuery = clipInline(query || "", 200);
  if (!cleanQuery) return { matches: [] };
  const qTokens = tokenize(cleanQuery);
  const { projects } = await listResearchProjects(uid, { limit: 30 });

  const scored = projects
    .map((p) => {
      const hay = `${p.name} ${p.objective} ${p.overview} ${p.description} ${(p.tags || []).join(" ")}`;
      const score = scoreOverlap(qTokens, hay);
      return { project: p, score };
    })
    .filter((item) => item.score > 0 || !qTokens.length)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => ({
      ...item.project,
      matchScore: item.score,
    }));

  return { matches: scored };
}

module.exports = {
  listResearchProjects,
  getResearchProjectDetail,
  searchResearch,
};
