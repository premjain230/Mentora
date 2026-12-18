/**
 * JARVIS Personal Knowledge Graph
 *
 * Builds and queries an owner-isolated graph connecting:
 *   People (Friends) <-> Plans/Goals <-> Planning Projects <-> Research Projects
 *   <-> Library Docs <-> Decisions & Living Memories
 *
 * Example path:
 *   Learning Allied -> International Launch -> SEO Research -> Next Action
 */

const { clipInline } = require("../workspace/common");
const { tokenize, scoreOverlap } = require("../workspace/retrieval");
const plansAdapter = require("./adapters/plans");
const planningAdapter = require("./adapters/planning");
const researchAdapter = require("./adapters/research");
const libraryAdapter = require("./adapters/library");
const friendsAdapter = require("./adapters/friends");
const memoryAdapter = require("./adapters/memory");

async function buildPersonalKnowledgeGraph(uid) {
  const [plansRes, planningRes, researchRes, libraryRes, friendsRes, memoriesRes] = await Promise.all([
    plansAdapter.listPlans(uid, { limit: 25 }).catch(() => ({ plans: [] })),
    planningAdapter.listPlanningProjects(uid, { limit: 20 }).catch(() => ({ projects: [] })),
    researchAdapter.listResearchProjects(uid, { limit: 20 }).catch(() => ({ projects: [] })),
    libraryAdapter.listLibraryItems(uid, { limit: 25 }).catch(() => ({ items: [] })),
    friendsAdapter.listFriends(uid).catch(() => ({ friends: [] })),
    memoryAdapter.listJarvisMemories(uid, { limit: 30 }).catch(() => ({ memories: [] })),
  ]);

  const nodes = [];
  const edges = [];
  const nodeMap = new Map();

  const addNode = (node) => {
    if (!node?.id || nodeMap.has(node.id)) return;
    nodeMap.set(node.id, node);
    nodes.push(node);
  };

  const addEdge = (from, to, relation) => {
    if (!from || !to || from === to) return;
    edges.push({ from, to, relation });
  };

  for (const p of plansRes.plans || []) {
    const nid = `plan:${p.id}`;
    addNode({
      id: nid,
      type: "plan",
      label: p.title,
      status: p.status,
      href: p.href,
      text: `${p.title} ${p.desiredOutcome || ""} ${p.nextAction || ""}`,
    });
    if (p.nextAction && !p.nextActionCompleted) {
      const aid = `action:${p.id}`;
      addNode({
        id: aid,
        type: "next_action",
        label: clipInline(p.nextAction, 80),
        href: p.href,
        text: p.nextAction,
      });
      addEdge(nid, aid, "next_action");
    }
  }

  for (const pp of planningRes.projects || []) {
    const nid = `planning:${pp.id}`;
    addNode({
      id: nid,
      type: "planning_project",
      label: pp.name,
      status: pp.status,
      href: pp.href,
      text: `${pp.name} ${pp.objective || ""}`,
    });
    if (pp.linkedResearchId) {
      addEdge(nid, `research:${pp.linkedResearchId}`, "informed_by");
    }
  }

  for (const rp of researchRes.projects || []) {
    const nid = `research:${rp.id}`;
    addNode({
      id: nid,
      type: "research",
      label: rp.name,
      status: rp.status,
      href: rp.href,
      text: `${rp.name} ${rp.objective || ""} ${(rp.tags || []).join(" ")}`,
    });
    for (const lpId of rp.linkedPlanIds || []) {
      addEdge(nid, `plan:${lpId}`, "supports_plan");
    }
  }

  for (const item of libraryRes.items || []) {
    const nid = `library:${item.id}`;
    addNode({
      id: nid,
      type: "library",
      label: item.title,
      href: item.href,
      text: `${item.title} ${item.summary || ""} ${(item.tags || []).join(" ")}`,
    });
    if (item.originEntityId && item.originWorkspace === "research") {
      addEdge(`research:${item.originEntityId}`, nid, "produced_doc");
    }
  }

  for (const f of (friendsRes.friends || []).slice(0, 20)) {
    addNode({
      id: `person:${f.uid}`,
      type: "person",
      label: f.displayName || f.username || "Friend",
      href: "/friends",
      text: `${f.displayName || ""} ${f.headline || ""}`,
    });
  }

  for (const m of memoriesRes.memories || []) {
    const nid = `memory:${m.id}`;
    addNode({
      id: nid,
      type: m.factType === "decision" ? "decision" : "memory",
      label: clipInline(m.text, 70),
      rationale: m.rationale || null,
      href: "/jarvis?tab=memory",
      text: `${m.text} ${m.rationale || ""} ${(m.tags || []).join(" ")}`,
    });
    for (const relId of m.relatedEntityIds || []) {
      if (nodeMap.has(`plan:${relId}`)) addEdge(nid, `plan:${relId}`, "relates_to");
      if (nodeMap.has(`research:${relId}`)) addEdge(nid, `research:${relId}`, "relates_to");
      if (nodeMap.has(`planning:${relId}`)) addEdge(nid, `planning:${relId}`, "relates_to");
    }
  }

  // Semantic linking between Plans, Research, and Decisions when they share strong keyword overlap
  const planNodes = nodes.filter((n) => n.type === "plan" || n.type === "planning_project");
  const otherNodes = nodes.filter((n) => n.type === "research" || n.type === "decision" || n.type === "memory");
  for (const pn of planNodes) {
    const pTokens = tokenize(pn.text);
    if (pTokens.length < 2) continue;
    for (const on of otherNodes) {
      if (scoreOverlap(pTokens, on.text) >= 12) {
        addEdge(pn.id, on.id, "topic_related");
      }
    }
  }

  return {
    nodeCount: nodes.length,
    edgeCount: edges.length,
    nodes,
    edges,
  };
}

async function queryKnowledgeGraph(uid, query, { limit = 12 } = {}) {
  const graph = await buildPersonalKnowledgeGraph(uid);
  const cleanQuery = clipInline(query || "", 160);
  if (!cleanQuery) {
    return {
      ...graph,
      matchedNodes: graph.nodes.slice(0, limit),
    };
  }

  const qTokens = tokenize(cleanQuery);
  const scored = graph.nodes
    .map((n) => ({ node: n, score: scoreOverlap(qTokens, `${n.label} ${n.text}`) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const matchedIds = new Set(scored.map((s) => s.node.id));
  const connectedEdges = graph.edges.filter((e) => matchedIds.has(e.from) || matchedIds.has(e.to));
  const neighborIds = new Set();
  for (const e of connectedEdges) {
    neighborIds.add(e.from);
    neighborIds.add(e.to);
  }

  const relatedNodes = graph.nodes.filter((n) => neighborIds.has(n.id));

  return {
    query: cleanQuery,
    matchedNodes: scored.map((s) => s.node),
    relatedNodes,
    edges: connectedEdges,
  };
}

module.exports = {
  buildPersonalKnowledgeGraph,
  queryKnowledgeGraph,
};
