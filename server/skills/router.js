const {
  applyCors,
  rateLimit,
  readJsonBody,
  sendError,
  authenticateRequest,
} = require("../workspace/common");
const { handleSkillsProgressGet, handleSkillsProgressPost } = require("./progress");
const { handleSkillsProjectsGet, handleSkillsProjectsPost } = require("./projects");
const { handleSkillsCatalogGet } = require("./catalog");

const VALID_DOMAINS = new Set(["catalog", "progress", "projects"]);

module.exports = async function skillsRouter(req, res) {
  if (!applyCors(req, res, ["GET", "POST", "OPTIONS"])) return;

  const domain = String(req.query?.domain || "").trim().toLowerCase();
  if (!VALID_DOMAINS.has(domain)) {
    return res.status(404).json({ error: "Unknown skills domain." });
  }

  if (!rateLimit(req, res, { name: `skills-${domain}`, limit: 60 })) return;

  if (domain === "catalog") {
    if (req.method === "GET") {
      try {
        return handleSkillsCatalogGet(req, res);
      } catch (err) {
        return sendError(req, res, err, "Skills catalog lookup failed.");
      }
    }
    res.setHeader("Allow", "GET, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const decoded = await authenticateRequest(req, res);
  if (!decoded) return;

  try {
    if (req.method === "GET") {
      if (domain === "progress") return await handleSkillsProgressGet(req, res, decoded);
      if (domain === "projects") return await handleSkillsProjectsGet(req, res, decoded);
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req, { maxBytes: 768 * 1024 });
      if (domain === "progress") return await handleSkillsProgressPost(req, res, decoded, body);
      if (domain === "projects") return await handleSkillsProjectsPost(req, res, decoded, body);
    }

    res.setHeader("Allow", "GET, POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  } catch (err) {
    return sendError(req, res, err, "Skills request failed. Please try again.");
  }
};
