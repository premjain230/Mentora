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
  if (domain === "notebook") return { ...base, notebooks: [] };
  if (domain === "study-tracking") {
    return {
      ...base,
      totalSeconds: 0,
      totalHours: 0,
      byAreaSeconds: { course: 0, practice: 0, plan: 0, notebook: 0, focus: 0, chat: 0 },
      activeSession: null,
      recentSessions: [],
      plans: { activePlans: [], completedTasks: 0, pendingTasks: 0, overdueTasks: 0, upcomingMilestones: [] },
    };
  }
  if (domain === "course-progress") {
    return { ...base, onboarding: null, courses: {}, certificates: [] };
  }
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
const { handleNotebookGet, handleNotebookPost } = require("./notebook");
const { handleStudyTrackingGet, handleStudyTrackingPost } = require("./study-tracking");
const { handleCourseProgressGet, handleCourseProgressPost } = require("./course-progress");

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
  "notebook",
  "study-tracking",
  "course-progress",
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
        if (domain === "notebook") return await withTimeout(handleNotebookGet(req, res, decoded), 12000);
        if (domain === "study-tracking") return await withTimeout(handleStudyTrackingGet(req, res, decoded), 12000);
        if (domain === "course-progress") return await withTimeout(handleCourseProgressGet(req, res, decoded), 12000);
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
      const action = String(body?.action || "");
      const isPresencePing =
        domain === "social" &&
        (action === "presence_heartbeat" || action === "presence_offline");

      if (isPresencePing) {
        try {
          return await withTimeout(handleSocialPost(req, res, decoded, body), 8000);
        } catch (err) {
          if (isQuotaError(err)) {
            if (!res.headersSent) {
              return res.status(200).json({ ok: true, degraded: true, reason: "firestore_quota" });
            }
            return;
          }
          throw err;
        }
      }

      const timeoutMs =
        domain === "chat" || domain === "research" || domain === "planning" || domain === "crucible" || domain === "mental-model" || domain === "action-digest" || domain === "studio"
          ? 45000
          : 12000;

      if (domain === "research") return await withTimeout(handleResearchPost(req, res, decoded, body), timeoutMs);
      if (domain === "planning") return await withTimeout(handlePlanningPost(req, res, decoded, body), timeoutMs);
      if (domain === "chat") return await withTimeout(handleChatPost(req, res, decoded, body), timeoutMs);
      if (domain === "library") return await withTimeout(handleLibraryPost(req, res, decoded, body), timeoutMs);
      if (domain === "profile") return await withTimeout(handleProfilePost(req, res, decoded, body), timeoutMs);
      if (domain === "studio") return await withTimeout(handleStudioPost(req, res, decoded, body), timeoutMs);
      if (domain === "mental-model") return await withTimeout(handleMentalModelPost(req, res, decoded, body), timeoutMs);
      if (domain === "crucible") return await withTimeout(handleCruciblePost(req, res, decoded, body), timeoutMs);
      if (domain === "action-digest") return await withTimeout(handleActionDigestPost(req, res, decoded, body), timeoutMs);
      if (domain === "social") return await withTimeout(handleSocialPost(req, res, decoded, body), timeoutMs);
      if (domain === "messages") return await withTimeout(handleMessagesPost(req, res, decoded, body), timeoutMs);
      if (domain === "collab") return await withTimeout(handleCollabPost(req, res, decoded, body), timeoutMs);
      if (domain === "continuity") return await withTimeout(handleContinuityPost(req, res, decoded, body), timeoutMs);
      if (domain === "notebook") return await withTimeout(handleNotebookPost(req, res, decoded, body), 45000);
      if (domain === "study-tracking") return await withTimeout(handleStudyTrackingPost(req, res, decoded, body), timeoutMs);
      if (domain === "course-progress") return await withTimeout(handleCourseProgressPost(req, res, decoded, body), timeoutMs);
      return res.status(405).json({ error: "Method not allowed for this domain." });
    }

    res.setHeader("Allow", "GET, POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  } catch (err) {
    return sendError(req, res, err, "Workspace request failed. Please try again.");
  }
};
