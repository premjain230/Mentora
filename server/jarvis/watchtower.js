/**
 * JARVIS Proactive Watchtower
 *
 * Monitors user-selected projects, goals, deadlines, research topics,
 * companies, technology developments, and public information.
 * Compares new state with previous snapshots using deterministic hashing
 * to prevent duplicate notifications.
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
const intelligence = require("./intelligence");

const WATCH_CATEGORIES = new Set([
  "project",
  "goal",
  "deadline",
  "research_topic",
  "company",
  "technology",
  "task",
  "public_info",
]);

function hashDigest(str) {
  return crypto.createHash("sha256").update(String(str || "")).digest("hex").slice(0, 24);
}

async function createWatch(
  uid,
  { title, category = "technology", query = "", relatedEntityId = null, frequencyHours = 24, notifyEnabled = true } = {}
) {
  const cleanTitle = clipInline(title || "", 180);
  if (!cleanTitle) {
    throw Object.assign(new Error("Watch title is required."), { statusCode: 400 });
  }
  const cleanCat = WATCH_CATEGORIES.has(category) ? category : "technology";
  const id = newId("jwatch");
  const doc = {
    id,
    uid,
    title: cleanTitle,
    category: cleanCat,
    query: clipInline(query || cleanTitle, 240),
    relatedEntityId: isSafeId(relatedEntityId) ? relatedEntityId : null,
    frequencyHours: Math.min(168, Math.max(1, Number(frequencyHours) || 24)),
    notifyEnabled: Boolean(notifyEnabled),
    status: "active",
    lastCheckedAt: null,
    lastChangedAt: null,
    lastSnapshotHash: null,
    lastSummary: null,
    lastSources: [],
    recommendedNextStep: null,
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };
  await userRoot(uid).collection("jarvisWatches").doc(id).set(doc);
  return { ...doc, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
}

async function listWatches(uid, { activeOnly = true, limit = 25 } = {}) {
  const snap = await userRoot(uid)
    .collection("jarvisWatches")
    .orderBy("updatedAt", "desc")
    .limit(40)
    .get()
    .catch(() => ({ docs: [] }));

  let watches = snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    createdAt: toIso(d.data()?.createdAt),
    updatedAt: toIso(d.data()?.updatedAt),
  }));

  if (activeOnly) {
    watches = watches.filter((w) => w.status === "active");
  }
  return { watches: watches.slice(0, limit) };
}

async function runWatchCheck(uid, watchId, { researchFn = runWebResearch } = {}) {
  if (!isSafeId(watchId)) {
    throw Object.assign(new Error("Invalid watchId."), { statusCode: 400 });
  }
  const ref = userRoot(uid).collection("jarvisWatches").doc(watchId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw Object.assign(new Error("Watch not found."), { statusCode: 404 });
  }
  const watch = snap.data() || {};
  const nowIso = new Date().toISOString();

  let summary = "";
  let sources = [];
  let recommendedNextStep = "";

  if (["project", "goal", "deadline", "task"].includes(watch.category)) {
    const report = await intelligence.getProjectWatcherReport(uid);
    const target = watch.relatedEntityId
      ? report.projects.find((p) => p.id === watch.relatedEntityId)
      : report.projects.find((p) => p.title.toLowerCase().includes(String(watch.title || "").toLowerCase()));
    if (target) {
      summary = `${target.title}: ${target.progressPct}% complete${target.isOverdue ? " (Overdue)" : ""}${target.isStalled ? ` (Stalled ${target.daysSinceUpdate}d)` : ""}.`;
      recommendedNextStep = target.nextAction || `Review "${target.title}".`;
      sources = [{ title: target.title, url: target.href }];
    } else {
      summary = `Monitored internal watch "${watch.title}" — ${report.totalActive} active projects checked.`;
      recommendedNextStep = "Review active project milestones.";
    }
  } else {
    const webRes = await researchFn(watch.query || watch.title, { maxResults: 4 }).catch(() => null);
    const items = Array.isArray(webRes?.results) ? webRes.results : Array.isArray(webRes?.sources) ? webRes.sources : [];
    if (items.length === 0) {
      await ref.set({ lastCheckedAt: nowIso, updatedAt: serverTs() }, { merge: true });
      return { id: watchId, checked: true, changed: false, reason: "no_sources_returned" };
    }
    sources = items.slice(0, 4).map((s) => ({
      title: clipInline(s.title || s.name || "Source", 140),
      url: s.url || s.link || null,
      publishedAt: s.publishedAt || s.date || null,
    }));
    summary = items
      .slice(0, 3)
      .map((s) => `${s.title || "Update"}: ${clip(s.snippet || s.summary || "", 160)}`)
      .join(" | ");
    recommendedNextStep = `Review the latest update for "${watch.title}" and assess impact on your plans.`;
  }

  const nextHash = hashDigest(summary);
  const changed = Boolean(summary) && nextHash !== watch.lastSnapshotHash;

  await ref.set(
    {
      lastCheckedAt: nowIso,
      lastSnapshotHash: nextHash,
      lastSummary: clip(summary, 900),
      lastSources: sources,
      recommendedNextStep: clipInline(recommendedNextStep, 220),
      ...(changed ? { lastChangedAt: nowIso } : {}),
      updatedAt: serverTs(),
    },
    { merge: true }
  );

  return {
    id: watchId,
    checked: true,
    changed,
    summary,
    sources,
    recommendedNextStep,
    lastCheckedAt: nowIso,
  };
}

async function deleteWatch(uid, watchId) {
  if (!isSafeId(watchId)) {
    throw Object.assign(new Error("Invalid watchId."), { statusCode: 400 });
  }
  await userRoot(uid).collection("jarvisWatches").doc(watchId).delete();
  return { deleted: true, id: watchId };
}

module.exports = {
  WATCH_CATEGORIES,
  createWatch,
  listWatches,
  runWatchCheck,
  deleteWatch,
};
