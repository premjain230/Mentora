const { getClientIp, logSecurityEvent } = require("./_security");

const RATE_LIMITS = new Map();
const RATE_WINDOW_MS = 60_000;

const PROD_ALLOWED_ORIGINS = new Set([
  "https://www.learningallied.world",
  "https://learningallied.world",
  "https://study.learningallied.world",
]);

const DEV_ALLOWED_ORIGINS = new Set([
  "http://localhost:3000",
  "http://study.localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5500",
  "http://localhost:5500",
]);

function isAllowedOrigin(origin) {
  if (!origin || typeof origin !== "string") return false;
  if (PROD_ALLOWED_ORIGINS.has(origin)) return true;
  const isNonProd =
    process.env.NODE_ENV !== "production" || process.env.VERCEL_ENV === "preview";
  if (isNonProd && DEV_ALLOWED_ORIGINS.has(origin)) return true;
  if (
    process.env.VERCEL_ENV === "preview" &&
    /^https:\/\/[a-z0-9-]+-premjain230s-projects\.vercel\.app$/i.test(origin)
  ) {
    return true;
  }
  return false;
}

function applyCors(req, res, allowedMethods = ["OPTIONS"]) {
  const origin = typeof req.headers?.origin === "string" ? req.headers.origin.trim() : "";

  res.setHeader("Vary", "Origin");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (typeof res.getHeader !== "function" || !res.getHeader("Cache-Control")) {
    res.setHeader("Cache-Control", "no-store");
  }

  if (isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  } else {
    res.setHeader("Access-Control-Allow-Origin", "https://www.learningallied.world");
  }
  res.setHeader("Access-Control-Allow-Methods", [...new Set([...allowedMethods, "OPTIONS"])].join(", "));
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, X-Firebase-AppCheck");
  res.setHeader("Access-Control-Max-Age", "86400");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return false;
  }
  return true;
}

function rateLimit(req, res, { name = "default", limit = 10 } = {}) {
  const ip = getClientIp(req);
  const key = `${name}:${ip}`;
  const now = Date.now();

  // Prune stale entries to prevent memory leak (in-memory Map per lambda)
  if (RATE_LIMITS.size > 500) {
    for (const [k, v] of RATE_LIMITS) {
      if (now - v.windowStart > RATE_WINDOW_MS * 2) RATE_LIMITS.delete(k);
      if (RATE_LIMITS.size < 400) break;
    }
  }

  let entry = RATE_LIMITS.get(key);
  if (!entry || now - entry.windowStart > RATE_WINDOW_MS) {
    entry = { windowStart: now, count: 0 };
    RATE_LIMITS.set(key, entry);
  }

  entry.count += 1;
  const remaining = Math.max(0, limit - entry.count);
  res.setHeader("X-RateLimit-Limit", limit);
  res.setHeader("X-RateLimit-Remaining", remaining);
  res.setHeader("X-RateLimit-Reset", Math.ceil((entry.windowStart + RATE_WINDOW_MS) / 1000));

  if (entry.count > limit) {
    logSecurityEvent({
      type: "rate_limit_exceeded",
      severity: "warn",
      ip,
      route: name,
      detail: { limit, count: entry.count },
    });
    res.status(429).json({ error: "Too many requests. Please slow down." });
    return false;
  }
  return true;
}

function readJsonBody(req, { maxBytes = 1024 * 1024 } = {}) {
  if (req && req.body && typeof req.body === "object") {
    const approxBytes = Buffer.byteLength(JSON.stringify(req.body), "utf8");
    if (approxBytes > maxBytes) {
      return Promise.reject(Object.assign(new Error("Request payload too large."), { statusCode: 413 }));
    }
    return Promise.resolve(req.body);
  }
  if (req && typeof req.body === "string") {
    if (Buffer.byteLength(req.body, "utf8") > maxBytes) {
      return Promise.reject(Object.assign(new Error("Request payload too large."), { statusCode: 413 }));
    }
    try {
      return Promise.resolve(JSON.parse(req.body));
    } catch (e) {
      return Promise.reject(Object.assign(new Error("Invalid JSON body."), { statusCode: 400 }));
    }
  }
  return new Promise((resolve, reject) => {
    let body = "";
    let totalBytes = 0;
    let aborted = false;
    req.on("data", (chunk) => {
      if (aborted) return;
      totalBytes += Buffer.byteLength(chunk);
      if (totalBytes > maxBytes) {
        aborted = true;
        reject(Object.assign(new Error("Request payload too large."), { statusCode: 413 }));
        return;
      }
      body += chunk;
    });
    req.on("end", () => {
      if (aborted) return;
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (e) {
        reject(Object.assign(new Error("Invalid JSON body."), { statusCode: 400 }));
      }
    });
    req.on("error", (err) => {
      if (!aborted) reject(err);
    });
  });
}

function isQuotaError(err) {
  if (!err) return false;
  const code = err.code;
  const msg = String(err.message || err.details || err || "").toLowerCase();
  if (
    code === 8 ||
    code === "resource-exhausted" ||
    code === "RESOURCE_EXHAUSTED" ||
    code === 14 ||
    code === "unavailable" ||
    code === "UNAVAILABLE" ||
    code === "FIRESTORE_TIMEOUT"
  ) {
    return true;
  }
  return (
    msg.includes("quota exceeded") ||
    msg.includes("resource-exhausted") ||
    msg.includes("resource_exhausted") ||
    msg.includes("deadline exceeded") ||
    msg.includes("firestore_timeout") ||
    msg.includes("max backoff")
  );
}

function withTimeout(promise, ms = 12000) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(
        Object.assign(new Error("Request timed out while waiting for database."), {
          code: "FIRESTORE_TIMEOUT",
          statusCode: 503,
        })
      );
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function sendError(req, res, err, userMessage) {
  if (isQuotaError(err)) {
    console.warn("[sendError:quota]", err?.code || err?.message || err);
    return res.status(503).json({
      error: "Database quota temporarily reached. Please retry in a few moments.",
      code: "quota_exceeded",
    });
  }

  const statusCode = err.statusCode || 500;
  const message = userMessage || "An unexpected error occurred.";
  const isDev = process.env.NODE_ENV === "development" || process.env.VERCEL_ENV === "preview";

  if (statusCode >= 500) {
    console.error("[sendError]", err);
  }

  res.status(statusCode).json({
    error: message,
    ...(isDev && { detail: err.message }),
  });
}

module.exports = { applyCors, rateLimit, readJsonBody, sendError, isQuotaError, withTimeout };
