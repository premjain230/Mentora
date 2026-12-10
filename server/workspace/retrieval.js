/**
 * Research & Workspace Context Retrieval Engine
 *
 * Manages token usage and relevance by scoring and selecting the most pertinent
 * sources, research notes, library excerpts, and recent conversation turns
 * instead of blindly dumping the entire project history into every AI call.
 */

const STOPWORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "have", "what", "when",
  "where", "which", "who", "whom", "whose", "will", "would", "could", "should",
  "about", "into", "through", "between", "under", "over", "after", "before",
  "more", "most", "some", "such", "than", "then", "them", "they", "their",
  "there", "these", "those", "been", "being", "were", "does", "doing", "done",
  "how", "why", "can", "are", "was", "but", "not", "all", "any", "also", "you",
  "your", "our", "out", "use", "using", "used", "make", "like", "just",
]);

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

function scoreOverlap(queryTokens, docText, recencyBoost = 0, pinnedBoost = 0) {
  if (!docText) return 0;
  const hay = String(docText).toLowerCase();
  if (!queryTokens.length) return 1 + recencyBoost + pinnedBoost;

  let hits = 0;
  const matched = new Set();
  for (const token of queryTokens) {
    if (hay.includes(token) && !matched.has(token)) {
      matched.add(token);
      hits += 1;
    }
  }
  const density = hits / Math.max(1, Math.min(queryTokens.length, 10));
  return hits * 2 + density * 3 + recencyBoost + pinnedBoost;
}

/**
 * Selects the most relevant research context within strict character budgets.
 */
function buildResearchContext({
  project,
  queryText,
  sources = [],
  notes = [],
  messages = [],
  webResults = [],
  maxSources = 8,
  maxNotes = 8,
  maxRecentMessages = 8,
  maxCharBudget = 16000,
}) {
  const queryTokens = tokenize(
    `${queryText || ""} ${project?.objective || ""} ${project?.name || ""}`
  );

  // Score sources
  const scoredSources = sources
    .map((s, idx) => {
      const recencyBoost = idx < 3 ? 0.6 : 0.2;
      const text = `${s.title || ""} ${s.authors || ""} ${s.publication || ""} ${s.snippet || ""} ${s.contentExtract || ""}`;
      return {
        item: s,
        score: scoreOverlap(queryTokens, text, recencyBoost, s.type === "paper" ? 0.5 : 0),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSources)
    .map((x) => x.item);

  // Score notes (always prioritize pinned notes + relevance)
  const scoredNotes = notes
    .map((n, idx) => {
      const recencyBoost = idx < 3 ? 0.6 : 0.1;
      const pinnedBoost = n.pinned ? 3.5 : 0;
      const text = `${n.title || ""} ${n.content || ""} ${(n.tags || []).join(" ")}`;
      return {
        item: n,
        score: scoreOverlap(queryTokens, text, recencyBoost, pinnedBoost),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, maxNotes)
    .map((x) => x.item);

  // Conversation memory: keep last N turns verbatim + compact digest of earlier matching turns
  const chronological = [...messages];
  const recentMessages = chronological.slice(-maxRecentMessages);
  const olderMessages = chronological.slice(0, Math.max(0, chronological.length - maxRecentMessages));

  const relevantOlder = olderMessages
    .map((m) => ({
      item: m,
      score: scoreOverlap(queryTokens, m.content || ""),
    }))
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.item);

  // Assemble bounded context strings
  let remaining = maxCharBudget;
  const take = (str, limit) => {
    const clipped = String(str || "").slice(0, Math.min(limit, remaining));
    remaining = Math.max(0, remaining - clipped.length);
    return clipped;
  };

  const sourceBlocks = scoredSources.map((s, idx) => {
    const tag = `[S${idx + 1}]`;
    const meta = [s.type, s.publication, s.authors, s.publishedAt].filter(Boolean).join(" · ");
    const excerpt = take(s.contentExtract || s.snippet || "", 900);
    return `${tag} ${s.title}${meta ? ` (${meta})` : ""}${s.url ? `\nURL: ${s.url}` : ""}${excerpt ? `\nExcerpt: ${excerpt}` : ""}`;
  });

  const noteBlocks = scoredNotes.map((n, idx) => {
    const body = take(n.content || "", 700);
    return `[N${idx + 1}] (${n.findingType || "note"}${n.pinned ? ", pinned" : ""}) ${n.title}\n${body}`;
  });

  const webBlocks = (webResults || []).slice(0, 6).map((w, idx) => {
    const snippet = take(w.snippet || "", 450);
    return `[W${idx + 1}] ${w.title} (${w.publication || w.source || "web"})\nURL: ${w.url}\nFinding: ${snippet}`;
  });

  const olderSummary = relevantOlder
    .map((m) => `- (${m.role}): ${take(m.content, 240)}`)
    .join("\n");

  return {
    selectedSources: scoredSources,
    selectedNotes: scoredNotes,
    recentMessages,
    olderSummary,
    webResults: (webResults || []).slice(0, 6),
    sourceBlocksText: sourceBlocks.join("\n\n"),
    noteBlocksText: noteBlocks.join("\n\n"),
    webBlocksText: webBlocks.join("\n\n"),
    stats: {
      sourcesCount: scoredSources.length,
      notesCount: scoredNotes.length,
      historyTurnsCount: recentMessages.length + relevantOlder.length,
      webResultsCount: Math.min(6, (webResults || []).length),
    },
  };
}

module.exports = {
  tokenize,
  scoreOverlap,
  buildResearchContext,
};
