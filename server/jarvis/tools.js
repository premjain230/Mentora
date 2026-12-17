/**
 * JARVIS Central Tool Registry, Permission Manager & Action Executor
 *
 * Single authoritative registry for all nine Learning Allied modules.
 * Enforces:
 *   - Strict argument schema validation
 *   - Server-side authentication & ownership checks
 *   - Module-level permission enforcement (friends, blocks, Shared Space roles)
 *   - Ambiguity protection (never sends to uncertain recipients or ambiguous plans)
 *   - Server-controlled pending confirmations with expiration TTL
 *   - Idempotent execution & post-write verification
 */

const {
  userRoot,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  newId,
} = require("../workspace/common");

const dashboardAdapter = require("./adapters/dashboard");
const plansAdapter = require("./adapters/plans");
const skillsAdapter = require("./adapters/skills");
const conversationsAdapter = require("./adapters/conversations");
const friendsAdapter = require("./adapters/friends");
const messagesAdapter = require("./adapters/messages");
const sharedSpaceAdapter = require("./adapters/sharedSpace");
const profileAdapter = require("./adapters/profile");
const settingsAdapter = require("./adapters/settings");
const { generateRecommendations } = require("./recommendations");
const { runWebResearch } = require("../_web-research");
const { getOrganizationContextForQuery } = require("../_org-knowledge");
const googleService = require("../integrations/google/service");

const PENDING_ACTION_TTL_MS = 15 * 60 * 1000; // 15 minutes

function assertPlainObject(val, msg = "Arguments must be an object.") {
  if (!val || typeof val !== "object" || Array.isArray(val)) {
    throw Object.assign(new Error(msg), { statusCode: 400 });
  }
}

async function resolveTargetPlan(uid, { planId, planName }) {
  if (isSafeId(planId)) {
    const detail = await plansAdapter.getPlanDetails(uid, planId);
    if (!detail) {
      throw Object.assign(new Error("Plan not found."), { statusCode: 404 });
    }
    return { resolved: detail };
  }

  const query = clipInline(planName || "", 160);
  if (!query) {
    return { error: "Please specify which plan you mean." };
  }

  const searchRes = await plansAdapter.searchPlans(uid, query);
  const matches = searchRes.matches || [];
  if (matches.length === 0) {
    return { notFound: true, query };
  }
  const exact = matches.find((m) => m.title.toLowerCase() === query.toLowerCase());
  if (exact) {
    const detail = await plansAdapter.getPlanDetails(uid, exact.id);
    return { resolved: detail };
  }
  if (matches.length === 1 || matches[0].matchScore - (matches[1]?.matchScore || 0) >= 25) {
    const detail = await plansAdapter.getPlanDetails(uid, matches[0].id);
    return { resolved: detail };
  }
  return {
    ambiguous: true,
    candidates: matches.slice(0, 5).map((m) => ({ id: m.id, title: m.title, status: m.status, href: m.href })),
  };
}

/**
 * Central Tool Definitions
 */
const TOOL_DEFINITIONS = [
  {
    name: "get_dashboard_summary",
    module: "dashboard",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description:
      "Retrieve the authenticated user's real Learning Allied dashboard summary: active/upcoming plans, incomplete milestones, skills progress, streak, Live Practice stats, and recent activity.",
    parameters: {
      type: "OBJECT",
      properties: {
        timeZone: { type: "STRING", description: "Optional IANA timezone string." },
      },
    },
    validate: (args) => ({ timeZone: args?.timeZone ? clipInline(args.timeZone, 64) : undefined }),
    execute: async ({ uid, args }) => dashboardAdapter.getDashboardSummary(uid, args),
  },
  {
    name: "get_recommendations",
    module: "dashboard",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description:
      "Generate evidence-based next-step recommendations grounded in the user's dashboard, active plans, upcoming deadlines, and skills progress.",
    parameters: {
      type: "OBJECT",
      properties: {
        timeZone: { type: "STRING", description: "Optional IANA timezone string." },
      },
    },
    validate: (args) => ({ timeZone: args?.timeZone ? clipInline(args.timeZone, 64) : undefined }),
    execute: async ({ uid, args }) => generateRecommendations(uid, args),
  },
  {
    name: "get_user_plans",
    module: "plans",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "List the user's plans, optionally filtered by status (active, upcoming, paused, completed) or category.",
    parameters: {
      type: "OBJECT",
      properties: {
        status: { type: "STRING", description: "Optional status filter: active, upcoming, paused, completed, all." },
        category: { type: "STRING", description: "Optional category filter." },
      },
    },
    validate: (args) => ({
      status: args?.status ? clipInline(args.status, 24) : undefined,
      category: args?.category ? clipInline(args.category, 32) : undefined,
    }),
    execute: async ({ uid, args }) => plansAdapter.listPlans(uid, args),
  },
  {
    name: "search_user_plans",
    module: "plans",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Search the user's plans by title, objective, notes, or milestones.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "Search query text." },
      },
      required: ["query"],
    },
    validate: (args) => {
      const query = clipInline(args?.query, 160);
      if (!query) throw Object.assign(new Error("Search query is required."), { statusCode: 400 });
      return { query };
    },
    execute: async ({ uid, args }) => plansAdapter.searchPlans(uid, args.query),
  },
  {
    name: "get_plan_details",
    module: "plans",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Retrieve full details, milestones, notes, decisions, and activity for a specific plan by ID or name.",
    parameters: {
      type: "OBJECT",
      properties: {
        planId: { type: "STRING", description: "Plan ID if known." },
        planName: { type: "STRING", description: "Plan title if ID is not known." },
      },
    },
    validate: (args) => ({
      planId: args?.planId ? clipInline(args.planId, 120) : undefined,
      planName: args?.planName ? clipInline(args.planName, 160) : undefined,
    }),
    execute: async ({ uid, args }) => {
      const res = await resolveTargetPlan(uid, args);
      if (res.resolved) return res.resolved;
      if (res.ambiguous) return { ambiguous: true, candidates: res.candidates };
      return { found: false, message: "No matching plan found." };
    },
  },
  {
    name: "get_upcoming_deadlines",
    module: "plans",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Retrieve upcoming plan target dates and incomplete milestone due dates.",
    parameters: {
      type: "OBJECT",
      properties: {
        daysAhead: { type: "NUMBER", description: "Lookahead window in days (default 30)." },
      },
    },
    validate: (args) => ({ daysAhead: Math.min(365, Math.max(1, Number(args?.daysAhead) || 30)) }),
    execute: async ({ uid, args }) => plansAdapter.getUpcomingDeadlines(uid, args),
  },
  {
    name: "create_plan",
    module: "plans",
    operation: "write",
    riskLevel: "moderate",
    requiresAuth: true,
    idempotent: true,
    description: "Create a real plan in the user's Plans workspace with optional milestones, target date, and next action.",
    parameters: {
      type: "OBJECT",
      properties: {
        title: { type: "STRING", description: "Plan title." },
        description: { type: "STRING", description: "Plan description." },
        desiredOutcome: { type: "STRING", description: "Desired outcome or objective." },
        category: { type: "STRING", description: "Category: personal, education, business, professional, creative, development, research, custom." },
        status: { type: "STRING", description: "Initial status: active or upcoming." },
        targetDate: { type: "STRING", description: "Optional target date YYYY-MM-DD." },
        nextAction: { type: "STRING", description: "Concrete first next action." },
        milestones: {
          type: "ARRAY",
          items: { type: "STRING" },
          description: "Optional list of milestone titles.",
        },
      },
      required: ["title"],
    },
    validate: (args) => {
      const title = clipInline(args?.title, 160);
      if (!title) throw Object.assign(new Error("Plan title is required."), { statusCode: 400 });
      return {
        title,
        description: clip(args?.description || "", 2000),
        desiredOutcome: clip(args?.desiredOutcome || "", 500),
        category: clipInline(args?.category || "personal", 32),
        status: args?.status === "upcoming" ? "upcoming" : "active",
        targetDate: args?.targetDate ? clipInline(args.targetDate, 32) : null,
        nextAction: clip(args?.nextAction || "", 300),
        milestones: Array.isArray(args?.milestones)
          ? args.milestones.map((m) => (typeof m === "string" ? clipInline(m, 200) : m)).filter(Boolean).slice(0, 20)
          : [],
      };
    },
    execute: async ({ uid, args, idempotencyKey }) =>
      plansAdapter.createPlan(uid, args, { idempotencyKey }),
  },
  {
    name: "update_plan",
    module: "plans",
    operation: "write",
    riskLevel: "moderate",
    requiresAuth: true,
    idempotent: false,
    description: "Update an existing plan's title, desired outcome, description, status, targetDate, nextAction, or notes.",
    parameters: {
      type: "OBJECT",
      properties: {
        planId: { type: "STRING", description: "Target plan ID." },
        planName: { type: "STRING", description: "Target plan title if ID not known." },
        title: { type: "STRING" },
        description: { type: "STRING" },
        desiredOutcome: { type: "STRING" },
        status: { type: "STRING", description: "active, upcoming, paused, or completed." },
        targetDate: { type: "STRING" },
        nextAction: { type: "STRING" },
        nextActionCompleted: { type: "BOOLEAN" },
        notes: { type: "STRING" },
      },
    },
    validate: (args) => ({
      planId: args?.planId ? clipInline(args.planId, 120) : undefined,
      planName: args?.planName ? clipInline(args.planName, 160) : undefined,
      title: typeof args?.title === "string" ? clipInline(args.title, 160) : undefined,
      description: typeof args?.description === "string" ? clip(args.description, 2000) : undefined,
      desiredOutcome: typeof args?.desiredOutcome === "string" ? clip(args.desiredOutcome, 500) : undefined,
      status: typeof args?.status === "string" ? clipInline(args.status, 24) : undefined,
      targetDate: args?.targetDate !== undefined ? (args.targetDate ? clipInline(args.targetDate, 32) : null) : undefined,
      nextAction: typeof args?.nextAction === "string" ? clip(args.nextAction, 300) : undefined,
      nextActionCompleted: typeof args?.nextActionCompleted === "boolean" ? args.nextActionCompleted : undefined,
      notes: typeof args?.notes === "string" ? clip(args.notes, 6000) : undefined,
    }),
    execute: async ({ uid, args }) => {
      const target = await resolveTargetPlan(uid, args);
      if (target.ambiguous) {
        return { clarificationRequired: true, ambiguous: true, candidates: target.candidates };
      }
      if (!target.resolved) {
        throw Object.assign(new Error("Could not find the plan to update."), { statusCode: 404 });
      }
      const { planId: _pid, planName: _pname, ...patch } = args;
      return plansAdapter.updatePlan(uid, target.resolved.plan.id, patch);
    },
  },
  {
    name: "add_plan_milestones",
    module: "plans",
    operation: "write",
    riskLevel: "moderate",
    requiresAuth: true,
    idempotent: false,
    description: "Add one or more milestones to an existing plan (identified by planId or planName).",
    parameters: {
      type: "OBJECT",
      properties: {
        planId: { type: "STRING", description: "Plan ID." },
        planName: { type: "STRING", description: "Plan name if ID is not known." },
        milestones: {
          type: "ARRAY",
          items: { type: "STRING" },
          description: "List of milestone titles to add.",
        },
      },
      required: ["milestones"],
    },
    validate: (args) => {
      if (!Array.isArray(args?.milestones) || args.milestones.length === 0) {
        throw Object.assign(new Error("At least one milestone is required."), { statusCode: 400 });
      }
      return {
        planId: args?.planId ? clipInline(args.planId, 120) : undefined,
        planName: args?.planName ? clipInline(args.planName, 160) : undefined,
        milestones: args.milestones.slice(0, 15),
      };
    },
    execute: async ({ uid, args }) => {
      const target = await resolveTargetPlan(uid, args);
      if (target.ambiguous) {
        return {
          clarificationRequired: true,
          ambiguous: true,
          candidates: target.candidates,
          pendingActionTemplate: {
            toolName: "add_plan_milestones",
            summary: "Select the plan to add these milestones to:",
            baseArgs: { milestones: args.milestones },
            candidates: target.candidates,
          },
        };
      }
      if (!target.resolved) {
        const listRes = await plansAdapter.listPlans(uid, { limit: 6 }).catch(() => ({ plans: [] }));
        const plans = (listRes.plans || []).filter((p) => p.status !== "completed");
        if (plans.length === 1) {
          return plansAdapter.addPlanMilestones(uid, plans[0].id, args.milestones);
        }
        if (plans.length > 1) {
          const candidates = plans.slice(0, 6).map((p) => ({
            id: p.id,
            planId: p.id,
            title: p.title,
            status: p.status,
            href: p.href,
          }));
          return {
            clarificationRequired: true,
            ambiguous: true,
            candidates,
            pendingActionTemplate: {
              toolName: "add_plan_milestones",
              summary: "Choose which plan to add these milestones to:",
              baseArgs: { milestones: args.milestones },
              candidates,
            },
          };
        }
        throw Object.assign(new Error("Could not find a target plan."), { statusCode: 404 });
      }
      return plansAdapter.addPlanMilestones(uid, target.resolved.plan.id, args.milestones);
    },
  },
  {
    name: "update_milestone",
    module: "plans",
    operation: "write",
    riskLevel: "moderate",
    requiresAuth: true,
    idempotent: false,
    description: "Update a milestone's status (completed/pending), title, description, or dueDate.",
    parameters: {
      type: "OBJECT",
      properties: {
        planId: { type: "STRING" },
        planName: { type: "STRING" },
        milestoneId: { type: "STRING" },
        milestoneTitle: { type: "STRING", description: "Milestone title if milestoneId is not known." },
        status: { type: "STRING", description: "completed or pending." },
        title: { type: "STRING" },
        dueDate: { type: "STRING" },
      },
    },
    validate: (args) => ({
      planId: args?.planId ? clipInline(args.planId, 120) : undefined,
      planName: args?.planName ? clipInline(args.planName, 160) : undefined,
      milestoneId: args?.milestoneId ? clipInline(args.milestoneId, 120) : undefined,
      milestoneTitle: args?.milestoneTitle ? clipInline(args.milestoneTitle, 200) : undefined,
      status: args?.status === "completed" || args?.status === "pending" ? args.status : undefined,
      title: typeof args?.title === "string" ? clipInline(args.title, 200) : undefined,
      dueDate: args?.dueDate !== undefined ? (args.dueDate ? clipInline(args.dueDate, 32) : null) : undefined,
    }),
    execute: async ({ uid, args }) => {
      const target = await resolveTargetPlan(uid, args);
      if (target.ambiguous) {
        return { clarificationRequired: true, ambiguous: true, candidates: target.candidates };
      }
      if (!target.resolved) {
        throw Object.assign(new Error("Target plan not found."), { statusCode: 404 });
      }
      let msId = args.milestoneId;
      if (!isSafeId(msId) && args.milestoneTitle) {
        const q = args.milestoneTitle.toLowerCase();
        const matches = (target.resolved.plan.milestones || []).filter((m) =>
          m.title.toLowerCase().includes(q)
        );
        if (matches.length === 1) msId = matches[0].id;
        else if (matches.length > 1) {
          return {
            clarificationRequired: true,
            ambiguous: true,
            candidates: matches.map((m) => ({ id: m.id, title: m.title, status: m.status })),
          };
        }
      }
      if (!isSafeId(msId)) {
        throw Object.assign(new Error("Valid milestoneId or unique milestoneTitle is required."), {
          statusCode: 400,
        });
      }
      return plansAdapter.updateMilestone(uid, target.resolved.plan.id, msId, {
        status: args.status,
        title: args.title,
        dueDate: args.dueDate,
      });
    },
  },
  {
    name: "add_plan_note",
    module: "plans",
    operation: "write",
    riskLevel: "moderate",
    requiresAuth: true,
    idempotent: false,
    description: "Add or append a note to an existing plan.",
    parameters: {
      type: "OBJECT",
      properties: {
        planId: { type: "STRING" },
        planName: { type: "STRING" },
        note: { type: "STRING", description: "Note content to add." },
      },
      required: ["note"],
    },
    validate: (args) => {
      const note = clip(args?.note, 3000);
      if (!note) throw Object.assign(new Error("Note text is required."), { statusCode: 400 });
      return {
        planId: args?.planId ? clipInline(args.planId, 120) : undefined,
        planName: args?.planName ? clipInline(args.planName, 160) : undefined,
        note,
      };
    },
    execute: async ({ uid, args }) => {
      const target = await resolveTargetPlan(uid, args);
      if (target.ambiguous) {
        return { clarificationRequired: true, ambiguous: true, candidates: target.candidates };
      }
      if (!target.resolved) {
        throw Object.assign(new Error("Plan not found."), { statusCode: 404 });
      }
      return plansAdapter.addPlanNote(uid, target.resolved.plan.id, args.note, { append: true });
    },
  },
  {
    name: "get_skills_progress",
    module: "skills",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Retrieve the user's enrolled Skills Hub tracks, completed lessons, XP, and Code Studio projects.",
    parameters: { type: "OBJECT", properties: {} },
    validate: () => ({}),
    execute: async ({ uid }) => skillsAdapter.getSkillsProgress(uid),
  },
  {
    name: "search_skills",
    module: "skills",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Search available Learning Allied Skills tracks and lessons by topic or keyword.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "Skill topic, language, or keyword." },
      },
    },
    validate: (args) => ({ query: clipInline(args?.query || "", 120) }),
    execute: async ({ args }) => skillsAdapter.searchSkills(args.query),
  },
  {
    name: "recommend_next_skill_lesson",
    module: "skills",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Recommend the next logical skill lesson or track based on actual user progress.",
    parameters: { type: "OBJECT", properties: {} },
    validate: () => ({}),
    execute: async ({ uid }) => skillsAdapter.recommendNextSkillLesson(uid),
  },
  {
    name: "search_conversations",
    module: "conversations",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Search the user's own previous AI chat and JARVIS conversations by title or topic.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "Topic or title to search." },
      },
    },
    validate: (args) => ({ query: clipInline(args?.query || "", 160) }),
    execute: async ({ uid, args }) => conversationsAdapter.searchConversations(uid, args.query),
  },
  {
    name: "get_conversation_summary",
    module: "conversations",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Retrieve messages and details for a specific authorized AI conversation owned by the user.",
    parameters: {
      type: "OBJECT",
      properties: {
        chatId: { type: "STRING", description: "Conversation ID." },
      },
      required: ["chatId"],
    },
    validate: (args) => {
      const chatId = clipInline(args?.chatId, 120);
      if (!isSafeId(chatId)) throw Object.assign(new Error("Valid chatId is required."), { statusCode: 400 });
      return { chatId };
    },
    execute: async ({ uid, args }) => {
      const detail = await conversationsAdapter.getConversationSummary(uid, args.chatId);
      if (!detail) throw Object.assign(new Error("Conversation not found."), { statusCode: 404 });
      return detail;
    },
  },
  {
    name: "search_friends",
    module: "friends",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Search the authenticated user's accepted friends by name or @username.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "Friend name or @username." },
      },
    },
    validate: (args) => ({ query: clipInline(args?.query || "", 80) }),
    execute: async ({ uid, args }) => friendsAdapter.searchFriends(uid, args.query),
  },
  {
    name: "get_friend_details",
    module: "friends",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Retrieve permitted public profile details for an accepted friend.",
    parameters: {
      type: "OBJECT",
      properties: {
        friendUid: { type: "STRING", description: "Friend user ID." },
      },
      required: ["friendUid"],
    },
    validate: (args) => {
      const friendUid = clipInline(args?.friendUid, 120);
      if (!isSafeId(friendUid)) throw Object.assign(new Error("Valid friendUid is required."), { statusCode: 400 });
      return { friendUid };
    },
    execute: async ({ uid, args }) => friendsAdapter.getFriendDetails(uid, args.friendUid),
  },
  {
    name: "get_message_thread",
    module: "messages",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Retrieve recent messages in an authorized friend conversation.",
    parameters: {
      type: "OBJECT",
      properties: {
        conversationId: { type: "STRING" },
        friendUid: { type: "STRING" },
        limit: { type: "NUMBER" },
      },
    },
    validate: (args) => ({
      conversationId: args?.conversationId ? clipInline(args.conversationId, 140) : undefined,
      friendUid: args?.friendUid ? clipInline(args.friendUid, 120) : undefined,
      limit: Math.min(40, Math.max(1, Number(args?.limit) || 20)),
    }),
    execute: async ({ uid, args }) => messagesAdapter.getMessageThread(uid, args),
  },
  {
    name: "send_friend_message",
    module: "messages",
    operation: "write",
    riskLevel: "consequential",
    requiresAuth: true,
    idempotent: true,
    description:
      "Send a direct message to an accepted friend. Accepts friendUid or recipientName. Never sends if recipient is ambiguous or not an accepted friend.",
    parameters: {
      type: "OBJECT",
      properties: {
        friendUid: { type: "STRING", description: "Exact friend UID if resolved." },
        recipientName: { type: "STRING", description: "Friend's name or @username if UID is not known." },
        conversationId: { type: "STRING", description: "Conversation ID if known." },
        text: { type: "STRING", description: "Message body to send." },
      },
      required: ["text"],
    },
    validate: (args) => {
      const text = clip(args?.text, 2000);
      if (!text) throw Object.assign(new Error("Message text cannot be empty."), { statusCode: 400 });
      return {
        friendUid: args?.friendUid ? clipInline(args.friendUid, 120) : undefined,
        recipientName: args?.recipientName ? clipInline(args.recipientName, 80) : undefined,
        conversationId: args?.conversationId ? clipInline(args.conversationId, 140) : undefined,
        text,
      };
    },
    execute: async ({ uid, args, idempotencyKey }) => {
      let targetFriendUid = args.friendUid;
      if (!targetFriendUid && !args.conversationId) {
        if (!args.recipientName) {
          return {
            clarificationRequired: true,
            message: "Who would you like me to send this message to?",
          };
        }
        const search = await friendsAdapter.searchFriends(uid, args.recipientName);
        if (search.matches.length === 0) {
          return {
            notFound: true,
            message: `I couldn't find an accepted friend matching "${args.recipientName}".`,
          };
        }
        if (search.ambiguous) {
          return {
            clarificationRequired: true,
            ambiguous: true,
            pendingActionTemplate: {
              toolName: "send_friend_message",
              summary: `Send message "${clipInline(args.text, 80)}"`,
              baseArgs: { text: args.text },
              candidates: search.matches.slice(0, 5).map((m) => ({
                friendUid: m.uid,
                displayName: m.displayName,
                username: m.username,
              })),
            },
            candidates: search.matches.slice(0, 5),
          };
        }
        targetFriendUid = (search.exactMatch || search.matches[0]).uid;
      }

      return messagesAdapter.sendFriendMessage(uid, {
        friendUid: targetFriendUid,
        conversationId: args.conversationId,
        text: args.text,
        idempotencyKey,
      });
    },
  },
  {
    name: "get_shared_spaces",
    module: "shared_space",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "List Shared Spaces that the authenticated user is a member of.",
    parameters: { type: "OBJECT", properties: {} },
    validate: () => ({}),
    execute: async ({ uid }) => sharedSpaceAdapter.getSharedSpaces(uid),
  },
  {
    name: "search_shared_space_content",
    module: "shared_space",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Search permitted projects, research, plans, and resources within Shared Spaces the user belongs to. Rejects non-members.",
    parameters: {
      type: "OBJECT",
      properties: {
        workspaceId: { type: "STRING", description: "Optional Shared Space workspace ID." },
        query: { type: "STRING", description: "Optional search query." },
      },
    },
    validate: (args) => ({
      workspaceId: args?.workspaceId ? clipInline(args.workspaceId, 120) : undefined,
      query: clipInline(args?.query || "", 160),
    }),
    execute: async ({ uid, args }) => sharedSpaceAdapter.searchSharedSpaceContent(uid, args),
  },
  {
    name: "create_shared_space_item",
    module: "shared_space",
    operation: "write",
    riskLevel: "moderate",
    requiresAuth: true,
    idempotent: false,
    description: "Create an authorized goal, project, or project comment inside a Shared Space where the user has permission.",
    parameters: {
      type: "OBJECT",
      properties: {
        workspaceId: { type: "STRING", description: "Shared Space ID." },
        itemType: { type: "STRING", description: "goal, project, or comment." },
        title: { type: "STRING", description: "Title of goal or project." },
        description: { type: "STRING", description: "Description or comment body." },
        projectId: { type: "STRING", description: "Target projectId when itemType is comment." },
      },
      required: ["workspaceId", "title"],
    },
    validate: (args) => {
      const workspaceId = clipInline(args?.workspaceId, 120);
      if (!isSafeId(workspaceId)) throw Object.assign(new Error("Valid workspaceId is required."), { statusCode: 400 });
      return {
        workspaceId,
        itemType: ["goal", "project", "comment"].includes(args?.itemType) ? args.itemType : "goal",
        title: clipInline(args?.title, 180),
        description: clip(args?.description || "", 1500),
        projectId: args?.projectId ? clipInline(args.projectId, 120) : undefined,
      };
    },
    execute: async ({ uid, args }) => sharedSpaceAdapter.createSharedSpaceItem(uid, args),
  },
  {
    name: "get_user_profile",
    module: "profile",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Retrieve the authenticated user's profile information.",
    parameters: { type: "OBJECT", properties: {} },
    validate: () => ({}),
    execute: async ({ uid }) => profileAdapter.getUserProfile(uid),
  },
  {
    name: "update_user_profile",
    module: "profile",
    operation: "write",
    riskLevel: "moderate",
    requiresAuth: true,
    idempotent: false,
    description: "Update permitted user profile fields (displayName, headline, occupationRole, primaryGoal, bio, learningInterests, skills, learningGoals, subjects, timezone).",
    parameters: {
      type: "OBJECT",
      properties: {
        displayName: { type: "STRING" },
        headline: { type: "STRING" },
        occupationRole: { type: "STRING" },
        primaryGoal: { type: "STRING" },
        bio: { type: "STRING" },
        learningInterests: { type: "ARRAY", items: { type: "STRING" } },
        skills: { type: "ARRAY", items: { type: "STRING" } },
        learningGoals: { type: "ARRAY", items: { type: "STRING" } },
        subjects: { type: "ARRAY", items: { type: "STRING" } },
        timezone: { type: "STRING" },
      },
    },
    validate: (args) => {
      assertPlainObject(args);
      return args;
    },
    execute: async ({ uid, args }) => profileAdapter.updateUserProfile(uid, args),
  },
  {
    name: "get_user_settings",
    module: "settings",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description: "Retrieve the user's saved workspace, JARVIS voice/subtitle, privacy, and notification preferences.",
    parameters: { type: "OBJECT", properties: {} },
    validate: () => ({}),
    execute: async ({ uid }) => settingsAdapter.getUserSettings(uid),
  },
  {
    name: "update_user_settings",
    module: "settings",
    operation: "write",
    riskLevel: "moderate",
    requiresAuth: true,
    idempotent: false,
    description: "Update permitted workspace or JARVIS preferences (theme, defaultWorkspace, aiResponseStyle, preferredVoice, speechEnabled, subtitlesEnabled, preferredInteractionMode).",
    parameters: {
      type: "OBJECT",
      properties: {
        theme: { type: "STRING", description: "light or dark" },
        defaultWorkspace: { type: "STRING" },
        aiResponseStyle: { type: "STRING", description: "balanced, concise, or detailed" },
        preferredVoice: { type: "STRING", description: "Puck, Charon, Kore, Fenrir, or Aoede" },
        speechEnabled: { type: "BOOLEAN" },
        subtitlesEnabled: { type: "BOOLEAN" },
        preferredInteractionMode: { type: "STRING", description: "hybrid, voice, or text" },
      },
    },
    validate: (args) => {
      assertPlainObject(args);
      return args;
    },
    execute: async ({ uid, args }) => settingsAdapter.updateUserSettings(uid, args),
  },
  {
    name: "web_search",
    module: "general",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description:
      "Search Google / the live web (plus Learning Allied platform context when relevant) for external information, marketing/strategy research, or live facts.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "Concise search query." },
      },
      required: ["query"],
    },
    validate: (args) => {
      const query = clipInline(args?.query, 240);
      if (!query) throw Object.assign(new Error("Search query is required."), { statusCode: 400 });
      return { query };
    },
    execute: async ({ args }) => {
      const [webRes, orgCtx] = await Promise.all([
        runWebResearch({
          question: args.query,
          strategy: "web_search",
          count: 5,
          readPages: true,
        }).catch((err) => ({ sources: [], contextBlock: "", error: err?.message || "Web search failed" })),
        Promise.resolve().then(() => getOrganizationContextForQuery(args.query)).catch(() => ""),
      ]);
      const sources = (webRes?.sources || []).slice(0, 5).map((s) => ({
        title: clipInline(s.title, 120),
        url: s.url,
        snippet: clipInline(s.snippet || s.excerpt || "", 260),
      }));
      return {
        query: args.query,
        sourceCount: sources.length,
        sources,
        webContext: clip(webRes?.contextBlock || "", 2800),
        orgContext: orgCtx ? clip(orgCtx, 1600) : "",
        href: sources[0]?.url || null,
      };
    },
  },
  {
    name: "get_google_workspace_status",
    module: "settings",
    operation: "read",
    riskLevel: "safe",
    requiresAuth: true,
    idempotent: true,
    description:
      "Check whether the user has connected Google Workspace (Gmail Send / Drive) in Settings -> Integrations.",
    parameters: { type: "OBJECT", properties: {} },
    validate: () => ({}),
    execute: async ({ uid }) => {
      const status = await googleService.getIntegrationStatus(uid);
      const canSendEmail = await googleService.hasRequiredScopes(uid, "gmail_send").catch(() => false);
      return {
        connected: Boolean(status?.connected),
        status: status?.status || "not_connected",
        email: status?.email || null,
        canSendEmail,
        href: "/settings",
      };
    },
  },
  {
    name: "send_email",
    module: "settings",
    operation: "write",
    riskLevel: "high",
    requiresAuth: true,
    idempotent: false,
    description:
      "Send an email via the user's connected Google Gmail integration. Requires recipient email address, subject, and body.",
    parameters: {
      type: "OBJECT",
      properties: {
        to: { type: "STRING", description: "Recipient email address." },
        subject: { type: "STRING", description: "Email subject line." },
        body: { type: "STRING", description: "Plain-text email body." },
        confirmed: { type: "BOOLEAN", description: "Set true only after user explicitly confirms sending." },
      },
      required: ["to", "subject", "body"],
    },
    validate: (args) => {
      const to = clipInline(args?.to, 254);
      const subject = clipInline(args?.subject, 200);
      const body = clip(args?.body, 16000);
      if (!googleService.isValidEmailAddress(to)) {
        throw Object.assign(new Error("Please provide a valid recipient email address."), { statusCode: 400 });
      }
      if (!subject) throw Object.assign(new Error("Email subject is required."), { statusCode: 400 });
      if (!body) throw Object.assign(new Error("Email body is required."), { statusCode: 400 });
      return { to, subject, body, confirmed: args?.confirmed === true };
    },
    execute: async ({ uid, args }) => {
      const canSend = await googleService.hasRequiredScopes(uid, "gmail_send").catch(() => false);
      if (!canSend) {
        return {
          connected: false,
          needsConnection: true,
          message:
            "Gmail Send is not connected yet. Please connect Google with Gmail Send in Settings -> Integrations first.",
          href: "/settings",
        };
      }
      if (!args.confirmed) {
        return {
          clarificationRequired: true,
          pendingActionTemplate: {
            toolName: "send_email",
            summary: `Send email to ${args.to} — Subject: "${args.subject}"`,
            baseArgs: { to: args.to, subject: args.subject, body: args.body, confirmed: true },
            candidates: [{ id: "send_email_confirm", title: `Send email to ${args.to}` }],
          },
        };
      }
      return googleService.sendGmailMessage(uid, {
        to: args.to,
        subject: args.subject,
        body: args.body,
      });
    },
  },
];

const TOOL_MAP = new Map(TOOL_DEFINITIONS.map((t) => [t.name, t]));

function getToolDeclarations() {
  return TOOL_DEFINITIONS.map((t) => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));
}

function getToolDefinition(name) {
  return TOOL_MAP.get(String(name || "").trim()) || null;
}

/**
 * Independent Backend Permission Manager & Execution Boundary.
 */
async function executeTool({
  uid,
  decoded,
  toolName,
  args = {},
  idempotencyKey,
  sessionId,
  pageContext = null,
}) {
  if (!uid || !decoded || decoded.uid !== uid) {
    throw Object.assign(new Error("Authentication mismatch."), { statusCode: 401 });
  }

  const tool = getToolDefinition(toolName);
  if (!tool) {
    throw Object.assign(new Error(`Unknown tool: ${toolName}`), { statusCode: 400 });
  }

  // Enforce pageContext.planId default for plan actions if omitted
  const mergedArgs = { ...(args && typeof args === "object" ? args : {}) };
  if (
    tool.module === "plans" &&
    !mergedArgs.planId &&
    !mergedArgs.planName &&
    pageContext?.planId &&
    ["get_plan_details", "update_plan", "add_plan_milestones", "update_milestone", "add_plan_note"].includes(tool.name)
  ) {
    mergedArgs.planId = pageContext.planId;
  }

  const validatedArgs = tool.validate(mergedArgs);
  const startedAt = new Date();

  let result;
  let status = "completed";
  let errorMessage = null;

  try {
    result = await tool.execute({
      uid,
      decoded,
      args: validatedArgs,
      idempotencyKey: idempotencyKey || `${sessionId || "s"}_${tool.name}_${Date.now()}`,
      sessionId,
    });

    if (result?.clarificationRequired) {
      status = "clarification_required";
    }
  } catch (err) {
    status = err?.statusCode === 403 ? "denied" : "failed";
    errorMessage = err?.message || "Tool execution failed.";
    result = { error: errorMessage, statusCode: err?.statusCode || 500 };
  }

  // Persist pending action on clarification when applicable
  let pendingAction = null;
  if (result?.pendingActionTemplate && sessionId) {
    pendingAction = await createPendingAction(uid, sessionId, result.pendingActionTemplate).catch(() => null);
  }

  // Record audit activity in jarvisSessions/{sessionId}/activities
  if (sessionId && tool.operation === "write") {
    await recordJarvisActivity(uid, sessionId, {
      actionType: tool.name,
      module: tool.module,
      status,
      resourceReferences: extractResourceReferences(result),
      startedAt,
      resultSummary:
        errorMessage ||
        (result?.clarificationRequired
          ? "Clarification requested before executing action."
          : `Executed ${tool.name} (${status})`),
    }).catch(() => {});
  }

  return {
    toolName: tool.name,
    module: tool.module,
    operation: tool.operation,
    status,
    result,
    pendingAction,
    error: errorMessage,
  };
}

function extractResourceReferences(result) {
  if (!result || typeof result !== "object") return [];
  const refs = [];
  if (result.plan?.id) refs.push({ type: "plan", id: result.plan.id, href: result.href || `/plan/${result.plan.id}` });
  if (result.planId) refs.push({ type: "plan", id: result.planId, href: result.href || `/plan/${result.planId}` });
  if (result.conversationId) refs.push({ type: "message_thread", id: result.conversationId, href: result.href });
  if (result.item?.id) refs.push({ type: result.itemType || "shared_space", id: result.item.id, href: result.href });
  if (result.href && refs.length === 0) refs.push({ type: "page", href: result.href });
  return refs;
}

async function recordJarvisActivity(uid, sessionId, entry) {
  if (!isSafeId(sessionId)) return null;
  const actId = newId("jact");
  const ref = userRoot(uid)
    .collection("jarvisSessions")
    .doc(sessionId)
    .collection("activities")
    .doc(actId);

  await ref.set({
    id: actId,
    uid,
    actionType: clipInline(entry.actionType, 60),
    module: clipInline(entry.module, 40),
    status: clipInline(entry.status, 32),
    resourceReferences: Array.isArray(entry.resourceReferences) ? entry.resourceReferences.slice(0, 6) : [],
    resultSummary: clipInline(entry.resultSummary, 280),
    createdAt: serverTs(),
    completedAt: serverTs(),
  });
  return actId;
}

async function createPendingAction(uid, sessionId, template) {
  if (!isSafeId(sessionId)) return null;
  const actionId = newId("jpend");
  const expiresAt = new Date(Date.now() + PENDING_ACTION_TTL_MS).toISOString();
  const payload = {
    id: actionId,
    uid,
    sessionId,
    toolName: clipInline(template.toolName, 60),
    summary: clipInline(template.summary, 240),
    baseArgs: template.baseArgs || {},
    candidates: Array.isArray(template.candidates) ? template.candidates.slice(0, 8) : [],
    status: "pending",
    expiresAt,
    createdAt: serverTs(),
  };
  await userRoot(uid)
    .collection("jarvisSessions")
    .doc(sessionId)
    .collection("pendingActions")
    .doc(actionId)
    .set(payload);
  return payload;
}

async function confirmPendingAction(uid, decoded, { sessionId, actionId, selectedArgs = {} }) {
  if (!isSafeId(sessionId) || !isSafeId(actionId)) {
    throw Object.assign(new Error("Valid sessionId and actionId are required."), { statusCode: 400 });
  }
  const ref = userRoot(uid)
    .collection("jarvisSessions")
    .doc(sessionId)
    .collection("pendingActions")
    .doc(actionId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw Object.assign(new Error("Pending action not found."), { statusCode: 404 });
  }
  const data = snap.data();
  if (data.status !== "pending") {
    throw Object.assign(new Error("This pending action has already been processed."), { statusCode: 409 });
  }
  if (data.expiresAt && Date.now() > new Date(data.expiresAt).getTime()) {
    await ref.update({ status: "expired" });
    throw Object.assign(new Error("This pending action has expired. Please repeat your request."), {
      statusCode: 410,
    });
  }

  const mergedArgs = {
    ...(data.baseArgs || {}),
    ...(selectedArgs && typeof selectedArgs === "object" ? selectedArgs : {}),
  };

  const execRes = await executeTool({
    uid,
    decoded,
    toolName: data.toolName,
    args: mergedArgs,
    idempotencyKey: `confirm_${actionId}`,
    sessionId,
  });

  await ref.update({
    status: execRes.status === "completed" ? "confirmed" : execRes.status,
    completedAt: serverTs(),
  });

  return execRes;
}

async function cancelPendingAction(uid, { sessionId, actionId }) {
  if (!isSafeId(sessionId) || !isSafeId(actionId)) {
    throw Object.assign(new Error("Valid sessionId and actionId are required."), { statusCode: 400 });
  }
  const ref = userRoot(uid)
    .collection("jarvisSessions")
    .doc(sessionId)
    .collection("pendingActions")
    .doc(actionId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw Object.assign(new Error("Pending action not found."), { statusCode: 404 });
  }
  await ref.update({ status: "cancelled", completedAt: serverTs() });
  return { ok: true, status: "cancelled", actionId };
}

module.exports = {
  TOOL_DEFINITIONS,
  getToolDeclarations,
  getToolDefinition,
  executeTool,
  recordJarvisActivity,
  createPendingAction,
  confirmPendingAction,
  cancelPendingAction,
};
