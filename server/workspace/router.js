const {
  applyCors,
  rateLimit,
  readJsonBody,
  sendError,
  authenticateRequest,
} = require("./common");
const { isQuotaError, withTimeout } = require("../_shared");

function buildDegradedGetPayload(domain, decoded) {
  const base = { degraded: true, reason: "firestore_quota" };
  if (domain === "dashboard") {
    return {
      ...base,
      recentResearch: [],
      recentPlans: [],
      recentChats: [],
      recentLibrary: [],
      recentActivity: [],
      recentSkillProjects: [],
      recentStudios: [],
      skillsSummary: { completedLessonsCount: 0, activeProjectsCount: 0 },
      streak: { currentStreak: 0, longestStreak: 0, activeToday: false },
      crucibleStats: { totalSessions: 0, defendedCount: 0 },
      preferences: null,
      profile: {
        displayName: decoded?.name || null,
        occupationRole: null,
        primaryGoal: null,
        headline: null,
      },
      studySummary: { masteredConceptsCount: 0, hasStudyProfile: false, trackName: null },
    };
  }
  if (domain === "profile") {
    return {
      ...base,
      profile: {
        uid: decoded?.uid || "",
        username: "",
        displayName: decoded?.name || "",
        email: decoded?.email || "",
        photoURL: "",
        headline: "",
        occupationRole: "",
        primaryGoal: "",
        bio: "",
        learningInterests: [],
        skills: [],
        learningGoals: [],
        subjects: [],
        socialLinks: { linkedin: "", github: "", instagram: "", youtube: "" },
      },
      preferences: null,
      stats: { research: 0, plans: 0, chats: 0, library: 0, friends: 0 },
    };
  }
  if (domain === "social") {
    return {
      ...base,
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
      suggestions: [],
      notifications: [],
      unreadNotifications: 0,
      blocked: [],
    };
  }
  if (domain === "chat") return { ...base, chats: [], messages: [] };
  if (domain === "continuity") return { ...base, plans: [], reminders: [], summary: null };
  if (domain === "research") return { ...base, projects: [] };
  if (domain === "planning") return { ...base, plans: [] };
  if (domain === "library") return { ...base, resources: [] };
  if (domain === "studio") return { ...base, studios: [] };
  if (domain === "mental-model") return { ...base, models: [] };
  if (domain === "crucible") return { ...base, sessions: [] };
  if (domain === "action-digest") return { ...base, digests: [] };
  if (domain === "messages") return { ...base, threads: [], messages: [], unreadCount: 0 };
  if (domain === "collab") return { ...base, rooms: [], invites: [] };
  return base;
}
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
      try {
        if (domain === "dashboard") return await withTimeout(handleDashboardGet(req, res, decoded), 12000);
        if (domain === "research") return await withTimeout(handleResearchGet(req, res, decoded), 12000);
        if (domain === "planning") return await withTimeout(handlePlanningGet(req, res, decoded), 12000);
        if (domain === "chat") return await withTimeout(handleChatGet(req, res, decoded), 12000);
        if (domain === "library") return await withTimeout(handleLibraryGet(req, res, decoded), 12000);
        if (domain === "profile") return await withTimeout(handleProfileGet(req, res, decoded), 12000);
        if (domain === "studio") return await withTimeout(handleStudioGet(req, res, decoded), 12000);
        if (domain === "mental-model") return await withTimeout(handleMentalModelGet(req, res, decoded), 12000);
        if (domain === "crucible") return await withTimeout(handleCrucibleGet(req, res, decoded), 12000);
        if (domain === "action-digest") return await withTimeout(handleActionDigestGet(req, res, decoded), 12000);
        if (domain === "social") return await withTimeout(handleSocialGet(req, res, decoded), 12000);
        if (domain === "messages") return await withTimeout(handleMessagesGet(req, res, decoded), 12000);
        if (domain === "collab") return await withTimeout(handleCollabGet(req, res, decoded), 12000);
        if (domain === "continuity") return await withTimeout(handleContinuityGet(req, res, decoded), 12000);
      } catch (err) {
        if (isQuotaError(err)) {
          console.warn(`[workspace:${domain}] degraded due to quota/timeout:`, err?.code || err?.message);
          if (!res.headersSent) {
            return res.status(200).json(buildDegradedGetPayload(domain, decoded));
          }
          return;
        }
        throw err;
      }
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
