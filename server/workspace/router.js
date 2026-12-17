const {
  applyCors,
  rateLimit,
  readJsonBody,
  sendError,
  authenticateRequest,
} = require("./common");
const { handleDashboardGet } = require("./dashboard");
const { handleResearchGet, handleResearchPost } = require("./research");
const { handlePlanningGet, handlePlanningPost } = require("./planning");
const { handleChatGet, handleChatPost } = require("./chat");
const { handleLibraryGet, handleLibraryPost } = require("./library");
const { handleProfileGet, handleProfilePost } = require("./profile");
const { handleStudioGet, handleStudioPost } = require("./studio");
const { handleMentalModelGet, handleMentalModelPost } = require("./mental-model");
const { handleCrucibleGet, handleCruciblePost } = require("./crucible");
const { handleActionDigestGet, handleActionDigestPost } = require("./action-digest");
const { handleSocialGet, handleSocialPost } = require("./social");
const { handleMessagesGet, handleMessagesPost } = require("./messages");
const { handleCollabGet, handleCollabPost } = require("./collab");
const { handleContinuityGet, handleContinuityPost } = require("./continuity");

const VALID_DOMAINS = new Set([
  "dashboard",
  "research",
  "planning",
  "chat",
  "library",
  "profile",
  "studio",
  "mental-model",
  "crucible",
  "action-digest",
  "social",
  "messages",
  "collab",
  "continuity",
]);

module.exports = async function workspaceHandler(req, res) {
  if (!applyCors(req, res, ["GET", "POST", "OPTIONS"])) return;

  const domain = String(req.query?.domain || "").trim().toLowerCase();
  if (!VALID_DOMAINS.has(domain)) {
    return res.status(404).json({ error: "Unknown workspace domain." });
  }

  const limitPerMin =
    domain === "chat" || domain === "research" || domain === "crucible" || domain === "mental-model" || domain === "action-digest"
      ? 40
      : 60;
  if (!rateLimit(req, res, { name: `workspace-${domain}`, limit: limitPerMin })) return;

  const decoded = await authenticateRequest(req, res);
  if (!decoded) return;

  try {
    if (req.method === "GET") {
      if (domain === "dashboard") return await handleDashboardGet(req, res, decoded);
      if (domain === "research") return await handleResearchGet(req, res, decoded);
      if (domain === "planning") return await handlePlanningGet(req, res, decoded);
      if (domain === "chat") return await handleChatGet(req, res, decoded);
      if (domain === "library") return await handleLibraryGet(req, res, decoded);
      if (domain === "profile") return await handleProfileGet(req, res, decoded);
      if (domain === "studio") return await handleStudioGet(req, res, decoded);
      if (domain === "mental-model") return await handleMentalModelGet(req, res, decoded);
      if (domain === "crucible") return await handleCrucibleGet(req, res, decoded);
      if (domain === "action-digest") return await handleActionDigestGet(req, res, decoded);
      if (domain === "social") return await handleSocialGet(req, res, decoded);
      if (domain === "messages") return await handleMessagesGet(req, res, decoded);
      if (domain === "collab") return await handleCollabGet(req, res, decoded);
      if (domain === "continuity") return await handleContinuityGet(req, res, decoded);
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req);
      if (domain === "research") return await handleResearchPost(req, res, decoded, body);
      if (domain === "planning") return await handlePlanningPost(req, res, decoded, body);
      if (domain === "chat") return await handleChatPost(req, res, decoded, body);
      if (domain === "library") return await handleLibraryPost(req, res, decoded, body);
      if (domain === "profile") return await handleProfilePost(req, res, decoded, body);
      if (domain === "studio") return await handleStudioPost(req, res, decoded, body);
      if (domain === "mental-model") return await handleMentalModelPost(req, res, decoded, body);
      if (domain === "crucible") return await handleCruciblePost(req, res, decoded, body);
      if (domain === "action-digest") return await handleActionDigestPost(req, res, decoded, body);
      if (domain === "social") return await handleSocialPost(req, res, decoded, body);
      if (domain === "messages") return await handleMessagesPost(req, res, decoded, body);
      if (domain === "collab") return await handleCollabPost(req, res, decoded, body);
      if (domain === "continuity") return await handleContinuityPost(req, res, decoded, body);
      return res.status(405).json({ error: "Method not allowed for this domain." });
    }

    res.setHeader("Allow", "GET, POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  } catch (err) {
    return sendError(req, res, err, "Workspace request failed. Please try again.");
  }
};
