/**
 * JARVIS Universal Capture — Never Lose an Idea
 *
 * Single intake for text, voice notes, images/files/links, ideas, and tasks.
 * Classifies deterministically first (zero unnecessary LLM calls), links to
 * related projects, and stores in users/{uid}/jarvisCaptures without silently
 * mutating plans or commitments.
 */

const {
  userRoot,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  toIso,
  newId,
} = require("../workspace/common");
const { tokenize, scoreOverlap } = require("../workspace/retrieval");
const plansAdapter = require("./adapters/plans");
const researchAdapter = require("./adapters/research");

const CAPTURE_CATEGORIES = new Set([
  "idea",
  "reminder",
  "task",
  "decision",
  "project",
  "research",
  "knowledge",
  "note",
  "milestone",
]);

function classifyCaptureDeterministic(text = "", inputType = "text") {
  const lower = String(text || "").toLowerCase();
  if (/\b(idea|what if|we should|feature|product idea|brainstorm|concept)\b/i.test(lower)) {
    return { category: "idea", confidence: 0.9, reason: "Contains ideation phrasing." };
  }
  if (/\b(remind me|don't forget|reminder|remember to)\b/i.test(lower)) {
    return { category: "reminder", confidence: 0.9, reason: "Explicit reminder phrasing." };
  }
  if (/\b(decided|decision|we chose|going with|selected)\b/i.test(lower)) {
    return { category: "decision", confidence: 0.88, reason: "Records a choice or decision." };
  }
  if (/\b(milestone|checkpoint|phase \d|deliverable)\b/i.test(lower)) {
    return { category: "milestone", confidence: 0.85, reason: "References a milestone or deliverable." };
  }
  if (/\b(research|paper|study|investigate|look into|benchmark|competitor)\b/i.test(lower)) {
    return { category: "research", confidence: 0.85, reason: "References research or investigation." };
  }
  if (/\b(todo|to-do|task|need to|must finish|action item|fix|build|create|write)\b/i.test(lower)) {
    return { category: "task", confidence: 0.82, reason: "Actionable task phrasing." };
  }
  if (/\b(project|launch|initiative|campaign)\b/i.test(lower)) {
    return { category: "project", confidence: 0.8, reason: "References a project or initiative." };
  }
  if (/\b(fact|insight|learned|til|reference|guide|how to|definition)\b/i.test(lower) || inputType === "document" || inputType === "image") {
    return { category: "knowledge", confidence: 0.78, reason: "Informational or reference material." };
  }
  return { category: "note", confidence: 0.72, reason: "General personal note." };
}

async function captureItem(
  uid,
  { text = "", title = "", inputType = "text", category = null, attachmentRef = null, tags = [] } = {}
) {
  const cleanText = clip(text || "", 4000);
  if (!cleanText && !attachmentRef) {
    throw Object.assign(new Error("Capture content cannot be empty."), { statusCode: 400 });
  }

  const classified =
    category && CAPTURE_CATEGORIES.has(category)
      ? { category, confidence: 1, reason: "User-specified category." }
      : classifyCaptureDeterministic(cleanText, inputType);

  // Link to related plans/research deterministically
  const qTokens = tokenize(cleanText);
  const [plansRes, researchRes] = await Promise.all([
    plansAdapter.listPlans(uid, { limit: 15 }).catch(() => ({ plans: [] })),
    researchAdapter.listResearchProjects(uid, { limit: 10 }).catch(() => ({ projects: [] })),
  ]);

  const relatedProjects = [];
  for (const p of plansRes.plans || []) {
    const score = scoreOverlap(qTokens, `${p.title} ${p.desiredOutcome || ""} ${p.description || ""}`);
    if (score >= 8) {
      relatedProjects.push({ id: p.id, type: "plan", title: p.title, href: p.href, score });
    }
  }
  for (const r of researchRes.projects || []) {
    const score = scoreOverlap(qTokens, `${r.name} ${r.objective || ""}`);
    if (score >= 8) {
      relatedProjects.push({ id: r.id, type: "research", title: r.name, href: r.href, score });
    }
  }
  relatedProjects.sort((a, b) => b.score - a.score);

  const id = newId("jcap");
  const cleanTitle = clipInline(title || cleanText.split(/[.!?\n]/)[0] || "Captured Note", 120);
  const doc = {
    id,
    uid,
    title: cleanTitle,
    rawText: cleanText,
    inputType: ["text", "voice", "image", "document", "file", "link"].includes(inputType) ? inputType : "text",
    category: classified.category,
    classificationConfidence: classified.confidence,
    classificationReason: classified.reason,
    attachmentRef: attachmentRef ? clipInline(attachmentRef, 300) : null,
    relatedProjects: relatedProjects.slice(0, 3).map(({ score, ...rest }) => rest),
    tags: Array.isArray(tags) ? tags.map((t) => clipInline(String(t || ""), 40)).filter(Boolean).slice(0, 8) : [],
    status: "captured",
    promotedTo: null,
    createdAt: serverTs(),
    updatedAt: serverTs(),
  };

  await userRoot(uid).collection("jarvisCaptures").doc(id).set(doc);

  const topRelated = doc.relatedProjects[0];
  const suggestion =
    classified.category === "idea"
      ? `This looks like an idea${topRelated ? ` related to "${topRelated.title}"` : ""}. Saved to your Universal Capture inbox.`
      : `Saved as ${classified.category}${topRelated ? ` (linked to "${topRelated.title}")` : ""}.`;

  return {
    capture: { ...doc, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    suggestion,
  };
}

async function listCaptures(uid, { category = null, query = "", limit = 30 } = {}) {
  const snap = await userRoot(uid)
    .collection("jarvisCaptures")
    .orderBy("createdAt", "desc")
    .limit(60)
    .get()
    .catch(() => ({ docs: [] }));

  let items = snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    createdAt: toIso(d.data()?.createdAt),
    updatedAt: toIso(d.data()?.updatedAt),
  }));

  if (category && CAPTURE_CATEGORIES.has(category)) {
    items = items.filter((i) => i.category === category);
  }
  const cleanQ = clipInline(query || "", 160);
  if (cleanQ) {
    const qTokens = tokenize(cleanQ);
    items = items
      .map((i) => ({ item: i, score: scoreOverlap(qTokens, `${i.title} ${i.rawText} ${i.category}`) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item);
  }

  return { captures: items.slice(0, limit) };
}

async function deleteCapture(uid, captureId) {
  if (!isSafeId(captureId)) {
    throw Object.assign(new Error("Invalid captureId."), { statusCode: 400 });
  }
  await userRoot(uid).collection("jarvisCaptures").doc(captureId).delete();
  return { deleted: true, id: captureId };
}

module.exports = {
  CAPTURE_CATEGORIES,
  classifyCaptureDeterministic,
  captureItem,
  listCaptures,
  deleteCapture,
};
