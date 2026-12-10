/**
 * Learning Allied — Pluggable Web Search Provider Abstraction
 *
 * Design:
 * - Provider-agnostic interface so search backends can be swapped or chained
 *   without touching application routes or AI orchestration.
 * - Priority order (auto):
 *     1. Tavily (TAVILY_API_KEY) — AI-native search + clean page excerpts
 *     2. Serper.dev (SERPER_API_KEY) — Google SERP JSON API
 *     3. Brave Search (BRAVE_SEARCH_API_KEY) — Independent web index
 *     4. Google Programmable Search (SEARCH_API_KEY + SEARCH_ENGINE_ID)
 *     5. Open-Web Resilient Fallback (Wikipedia, DuckDuckGo, Wikinews, Crossref, arXiv)
 * - Features:
 *     - Automatic provider failover on timeout, 429, 5xx, or empty results
 *     - In-memory TTL cache (5 min, bounded) to avoid redundant API calls & cost
 *     - Strict HTTPS URL sanitization & HTML entity cleanup
 *     - Zero API keys ever exposed to clients
 */

const { cleanEnvValue, isUsableKey } = require("./_ai");

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const _searchCache = new Map();

function httpsUrl(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" ? parsed.toString() : "";
  } catch (_) {
    return "";
  }
}

function cleanText(text) {
  if (!text || typeof text !== "string") return "";
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanSearchQuery(query) {
  let q = String(query || "").trim();
  q = q.replace(
    /^(?:please\s+)?(?:can\s+you\s+|could\s+you\s+|can\s+u\s+)?(?:(?:do|run|perform)\s+(?:an?\s+)?(?:internet|web|online)\s+search\s+(?:to\s+(?:find|check|get|see)\s+|for\s+|about\s+|on\s+)?|search\s+(?:the\s+)?(?:web|internet|online)?\s*(?:for|about|on)?\s+|check\s+(?:online|the\s+web|the\s+internet)\s+(?:for|about|on)?\s+|google\s+|look\s*up\s+|find\s+(?:me\s+)?(?:out\s+)?(?:online|on\s+the\s+web)?\s*|browse\s+(?:the\s+)?web\s+(?:for|to\s+find)\s+)/i,
    ""
  );
  return q.slice(0, 350).trim();
}

function hostnameOf(urlStr) {
  try {
    return new URL(urlStr).hostname.replace(/^www\./, "").toLowerCase();
  } catch (_) {
    return "web";
  }
}

function scoreAuthority(urlStr) {
  const host = hostnameOf(urlStr);
  if (/\.(gov|edu|ac\.[a-z]{2})$/i.test(host)) return 95;
  if (/^(en\.wikipedia\.org|doi\.org|arxiv\.org|pubmed\.ncbi\.nlm\.nih\.gov|ncbi\.nlm\.nih\.gov|nature\.com|science\.org|ieee\.org|who\.int|un\.org|nasa\.gov)$/i.test(host)) {
    return 92;
  }
  if (/^(reuters\.com|apnews\.com|bbc\.com|bbc\.co\.uk|britannica\.com|developer\.mozilla\.org|docs\.python\.org|nodejs\.org|react\.dev|nextjs\.org|github\.com)$/i.test(host)) {
    return 85;
  }
  if (/^(en\.wikinews\.org|stackoverflow\.com|medium\.com)$/i.test(host)) return 70;
  return 60;
}

function normalizeResult(entry, providerName) {
  const url = httpsUrl(entry?.url);
  if (!url) return null;
  const title = cleanText(entry?.title || "").slice(0, 220);
  if (!title) return null;
  const snippet = cleanText(entry?.snippet || "").slice(0, 600);
  const content = entry?.content ? cleanText(entry.content).slice(0, 2500) : "";
  const source = cleanText(entry?.source || "") || hostnameOf(url);
  return {
    title,
    url,
    snippet,
    content,
    source,
    publishedAt: entry?.publishedAt ? String(entry.publishedAt).slice(0, 40) : null,
    authorityScore: scoreAuthority(url),
    provider: providerName,
  };
}

// ── 1. Tavily Search Provider ─────────────────────────────────────────────────
const tavilyProvider = {
  name: "tavily",
  isConfigured() {
    return isUsableKey(process.env.TAVILY_API_KEY);
  },
  async search(query, { count = 5, depth = "basic", timeoutMs = 6500 } = {}) {
    const apiKey = cleanEnvValue(process.env.TAVILY_API_KEY);
    if (!isUsableKey(apiKey)) return [];
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query: cleanSearchQuery(query),
        search_depth: depth === "advanced" ? "advanced" : "basic",
        max_results: Math.min(10, Math.max(1, count)),
        include_answer: false,
        include_raw_content: false,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Tavily HTTP ${res.status}`);
    }
    const data = await res.json();
    const items = Array.isArray(data?.results) ? data.results : [];
    return items
      .map((item) =>
        normalizeResult(
          {
            title: item.title,
            url: item.url,
            snippet: item.content,
            content: item.raw_content || item.content,
            publishedAt: item.published_date || null,
          },
          "tavily"
        )
      )
      .filter(Boolean);
  },
};

// ── 2. Serper.dev (Google SERP) Provider ──────────────────────────────────────
const serperProvider = {
  name: "serper",
  isConfigured() {
    return isUsableKey(process.env.SERPER_API_KEY);
  },
  async search(query, { count = 5, timeoutMs = 6000 } = {}) {
    const apiKey = cleanEnvValue(process.env.SERPER_API_KEY);
    if (!isUsableKey(apiKey)) return [];
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify({
        q: cleanSearchQuery(query),
        num: Math.min(10, Math.max(1, count)),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Serper HTTP ${res.status}`);
    }
    const data = await res.json();
    const organic = Array.isArray(data?.organic) ? data.organic : [];
    return organic
      .map((item) =>
        normalizeResult(
          {
            title: item.title,
            url: item.link,
            snippet: item.snippet,
            publishedAt: item.date || null,
          },
          "serper"
        )
      )
      .filter(Boolean);
  },
};

// ── 3. Brave Search API Provider ──────────────────────────────────────────────
const braveProvider = {
  name: "brave",
  isConfigured() {
    return isUsableKey(process.env.BRAVE_SEARCH_API_KEY);
  },
  async search(query, { count = 5, timeoutMs = 6000 } = {}) {
    const apiKey = cleanEnvValue(process.env.BRAVE_SEARCH_API_KEY);
    if (!isUsableKey(apiKey)) return [];
    const params = new URLSearchParams({
      q: cleanSearchQuery(query),
      count: String(Math.min(10, Math.max(1, count))),
      safesearch: "moderate",
    });
    const res = await fetch(`https://api.search.brave.com/res/v1/web/search?${params}`, {
      headers: {
        Accept: "application/json",
        "X-Subscription-Token": apiKey,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Brave HTTP ${res.status}`);
    }
    const data = await res.json();
    const items = Array.isArray(data?.web?.results) ? data.web.results : [];
    return items
      .map((item) =>
        normalizeResult(
          {
            title: item.title,
            url: item.url,
            snippet: item.description,
            publishedAt: item.age || null,
          },
          "brave"
        )
      )
      .filter(Boolean);
  },
};

// ── 4. Google Programmable Search Provider ────────────────────────────────────
const googleCseProvider = {
  name: "google",
  isConfigured() {
    const key = cleanEnvValue(process.env.SEARCH_API_KEY || process.env.GOOGLE_SEARCH_API_KEY);
    const cx = cleanEnvValue(process.env.SEARCH_ENGINE_ID || process.env.GOOGLE_CX);
    return isUsableKey(key) && isUsableKey(cx);
  },
  async search(query, { count = 5, timeoutMs = 6000 } = {}) {
    const key = cleanEnvValue(process.env.SEARCH_API_KEY || process.env.GOOGLE_SEARCH_API_KEY);
    const cx = cleanEnvValue(process.env.SEARCH_ENGINE_ID || process.env.GOOGLE_CX);
    if (!isUsableKey(key) || !isUsableKey(cx)) return [];
    const params = new URLSearchParams({
      key,
      cx,
      q: cleanSearchQuery(query),
      num: String(Math.min(10, Math.max(1, count))),
    });
    const res = await fetch(`https://www.googleapis.com/customsearch/v1?${params}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Google CSE HTTP ${res.status}`);
    }
    const data = await res.json();
    const items = Array.isArray(data?.items) ? data.items : [];
    return items
      .map((item) =>
        normalizeResult(
          {
            title: item.title,
            url: item.link,
            snippet: item.snippet,
          },
          "google"
        )
      )
      .filter(Boolean);
  },
};

function parseGoogleNewsRss(xml, maxItems = 4) {
  const items = [];
  const rawItems = String(xml || "").split(/<item>/i).slice(1);
  for (const block of rawItems) {
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
    const pubDateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i);
    const title = cleanText(titleMatch?.[1] || "");
    const url = (linkMatch?.[1] || "").trim();
    const pubDate = cleanText(pubDateMatch?.[1] || "");
    const source = cleanText(sourceMatch?.[1] || "news.google.com");
    if (title && url) {
      items.push({
        title,
        url,
        snippet: `${source}${pubDate ? ` (${pubDate})` : ""} — ${title}`,
        source,
        publishedAt: pubDate || null,
      });
    }
    if (items.length >= maxItems) break;
  }
  return items;
}

function parseArxivAtom(xml, maxItems = 3) {
  const items = [];
  const entries = String(xml || "").split(/<entry>/i).slice(1);
  for (const entry of entries) {
    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/i);
    const idMatch = entry.match(/<id>([\s\S]*?)<\/id>/i);
    const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/i);
    const pubMatch = entry.match(/<published>([\s\S]*?)<\/published>/i);
    const title = cleanText(titleMatch?.[1] || "");
    const rawId = (idMatch?.[1] || "").trim().replace(/^http:\/\//i, "https://");
    const summary = cleanText(summaryMatch?.[1] || "");
    const publishedAt = cleanText(pubMatch?.[1] || "").slice(0, 10);
    if (title && rawId) {
      items.push({
        title,
        url: rawId,
        snippet: summary.slice(0, 420),
        source: "arxiv.org",
        publishedAt: publishedAt || null,
      });
    }
    if (items.length >= maxItems) break;
  }
  return items;
}

// ── 5. Open-Web Resilient Multi-Source Fallback (Zero-Key) ────────────────────
const openWebProvider = {
  name: "open_web",
  isConfigured() {
    return true;
  },
  async search(query, { count = 5, timeoutMs = 5000 } = {}) {
    const cleanQ = cleanSearchQuery(query);
    if (!cleanQ) return [];

    const isNewsLike = /\b(latest|recent|recently|today|yesterday|news|breaking|202[4-9]|203\d|current|update|released?|launch(?:ed)?|election|price|stock|market)\b/i.test(
      cleanQ
    );
    const isAcademicLike = /\b(research|study|paper|journal|clinical|trial|theorem|algorithm|quantum|crispr|genetics|physics|biology|chemistry|ai|machine learning)\b/i.test(
      cleanQ
    );

    const results = [];
    const seenUrls = new Set();

    function push(entry) {
      const norm = normalizeResult(entry, "open_web");
      if (!norm || seenUrls.has(norm.url) || results.length >= count) return;
      if (norm.url.includes("duckduckgo.com") && !norm.url.includes("uddg=")) return;
      seenUrls.add(norm.url);
      results.push(norm);
    }

    // Run Google News RSS, arXiv, DDG Instant Answer, Wikipedia, Wikinews, and Crossref in parallel
    const [gnewsRes, arxivRes, ddgRes, wikiRes, newsRes, crRes] = await Promise.allSettled([
      isNewsLike
        ? fetch(
            `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQ)}&hl=en-US&gl=US&ceid=US:en`,
            { signal: AbortSignal.timeout(Math.min(4000, timeoutMs)) }
          ).then((r) => (r.ok ? r.text() : ""))
        : Promise.resolve(""),
      isAcademicLike
        ? fetch(
            `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(cleanQ)}&max_results=3`,
            { signal: AbortSignal.timeout(Math.min(4000, timeoutMs)) }
          ).then((r) => (r.ok ? r.text() : ""))
        : Promise.resolve(""),
      fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQ)}&format=json&no_html=1&skip_disambig=1`,
        { signal: AbortSignal.timeout(Math.min(3500, timeoutMs)) }
      ).then((r) => (r.ok ? r.json() : null)),
      fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQ)}&utf8=&format=json`,
        {
          headers: { "User-Agent": "LearningAlliedBot/2.0 (educational research)" },
          signal: AbortSignal.timeout(Math.min(4000, timeoutMs)),
        }
      ).then((r) => (r.ok ? r.json() : null)),
      fetch(
        `https://en.wikinews.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQ)}&utf8=&format=json`,
        {
          headers: { "User-Agent": "LearningAlliedBot/2.0 (news research)" },
          signal: AbortSignal.timeout(Math.min(3500, timeoutMs)),
        }
      ).then((r) => (r.ok ? r.json() : null)),
      fetch(`https://api.crossref.org/works?query=${encodeURIComponent(cleanQ)}&rows=3`, {
        signal: AbortSignal.timeout(Math.min(4000, timeoutMs)),
      }).then((r) => (r.ok ? r.json() : null)),
    ]);

    if (gnewsRes.status === "fulfilled" && gnewsRes.value) {
      for (const item of parseGoogleNewsRss(gnewsRes.value, Math.min(4, count))) {
        push(item);
      }
    }

    if (arxivRes.status === "fulfilled" && arxivRes.value) {
      for (const item of parseArxivAtom(arxivRes.value, 2)) {
        push(item);
      }
    }

    if (ddgRes.status === "fulfilled" && ddgRes.value) {
      const d = ddgRes.value;
      if (d.Abstract && d.AbstractURL) {
        push({ title: d.Heading || cleanQ, snippet: d.Abstract, url: d.AbstractURL });
      }
      for (const t of d.RelatedTopics || []) {
        if (t.Text && t.FirstURL) {
          push({ title: t.Text.slice(0, 90), snippet: t.Text, url: t.FirstURL });
        }
        if (results.length >= count) break;
      }
    }

    // Cap Wikipedia results to maintain multi-source diversity
    if (wikiRes.status === "fulfilled" && wikiRes.value?.query?.search) {
      const maxWiki = isNewsLike ? 1 : count >= 4 ? 2 : count;
      let wikiAdded = 0;
      for (const item of wikiRes.value.query.search) {
        if (wikiAdded >= maxWiki) break;
        const title = String(item.title || "").trim();
        if (!title) continue;
        const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, "_"))}`;
        const before = results.length;
        push({ title, snippet: item.snippet, url, source: "wikipedia.org" });
        if (results.length > before) wikiAdded++;
      }
    }

    if (crRes.status === "fulfilled" && crRes.value?.message?.items) {
      for (const item of crRes.value.message.items) {
        const title = Array.isArray(item.title) ? item.title[0] : item.title;
        const url = item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : "");
        const publisher = item.publisher || "crossref.org";
        if (title && url) {
          push({
            title,
            snippet: `Peer-reviewed research published in ${publisher}.${item.DOI ? ` DOI: ${item.DOI}` : ""}`,
            url,
            source: "doi.org",
          });
        }
      }
    }

    if (newsRes.status === "fulfilled" && newsRes.value?.query?.search) {
      for (const item of newsRes.value.query.search) {
        const title = String(item.title || "").trim();
        if (!title) continue;
        const url = `https://en.wikinews.org/wiki/${encodeURIComponent(title.replace(/\s+/g, "_"))}`;
        push({ title, snippet: item.snippet, url, source: "wikinews.org" });
      }
    }

    // DuckDuckGo HTML fallback when structured APIs returned fewer than desired
    if (results.length < count) {
      try {
        const ddgHtmlRes = await fetch("https://html.duckduckgo.com/html/", {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          },
          body: `q=${encodeURIComponent(cleanQ)}`,
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (ddgHtmlRes.ok) {
          const html = await ddgHtmlRes.text();
          const blocks = html.split(/class="result\s+/);
          for (let i = 1; i < blocks.length; i++) {
            const b = blocks[i];
            const urlMatch = b.match(/href="([^"]+)"/);
            const titleMatch = b.match(/class="result__title"[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
            const snippetMatch = b.match(/class="result__snippet"[\s\S]*?>([\s\S]*?)<\/a>/i);
            if (urlMatch && titleMatch) {
              let targetUrl = urlMatch[1];
              if (targetUrl.includes("uddg=")) {
                try {
                  const u = new URL("https://duckduckgo.com" + targetUrl);
                  targetUrl = decodeURIComponent(u.searchParams.get("uddg") || targetUrl);
                } catch (_) {}
              }
              push({
                title: titleMatch[1],
                snippet: snippetMatch ? snippetMatch[1] : "",
                url: targetUrl,
              });
            }
            if (results.length >= count) break;
          }
        }
      } catch (_) {}
    }

    return results.slice(0, count);
  },
};

const ALL_PROVIDERS = [
  tavilyProvider,
  serperProvider,
  braveProvider,
  googleCseProvider,
  openWebProvider,
];

function getProviderChain(preferredName) {
  const pref = cleanEnvValue(preferredName || process.env.WEB_SEARCH_PROVIDER || "").toLowerCase();
  const configured = ALL_PROVIDERS.filter((p) => p.isConfigured());
  if (!pref || pref === "auto") return configured;
  const match = configured.find((p) => p.name === pref);
  if (!match) return configured;
  return [match, ...configured.filter((p) => p.name !== pref)];
}

/**
 * Executes a web search across the configured provider chain with:
 * - TTL caching
 * - Automatic failover across providers
 * - Authority sorting
 */
async function searchWithProviders(query, { count = 5, depth = "basic", provider, bypassCache = false } = {}) {
  const cleanQ = cleanSearchQuery(query);
  if (!cleanQ) {
    return { results: [], source: "none", providerErrors: [] };
  }

  const cacheKey = `${cleanQ.toLowerCase()}::${count}::${depth}::${provider || "auto"}`;
  if (!bypassCache) {
    const cached = _searchCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return { ...cached.payload, cached: true };
    }
  }

  const chain = getProviderChain(provider);
  const providerErrors = [];

  for (const p of chain) {
    try {
      const rawResults = await p.search(cleanQ, { count, depth });
      if (Array.isArray(rawResults) && rawResults.length > 0) {
        const payload = {
          results: rawResults.slice(0, count),
          source: p.name === "open_web" ? "web" : p.name,
          provider: p.name,
          providerErrors,
        };
        if (_searchCache.size >= MAX_CACHE_ENTRIES) {
          const firstKey = _searchCache.keys().next().value;
          if (firstKey) _searchCache.delete(firstKey);
        }
        _searchCache.set(cacheKey, { ts: Date.now(), payload });
        return payload;
      }
    } catch (err) {
      providerErrors.push({
        provider: p.name,
        error: String(err?.message || err).slice(0, 140),
      });
    }
  }

  return {
    results: [],
    source: "none",
    provider: null,
    providerErrors,
  };
}

function clearSearchCache() {
  _searchCache.clear();
}

module.exports = {
  ALL_PROVIDERS,
  getProviderChain,
  searchWithProviders,
  clearSearchCache,
  cleanSearchQuery,
  cleanText,
  httpsUrl,
  hostnameOf,
  scoreAuthority,
};
