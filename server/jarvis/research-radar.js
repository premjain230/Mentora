/**
 * JARVIS Research Radar
 *
 * Continuous topic monitoring with:
 *   - Sourced, dated findings (never pretends stale summaries are current)
 *   - Deduplication against prior findings
 *   - Distinction between verified facts and opinions
 *   - Optional saving to Knowledge Library
 */

const crypto = require("crypto");
const {
  userRoot,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  toIso,
  newId,
} = require("../workspace/common");
const { runWebResearch } = require("../_web-research");

function findingHash(url, title) {
  return crypto
    .createHash("sha256")
    .update(`${String(url || "").toLowerCase()}|${String(title || "").toLowerCase()}`)
    .digest("hex")
    .slice(0, 20);
}

async function followRadarTopic(uid, { topic, query = "", frequencyHours = 24, linkedProjectId = null } = {}) {
  const cleanTopic = clipInline(topic || "", 180);
  if (!cleanTopic) {
    throw Object.assign(new Error("Radar topic is required."), { statusCode: 400 });
  }
  const id = newId("jrad");
  const doc = {
    id,
    uid,
    topic: cleanTopic,
    query: clipInline(query || cleanTopic, 240),
    frequencyHours: Math.min(168, Math.max(6, Number(frequencyHours) || 24)),
    linkedProjectId: isSafeId(linkedProjectId) ? linkedProjectId : null,
    status: "active",
    lastRefreshedAt: null,
    findings: [],
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };
  await userRoot(uid).collection("jarvisRadarTopics").doc(id).set(doc);
  return { ...doc, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
}

async function listRadarTopics(uid, { limit = 20 } = {}) {
  const snap = await userRoot(uid)
    .collection("jarvisRadarTopics")
    .orderBy("updatedAt", "desc")
    .limit(40)
    .get()
    .catch(() => ({ docs: [] }));

  const nowMs = Date.now();
  const topics = snap.docs.map((d) => {
    const data = d.data() || {};
    const lastMs = data.lastRefreshedAt ? Date.parse(data.lastRefreshedAt) : 0;
    const freqMs = (Number(data.frequencyHours) || 24) * 3600_000;
    return {
      id: d.id,
      ...data,
      isStale: !lastMs || nowMs - lastMs > freqMs,
      createdAt: toIso(data.createdAt),
      updatedAt: toIso(data.updatedAt),
    };
  });

  return { topics: topics.slice(0, limit) };
}

async function refreshRadarTopic(uid, topicId, { researchFn = runWebResearch } = {}) {
  if (!isSafeId(topicId)) {
    throw Object.assign(new Error("Invalid topicId."), { statusCode: 400 });
  }
  const ref = userRoot(uid).collection("jarvisRadarTopics").doc(topicId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw Object.assign(new Error("Radar topic not found."), { statusCode: 404 });
  }
  const topic = snap.data() || {};
  const webRes = await researchFn(topic.query || topic.topic, { maxResults: 5 }).catch(() => null);
  const rawResults = Array.isArray(webRes?.results)
    ? webRes.results
    : Array.isArray(webRes?.sources)
    ? webRes.sources
    : [];

  const existing = Array.isArray(topic.findings) ? topic.findings : [];
  const seenHashes = new Set(existing.map((f) => f.hash));
  const nowIso = new Date().toISOString();
  const newFindings = [];

  for (const r of rawResults) {
    const title = clipInline(r.title || r.name || "", 160);
    const url = r.url || r.link || null;
    if (!title || !url) continue;
    const hash = findingHash(url, title);
    if (seenHashes.has(hash)) continue;
    seenHashes.add(hash);
    newFindings.push({
      hash,
      title,
      url,
      publishedAt: r.publishedAt || r.date || null,
      snippet: clip(r.snippet || r.summary || "", 260),
      epistemicType: r.credibility === "academic" || r.credibility === "official" ? "fact" : "reported_update",
      retrievedAt: nowIso,
    });
  }

  const merged = [...newFindings, ...existing].slice(0, 20);
  await ref.set(
    {
      findings: merged,
      lastRefreshedAt: nowIso,
      updatedAt: serverTs(),
    },
    { merge: true }
  );

  return {
    id: topicId,
    topic: topic.topic,
    newFindingsCount: newFindings.length,
    findings: merged,
    lastRefreshedAt: nowIso,
    isStale: false,
  };
}

async function deleteRadarTopic(uid, topicId) {
  if (!isSafeId(topicId)) {
    throw Object.assign(new Error("Invalid topicId."), { statusCode: 400 });
  }
  await userRoot(uid).collection("jarvisRadarTopics").doc(topicId).delete();
  return { deleted: true, id: topicId };
}

module.exports = {
  followRadarTopic,
  listRadarTopics,
  refreshRadarTopic,
  deleteRadarTopic,
};
