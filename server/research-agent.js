const { applyCors, rateLimit, readJsonBody, sendError } = require("./_shared");
const { verifyIdToken } = require("./_admin");

// Note: In-memory store scoped per uid and capped to prevent unbounded growth.
const FINDINGS_BY_USER = new Map();
const MAX_FINDINGS_PER_USER = 100;

function getUserFindings(uid) {
  let list = FINDINGS_BY_USER.get(uid);
  if (!list) {
    list = [];
    FINDINGS_BY_USER.set(uid, list);
  }
  return list;
}

module.exports = async function handler(req, res) {
  if (!applyCors(req, res, ["POST", "GET", "OPTIONS"])) return;

  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "POST, GET, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  }

  if (!rateLimit(req, res, { name: "research-agent", limit: 20 })) return;

  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const decoded = await verifyIdToken(token);
  if (!decoded || !decoded.uid) {
    return res.status(401).json({ error: "Not authenticated. Please sign in and try again." });
  }
  const userFindings = getUserFindings(decoded.uid);

  if (req.method === "GET") {
    return res.status(200).json({
      findings: userFindings.slice(-20),
      totalFindings: userFindings.length,
    });
  }

  try {
    const body = await readJsonBody(req);
    const { action, finding } = body || {};

    if (action === "submit" && finding && typeof finding === "object") {
      const sanitized = {
        id: `finding-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        uid: decoded.uid,
        title: typeof finding.title === "string" ? finding.title.trim().slice(0, 200) : "Untitled Finding",
        keyClaim: typeof finding.keyClaim === "string" ? finding.keyClaim.trim().slice(0, 1000) : "",
        evidenceLevel: typeof finding.evidenceLevel === "string" ? finding.evidenceLevel.trim().slice(0, 40) : "OBSERVATIONAL",
        sampleSize: Number.isFinite(Number(finding.sampleSize)) ? Math.max(0, Number(finding.sampleSize)) : 0,
        effectSize: Number.isFinite(Number(finding.effectSize)) ? Number(finding.effectSize) : 0,
        reproducible: Boolean(finding.reproducible),
        submittedAt: new Date().toISOString(),
      };
      sanitized.qualityRating = rateEvidence(sanitized);
      userFindings.push(sanitized);
      if (userFindings.length > MAX_FINDINGS_PER_USER) {
        userFindings.splice(0, userFindings.length - MAX_FINDINGS_PER_USER);
      }
      return res.status(200).json({ success: true, finding: sanitized });
    }

    if (action === "assess" && typeof body?.claim === "string" && body.claim.trim()) {
      const claim = body.claim.trim().slice(0, 400);
      const relevant = userFindings.filter((f) =>
        f.keyClaim?.toLowerCase().includes(claim.toLowerCase())
      );
      return res.status(200).json({
        claim,
        findingCount: relevant.length,
        consensus: relevant.length > 0 ? "Evidence found" : "No evidence found",
        findings: relevant.slice(0, 10),
      });
    }

    if (action === "summary") {
      return res.status(200).json({
        totalFindings: userFindings.length,
        recentFindings: userFindings.slice(-5).map((f) => ({
          title: f.title,
          quality: f.qualityRating,
          level: f.evidenceLevel,
        })),
      });
    }

    return res.status(400).json({ error: "Invalid action. Use: submit, assess, summary" });
  } catch (err) {
    return sendError(req, res, err, "Research agent error.");
  }
};

function rateEvidence(finding) {
  let rating = 50;
  if (finding.evidenceLevel === "META_ANALYSIS") rating += 40;
  else if (finding.evidenceLevel === "RCT") rating += 30;
  else if (finding.evidenceLevel === "QUASI_EXPERIMENTAL") rating += 20;
  else if (finding.evidenceLevel === "CORRELATIONAL") rating += 10;
  if (finding.sampleSize > 1000) rating += 10;
  if (finding.effectSize > 0.5) rating += 10;
  if (finding.reproducible) rating += 10;
  return Math.min(100, rating);
}
