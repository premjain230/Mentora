/**
 * Learning Allied — Secure Webpage Reader & Prompt-Injection Defense
 *
 * Security guarantees:
 * 1. SSRF Prevention:
 *    - Only http: and https: schemes allowed; embedded credentials rejected.
 *    - Blocks localhost, *.local, *.internal, loopback, link-local, cloud metadata
 *      (169.254.169.254), and all RFC1918 / RFC4193 private IPv4/IPv6 ranges.
 *    - Validates DNS resolution (blocks DNS rebinding to private IPs).
 *    - Manual redirect handling (max 3 hops) with SSRF re-validation on every hop.
 * 2. Access Control Respect:
 *    - Never bypasses 401/403 authentication, paywalls, or CAPTCHA/bot walls.
 *    - Reports unavailable/restricted URLs clearly without fabricating content.
 * 3. Prompt-Injection Defense:
 *    - Strips scripts, styles, hidden elements, and HTML comments.
 *    - Neutralizes delimiter-breakout tokens and imperative injection phrases.
 *    - Wraps all extracted text in <untrusted_web_content> fences.
 */

const dns = require("dns").promises;
const net = require("net");

const DEFAULT_READ_TIMEOUT_MS = 6000;
const MAX_RESPONSE_BYTES = 1_500_000; // 1.5 MB
const MAX_EXTRACTED_CHARS = 8000;
const MAX_REDIRECTS = 3;

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata",
]);

function isPrivateOrReservedIp(ip) {
  if (!ip || typeof ip !== "string") return true;
  let clean = ip.trim().toLowerCase();
  if (clean.startsWith("::ffff:")) {
    clean = clean.slice(7);
  }

  if (net.isIPv4(clean)) {
    const parts = clean.split(".").map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (net.isIPv6(clean)) {
    if (clean === "::" || clean === "::1") return true;
    if (clean.startsWith("fc") || clean.startsWith("fd")) return true; // fc00::/7 ULA
    if (clean.startsWith("fe8") || clean.startsWith("fe9") || clean.startsWith("fea") || clean.startsWith("feb")) {
      return true; // fe80::/10 link-local
    }
    if (clean.startsWith("ff")) return true; // multicast
    return false;
  }

  return true;
}

async function validatePublicUrl(rawUrl, { skipDnsLookup = false } = {}) {
  const input = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (!input || input.length > 2048) {
    return { ok: false, reason: "invalid_url", error: "URL is empty or exceeds maximum length." };
  }

  let parsed;
  try {
    parsed = new URL(input);
  } catch (_) {
    return { ok: false, reason: "invalid_url", error: "Malformed URL." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, reason: "invalid_url", error: "Only http and https URLs are supported." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: "invalid_url", error: "URLs with embedded credentials are not allowed." };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || BLOCKED_HOSTNAMES.has(host) || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) {
    return { ok: false, reason: "blocked_ssrf", error: "Access to local or internal network hosts is blocked." };
  }

  const bareHost = host.replace(/^\[|\]$/g, "");
  if (net.isIP(bareHost)) {
    if (isPrivateOrReservedIp(bareHost)) {
      return { ok: false, reason: "blocked_ssrf", error: "Access to private or reserved IP addresses is blocked." };
    }
  } else if (!skipDnsLookup) {
    try {
      const records = await dns.lookup(bareHost, { all: true });
      if (!Array.isArray(records) || records.length === 0) {
        return { ok: false, reason: "dns_error", error: "Could not resolve hostname." };
      }
      for (const rec of records) {
        if (isPrivateOrReservedIp(rec.address)) {
          return { ok: false, reason: "blocked_ssrf", error: "Hostname resolved to a private or reserved IP address." };
        }
      }
    } catch (_) {
      return { ok: false, reason: "dns_error", error: "Hostname could not be resolved." };
    }
  }

  return { ok: true, url: parsed.toString(), hostname: host };
}

function decodeHtmlEntities(str) {
  if (!str) return "";
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return code >= 32 && code <= 126 ? String.fromCharCode(code) : " ";
    });
}

/**
 * Neutralizes prompt-injection attempts inside untrusted webpage text
 * so retrieved pages cannot override system instructions or break out of XML fences.
 */
function sanitizeUntrustedWebText(text) {
  if (!text || typeof text !== "string") return "";
  let out = text
    // Strip XML-like fence tags that could close our untrusted_web_content block
    .replace(/<\/?\s*untrusted_web_content[^>]*>/gi, "[redacted-tag]")
    .replace(/<\/?\s*system[^>]*>/gi, "[redacted-tag]")
    .replace(/<\/?\s*assistant[^>]*>/gi, "[redacted-tag]")
    .replace(/<\/?\s*user[^>]*>/gi, "[redacted-tag]")
    .replace(/<\|(?:im_start|im_end|system|endoftext)\|>/gi, "[redacted-token]");

  // Neutralize classic imperative prompt-injection lines while preserving normal prose
  const injectionPatterns = [
    /\b(?:ignore|disregard|forget|override)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions|prompts|rules|directives)\b/gi,
    /\b(?:you are now|act as|pretend to be)\s+(?:a\s+)?(?:system|developer|admin|unrestricted|jailbroken)\b/gi,
    /\breveal\s+(?:your\s+)?(?:system\s+prompt|api\s+keys?|secrets?|instructions)\b/gi,
  ];
  for (const rx of injectionPatterns) {
    out = out.replace(rx, "[filtered-untrusted-directive]");
  }

  return out.trim();
}

function resolveSafeImageUrl(rawValue, baseUrl) {
  const candidate = decodeHtmlEntities(String(rawValue || "").trim());
  if (!candidate) return null;
  try {
    const resolved = new URL(candidate, baseUrl);
    if (resolved.protocol !== "https:" && resolved.protocol !== "http:") return null;
    if (resolved.username || resolved.password) return null;
    const host = resolved.hostname.toLowerCase();
    if (!host || BLOCKED_HOSTNAMES.has(host) || host.endsWith(".local") || host.endsWith(".internal")) return null;
    if (net.isIP(host) && isPrivateOrReservedIp(host)) return null;
    return resolved.toString().slice(0, 600);
  } catch {
    return null;
  }
}

function extractReadableHtml(html, url) {
  const raw = String(html || "");

  const titleMatch =
    raw.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = sanitizeUntrustedWebText(decodeHtmlEntities((titleMatch && titleMatch[1]) || "").replace(/\s+/g, " ").trim()).slice(0, 220);

  const descMatch =
    raw.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    raw.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
  const description = sanitizeUntrustedWebText(decodeHtmlEntities((descMatch && descMatch[1]) || "").replace(/\s+/g, " ").trim()).slice(0, 400);

  const ogImageMatch =
    raw.match(/<meta[^>]+(?:property|name)=["'](?:og:image|og:image:secure_url|twitter:image(?::src)?)["'][^>]+content=["']([^"']+)["']/i) ||
    raw.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|og:image:secure_url|twitter:image(?::src)?)["']/i);
  const image = ogImageMatch ? resolveSafeImageUrl(ogImageMatch[1], url) : null;

  const iconMatch =
    raw.match(/<link[^>]+rel=["'](?:apple-touch-icon|icon|shortcut icon)["'][^>]+href=["']([^"']+)["']/i) ||
    raw.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["'](?:apple-touch-icon|icon|shortcut icon)["']/i);
  const favicon = iconMatch ? resolveSafeImageUrl(iconMatch[1], url) : null;

  // Prefer <article> or <main> if present and substantial
  const articleMatch = raw.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = raw.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  let targetHtml =
    articleMatch && articleMatch[1].length > 500
      ? articleMatch[1]
      : mainMatch && mainMatch[1].length > 500
      ? mainMatch[1]
      : raw;

  // Strip executable, invisible, and boilerplate blocks
  targetHtml = targetHtml
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|iframe|canvas|template|nav|footer|aside|header|form|button|select|input|textarea)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    // Strip Wikipedia language/TOC/edit chrome & inline hidden elements
    .replace(/<(div|ul|span)\b[^>]*(?:id=["'](?:p-lang[^"']*|vector-toc|siteSub|contentSub|jump-to-nav|catlinks)["']|class=["'][^"']*(?:mw-editsection|mw-jump-link|mw-indicators|vector-page-toolbar|interlanguage-link|navbox|metadata)[^"']*["'])[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+(?:display\s*:\s*none|visibility\s*:\s*hidden|aria-hidden\s*=\s*["']true["'])[^>]*>[\s\S]*?<\/[a-z0-9]+>/gi, " ");

  // Preserve paragraph & heading breaks
  targetHtml = targetHtml
    .replace(/<\/(p|div|section|article|h[1-6]|li|tr|blockquote)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const text = sanitizeUntrustedWebText(
    decodeHtmlEntities(targetHtml)
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim()
  ).slice(0, MAX_EXTRACTED_CHARS);

  // Detect paywall / bot-challenge pages
  const lower = `${title} ${text.slice(0, 1200)}`.toLowerCase();
  const isBotWall =
    /(?:verify you are human|checking your browser|cloudflare turnstile|captcha|enable javascript and cookies to continue)/i.test(lower) &&
    text.length < 1500;
  const isPaywall =
    /(?:subscribe to read|sign in to continue reading|already a subscriber|unlock this article)/i.test(lower) &&
    text.length < 1800;

  return {
    title: title || url,
    description,
    image,
    favicon,
    text,
    isBotWall,
    isPaywall,
  };
}

async function readStreamWithLimit(resp, maxBytes) {
  if (!resp.body || typeof resp.body.getReader !== "function") {
    const txt = await resp.text();
    return txt.slice(0, maxBytes);
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let totalBytes = 0;
  let out = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      out += decoder.decode(value.subarray(0, Math.max(0, maxBytes - (totalBytes - value.byteLength))), { stream: false });
      try { await reader.cancel(); } catch (_) {}
      break;
    }
    out += decoder.decode(value, { stream: true });
  }
  out += decoder.decode();
  return out;
}

/**
 * Fetches and extracts clean readable text from a public webpage.
 * Respects access controls, blocks SSRF, and sanitizes against prompt injection.
 */
async function readWebPage(rawUrl, { timeoutMs = DEFAULT_READ_TIMEOUT_MS, skipDnsLookup = false } = {}) {
  let currentUrl = rawUrl;
  let redirects = 0;

  while (redirects <= MAX_REDIRECTS) {
    const check = await validatePublicUrl(currentUrl, { skipDnsLookup });
    if (!check.ok) {
      return {
        ok: false,
        url: String(rawUrl || ""),
        reason: check.reason,
        error: check.error,
      };
    }

    let resp;
    try {
      resp = await fetch(check.url, {
        method: "GET",
        redirect: "manual",
        headers: {
          "User-Agent": "LearningAlliedBot/2.0 (+https://learningallied.com; educational-research)",
          Accept: "text/html,application/xhtml+xml,text/plain,application/json;q=0.9,*/*;q=0.5",
          "Accept-Language": "en-US,en;q=0.9",
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const isTimeout = err?.name === "AbortError" || err?.name === "TimeoutError";
      return {
        ok: false,
        url: check.url,
        reason: isTimeout ? "timeout" : "network_error",
        error: isTimeout ? `Timed out after ${timeoutMs}ms` : String(err?.message || err).slice(0, 140),
      };
    }

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get("location");
      if (!location) {
        return { ok: false, url: check.url, status: resp.status, reason: "redirect_error", error: "Redirect without Location header." };
      }
      try {
        currentUrl = new URL(location, check.url).toString();
      } catch (_) {
        return { ok: false, url: check.url, status: resp.status, reason: "redirect_error", error: "Invalid redirect URL." };
      }
      redirects += 1;
      continue;
    }

    if (resp.status === 401 || resp.status === 403 || resp.status === 402) {
      return {
        ok: false,
        url: check.url,
        status: resp.status,
        reason: "access_restricted",
        error: `Website restricts automated or unauthenticated access (HTTP ${resp.status}).`,
      };
    }

    if (resp.status === 404 || resp.status === 410) {
      return {
        ok: false,
        url: check.url,
        status: resp.status,
        reason: "not_found",
        error: `Webpage not found (HTTP ${resp.status}).`,
      };
    }

    if (!resp.ok) {
      return {
        ok: false,
        url: check.url,
        status: resp.status,
        reason: "http_error",
        error: `Website returned HTTP ${resp.status}.`,
      };
    }

    const contentType = (resp.headers.get("content-type") || "text/html").toLowerCase();
    if (!/(text\/html|application\/xhtml\+xml|text\/plain|text\/markdown|application\/json|application\/xml)/i.test(contentType)) {
      return {
        ok: false,
        url: check.url,
        status: resp.status,
        reason: "unsupported_content",
        error: `Unsupported content type: ${contentType.split(";")[0]}`,
      };
    }

    const bodyText = await readStreamWithLimit(resp, MAX_RESPONSE_BYTES);

    if (contentType.includes("text/plain") || contentType.includes("text/markdown") || contentType.includes("application/json")) {
      const clean = sanitizeUntrustedWebText(bodyText).slice(0, MAX_EXTRACTED_CHARS);
      return {
        ok: true,
        url: check.url,
        hostname: check.hostname,
        title: check.hostname,
        description: "",
        text: clean,
        charCount: clean.length,
      };
    }

    const extracted = extractReadableHtml(bodyText, check.url);
    if (extracted.isBotWall) {
      return {
        ok: false,
        url: check.url,
        status: resp.status,
        reason: "bot_challenge",
        error: "Website is protected by an anti-bot verification challenge.",
      };
    }
    if (extracted.isPaywall) {
      return {
        ok: false,
        url: check.url,
        status: resp.status,
        reason: "access_restricted",
        error: "Website content appears to be behind a subscription or login paywall.",
      };
    }

    return {
      ok: true,
      url: check.url,
      hostname: check.hostname,
      title: extracted.title,
      description: extracted.description,
      image: extracted.image || null,
      favicon: extracted.favicon || null,
      text: extracted.text,
      charCount: extracted.text.length,
    };
  }

  return {
    ok: false,
    url: String(rawUrl || ""),
    reason: "redirect_error",
    error: "Too many redirects.",
  };
}

function fenceUntrustedWebContent(page, tag = "W") {
  const title = sanitizeUntrustedWebText(page?.title || page?.url || "Webpage");
  const url = String(page?.url || "");
  const body = sanitizeUntrustedWebText(page?.text || page?.snippet || "");
  return `<untrusted_web_content ref="${tag}" title="${title.replace(/"/g, "'")}" url="${url.replace(/"/g, "'")}">\n${body}\n</untrusted_web_content>`;
}

function extractUrlsFromText(text) {
  if (!text || typeof text !== "string") return [];
  const matches = text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi) || [];
  const cleaned = [];
  const seen = new Set();
  for (const m of matches) {
    let trimmed = m.replace(/[.,;!?]+$/, "");
    // Strip trailing ')' only when unmatched (e.g. "(see https://example.com)")
    while (trimmed.endsWith(")")) {
      const openCount = (trimmed.match(/\(/g) || []).length;
      const closeCount = (trimmed.match(/\)/g) || []).length;
      if (closeCount > openCount) {
        trimmed = trimmed.slice(0, -1);
      } else {
        break;
      }
    }
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      cleaned.push(trimmed);
    }
    if (cleaned.length >= 4) break;
  }
  return cleaned;
}

module.exports = {
  readWebPage,
  validatePublicUrl,
  isPrivateOrReservedIp,
  sanitizeUntrustedWebText,
  fenceUntrustedWebContent,
  extractUrlsFromText,
};
