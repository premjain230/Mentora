const {
  userRoot,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  cleanStringArray,
  toIso,
  newId,
  recordActivity,
  checkAndIncrementChat,
  firestore,
} = require("./common");
const { isQuotaError, withTimeout } = require("../_shared");
const {
  listWorkspaceChatsFromSupabase,
  getWorkspaceChatFromSupabase,
  upsertWorkspaceChatToSupabase,
  insertWorkspaceMessageToSupabase,
} = require("../_supabase");
const { selectGeminiModelForQuery } = require("../_ai");
const {
  reserveCredits,
  settleCredits,
  releaseCreditReservation,
  estimateTokensFromText,
} = require("../_credits");
const {
  GENERAL_CHAT_SYSTEM_PROMPT,
  aiComplete,
  aiStream,
  geminiChunkToOpenAiSse,
  openAiSseDone,
  logAiEvent,
  generateRequestId,
  resolveGeminiModel,
} = require("./ai-service");
const { decideSearchStrategy, runWebResearch } = require("../_web-research");
const { getOrganizationContextForQuery } = require("../_org-knowledge");
const { serializeResource, upsertLibraryLink } = require("./library");
const {
  analyzeAndOptimizePrompt,
  buildAdaptiveAnswerSystemPrompt,
  reviewDraftAnswer,
  VALID_LEVELS,
} = require("./prompt-engine");
const { buildStudyModeBlock } = require("../ai/study-mode");
const { resolveOptimalTemperature } = require("../response-intelligence");
const {
  createAndGeneratePlanForChat,
  summarizePlanStateForAI,
  applyChatPlanMutation,
} = require("./planning");
const { createSkillStudioForUser } = require("./studio");
const { buildUserProfileContext } = require("./profile");
const { tokenize, scoreOverlap } = require("./retrieval");
const { recordQualifyingActivity } = require("./streaks");
const {
  buildShortTermMemory,
  retrieveRelevantMemories,
  extractAndStoreMemories,
} = require("../ai-learning/memory-engine");
const { assemblePersonalContext } = require("../jarvis/context-assembler");
const { recordAiInteraction } = require("../ai-learning/telemetry");
const { getActiveRuntimeConfig } = require("../ai-learning/learning-engine");
const { callFineTunedModelOverride } = require("../ai-learning/training-pipeline");

const VALID_MODES = new Set(["general", "brainstorm", "writing", "analysis", "research"]);

function serializeChat(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    title: d.title || "New Chat",
    mode: VALID_MODES.has(d.mode) ? d.mode : "general",
    pinned: d.pinned === true,
    archived: d.archived === true,
    attachedResourceIds: Array.isArray(d.attachedResourceIds) ? d.attachedResourceIds : [],
    messageCount: Number(d.messageCount) || 0,
    convertedToResearchId: d.convertedToResearchId || null,
    convertedToPlanId: d.convertedToPlanId || null,
    linkedPlanId: d.linkedPlanId || null,
    linkedStudioId: d.linkedStudioId || null,
    projectMemory: d.projectMemory || null,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeMessage(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    uid: d.uid,
    role: d.role === "user" ? "user" : "assistant",
    content: d.content || "",
    attachments: Array.isArray(d.attachments) ? d.attachments : [],
    webSources: Array.isArray(d.webSources) ? d.webSources : [],
    optimizedApproach: d.optimizedApproach || null,
    artifacts: Array.isArray(d.artifacts) ? d.artifacts : [],
    provider: d.provider || null,
    model: d.model || null,
    createdAt: toIso(d.createdAt),
  };
}

function titleFromQuestion(text) {
  const clean = clipInline(text, 120)
    .replace(/^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?/i, "")
    .replace(/^(?:help\s+me\s+(?:with\s+)?|explain\s+(?:to\s+me\s+)?|tell\s+me\s+(?:about\s+)?|what\s+(?:is|are)\s+|how\s+(?:do\s+i|to|does)\s+)/i, "")
    .replace(/[?!.]+$/, "")
    .trim();
  if (!clean) return "New Chat";
  const titled = clean.charAt(0).toUpperCase() + clean.slice(1);
  if (titled.length <= 48) return titled;
  const cut = titled.slice(0, 44);
  const space = cut.lastIndexOf(" ");
  return space > 14 ? `${cut.slice(0, space)}…` : `${cut}…`;
}

/**
 * Generates a concise 2-6 word AI chat title based on the user's question
 * (and optional assistant reply), falling back cleanly to `titleFromQuestion`.
 */
async function generateAiChatTitle({ question, answer = "", mode = "general" } = {}) {
  const fallback = titleFromQuestion(question);
  const cleanQ = clipInline(question, 300);
  if (!cleanQ || cleanQ.length < 4) return fallback;

  try {
    const raw = await aiComplete({
      messages: [
        {
          role: "system",
          content:
            "Generate a concise, clear 2 to 6 word title summarizing the user's chat topic. Return ONLY the plain title text with no quotes, no prefix, and no trailing punctuation.",
        },
        {
          role: "user",
          content: `Mode: ${mode}\nUser question: ${cleanQ}${answer ? `\nAssistant summary: ${clipInline(answer, 220)}` : ""}`,
        },
      ],
      model: "llama-3.1-8b-instant",
      temperature: 0.25,
      maxTokens: 24,
      timeoutMs: 3500,
      apiRoute: "/api/workspace/chat:title",
    });

    const cleaned = clipInline(
      String(raw || "")
        .replace(/^title\s*:\s*/i, "")
        .replace(/^["'`*#]+|["'`*#]+$/g, "")
        .replace(/[.!?]+$/, ""),
      64
    );
    if (cleaned && cleaned.length >= 3 && !/^(new chat|untitled)$/i.test(cleaned)) {
      return cleaned;
    }
  } catch {
    // Non-fatal: fall back to cleaned question title
  }
  return fallback;
}

async function handleChatGet(req, res, decoded) {
  const uid = decoded.uid;
  const col = userRoot(uid).collection("workspaceChats");
  const id = req.query?.id ? String(req.query.id).trim() : "";

  if (id) {
    if (!isSafeId(id)) return res.status(400).json({ error: "Invalid chat id." });
    try {
      const chatRef = col.doc(id);
      const chatSnap = await withTimeout(chatRef.get(), 6000);
      if (!chatSnap.exists) {
        const sbData = await getWorkspaceChatFromSupabase(uid, id, Number(req.query?.limit) || 60);
        if (sbData) return res.status(200).json({ ...sbData, source: "supabase" });
        return res.status(404).json({ error: "Conversation not found." });
      }

      const limitNum = Math.min(100, Math.max(10, Number(req.query?.limit) || 60));
      const msgsSnap = await withTimeout(
        chatRef
          .collection("messages")
          .orderBy("createdAt", "desc")
          .limit(limitNum)
          .get(),
        6000
      );

      const messages = msgsSnap.docs.reverse().map(serializeMessage);
      return res.status(200).json({ chat: serializeChat(chatSnap), messages });
    } catch (err) {
      if (isQuotaError(err)) {
        const sbData = await getWorkspaceChatFromSupabase(uid, id, Number(req.query?.limit) || 60);
        if (sbData) return res.status(200).json({ ...sbData, degraded: true, source: "supabase" });
        return res.status(200).json({ chat: null, messages: [], degraded: true, reason: "firestore_quota" });
      }
      throw err;
    }
  }

  const limitNum = Math.min(60, Math.max(1, Number(req.query?.limit) || 40));
  try {
    const snap = await withTimeout(col.orderBy("updatedAt", "desc").limit(limitNum).get(), 6000);
    const chats = snap.docs.map(serializeChat).filter((c) => !c.archived);
    return res.status(200).json({ chats });
  } catch (err) {
    if (isQuotaError(err)) {
      const sbChats = await listWorkspaceChatsFromSupabase(uid, limitNum);
      if (sbChats) return res.status(200).json({ chats: sbChats, degraded: true, source: "supabase" });
      return res.status(200).json({ chats: [], degraded: true, reason: "firestore_quota" });
    }
    throw err;
  }
}

async function handleChatPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const action = clipInline(body?.action, 40);
  const col = userRoot(uid).collection("workspaceChats");

  if (action === "create_chat") {
    const id = newId("wchat");
    const title = clipInline(body.title || "New Chat", 200) || "New Chat";
    const mode = VALID_MODES.has(body.mode) ? body.mode : "general";
    const voiceMode = body.voiceMode === true;
    await col.doc(id).set({
      id,
      uid,
      title,
      mode,
      pinned: false,
      archived: false,
      attachedResourceIds: [],
      messageCount: 0,
      convertedToResearchId: null,
      convertedToPlanId: null,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });
    return res.status(201).json({ chat: serializeChat(await col.doc(id).get()) });
  }

  if (action === "rename_chat") {
    const chatId = String(body.chatId || "").trim();
    const title = clipInline(body.title, 200);
    if (!isSafeId(chatId) || !title) {
      return res.status(400).json({ error: "Valid chatId and title are required." });
    }
    const ref = col.doc(chatId);
    if (!(await ref.get()).exists) return res.status(404).json({ error: "Conversation not found." });
    await ref.update({ title, updatedAt: serverTs() });
    return res.status(200).json({ chat: serializeChat(await ref.get()) });
  }

  if (action === "pin_chat") {
    const chatId = String(body.chatId || "").trim();
    if (!isSafeId(chatId)) return res.status(400).json({ error: "Invalid chatId." });
    const ref = col.doc(chatId);
    if (!(await ref.get()).exists) return res.status(404).json({ error: "Conversation not found." });
    await ref.update({ pinned: Boolean(body.pinned), updatedAt: serverTs() });
    return res.status(200).json({ chat: serializeChat(await ref.get()) });
  }

  if (action === "delete_chat") {
    const chatId = String(body.chatId || "").trim();
    if (!isSafeId(chatId)) return res.status(400).json({ error: "Invalid chatId." });
    const ref = col.doc(chatId);
    if (!(await ref.get()).exists) return res.status(404).json({ error: "Conversation not found." });
    await firestore().recursiveDelete(ref);
    return res.status(200).json({ ok: true, deleted: chatId });
  }

  if (action === "convert_to_research" || action === "convert_to_plan") {
    const chatId = String(body.chatId || "").trim();
    if (!isSafeId(chatId)) return res.status(400).json({ error: "Invalid chatId." });
    const chatRef = col.doc(chatId);
    const chatSnap = await chatRef.get();
    if (!chatSnap.exists) return res.status(404).json({ error: "Conversation not found." });
    const chat = serializeChat(chatSnap);

    const msgsSnap = await chatRef.collection("messages").orderBy("createdAt", "asc").limit(30).get();
    const transcript = msgsSnap.docs
      .map((d) => {
        const m = d.data();
        return `${String(m.role || "user").toUpperCase()}: ${m.content || ""}`;
      })
      .join("\n\n")
      .slice(0, 12000);

    const summaryPrompt =
      action === "convert_to_research"
        ? `Extract a clean research project brief from this chat transcript:\n\n${transcript}\n\nReturn strict JSON: { "name": "...", "objective": "...", "overview": "...", "description": "...", "projectInstructions": "...", "initialNote": "..." }`
        : `Extract a structured plan brief from this chat transcript:\n\n${transcript}\n\nReturn strict JSON: { "name": "...", "objective": "...", "overview": "...", "description": "...", "planType": "roadmap | goal_plan | schedule | project_plan | strategy | task_plan", "category": "personal | business | education | professional | other", "projectInstructions": "..." }`;

    let extracted = {};
    try {
      extracted = (await aiComplete({
        messages: [
          { role: "system", content: "Extract structured JSON project briefs accurately." },
          { role: "user", content: summaryPrompt },
        ],
        json: true,
        temperature: 0.25,
        maxTokens: 1200,
        apiRoute: `/api/workspace/chat:${action}`,
      })) || {};
    } catch {
      extracted = {};
    }

    if (action === "convert_to_research") {
      const { handleResearchPost } = require("./research");
      let createdRes = null;
      const captureRes = {
        status(code) {
          this._code = code;
          return this;
        },
        json(data) {
          createdRes = data;
          return data;
        },
      };
      await handleResearchPost(req, captureRes, decoded, {
        action: "create_project",
        name: clipInline(extracted.name || chat.title || "Research from Chat", 200),
        objective: clip(extracted.objective || `Explore and verify insights from "${chat.title}"`, 1000),
        overview: clip(extracted.overview || "Converted from General AI Chat.", 1000),
        description: clip(extracted.description || transcript.slice(0, 2000), 4000),
        projectInstructions: clip(extracted.projectInstructions || "", 2000),
        initialNote: {
          title: `Chat Context — ${chat.title}`,
          content: clip(extracted.initialNote || transcript, 25000),
        },
      });
      if (createdRes?.project?.id) {
        await chatRef.update({ convertedToResearchId: createdRes.project.id, updatedAt: serverTs() });
        return res.status(201).json({ project: createdRes.project });
      }
      return res.status(500).json({ error: "Could not convert chat to research project." });
    } else {
      const { handlePlanningPost } = require("./planning");
      let createdPlan = null;
      const captureRes = {
        status(code) {
          this._code = code;
          return this;
        },
        json(data) {
          createdPlan = data;
          return data;
        },
      };
      await handlePlanningPost(req, captureRes, decoded, {
        action: "create_plan",
        name: clipInline(extracted.name || chat.title || "Plan from Chat", 200),
        objective: clip(extracted.objective || `Execute goals discussed in "${chat.title}"`, 1000),
        overview: clip(extracted.overview || "Converted from General AI Chat.", 1000),
        description: clip(extracted.description || transcript.slice(0, 2000), 4000),
        planType: extracted.planType || "roadmap",
        category: extracted.category || "personal",
        projectInstructions: clip(extracted.projectInstructions || "", 2000),
      });
      if (createdPlan?.plan?.id) {
        await chatRef.update({ convertedToPlanId: createdPlan.plan.id, updatedAt: serverTs() });
        return res.status(201).json({ plan: createdPlan.plan });
      }
      return res.status(500).json({ error: "Could not convert chat to planning project." });
    }
  }

  if (action === "send_stream" || action === "send") {
    const question = clip(body.question, 16000);
    if (!question) return res.status(400).json({ error: "Message cannot be empty." });

    // Enforce existing daily free-plan / Pro entitlement gate ONCE.
    // On Firestore quota/timeout errors, degrade gracefully so AI Chat keeps responding
    // instead of returning 503 Usage service temporarily unavailable.
    let gate;
    let degradedFirestore = false;
    try {
      gate = await withTimeout(checkAndIncrementChat(uid, decoded), 5000);
    } catch (err) {
      if (isQuotaError(err)) {
        console.warn("[workspace:chat] gate degraded due to Firestore quota/timeout:", err?.code || err?.message);
        degradedFirestore = true;
        gate = { allowed: true, plan: "free", degraded: true };
      } else {
        console.error("[workspace:chat] gate failed:", err?.message || err);
        return res.status(503).json({ error: "Usage service temporarily unavailable. Please retry." });
      }
    }
    if (!gate.allowed) {
      return res.status(gate.status || 429).json({
        error: {
          message: gate.error,
          code: "limit_reached",
          used: gate.used,
          limit: gate.limit === Infinity ? null : gate.limit,
          plan: gate.plan,
        },
      });
    }

    const chatCreditReqId = `wchat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const reservation = degradedFirestore
      ? { allowed: true, reserveFailed: true, degraded: true }
      : await withTimeout(
          reserveCredits(uid, decoded, {
            estimatedTokens: Math.max(1500, estimateTokensFromText(question) + 1200),
            requestId: chatCreditReqId,
            source: "workspace-chat",
          }),
          5000
        ).catch((err) => {
          console.error("[workspace-chat] credit reserve failed:", err?.message || err);
          if (isQuotaError(err)) degradedFirestore = true;
          return { allowed: true, reserveFailed: true };
        });
    if (!reservation.allowed) {
      return res.status(reservation.status || 429).json({
        error: {
          message: reservation.error || "Insufficient credits.",
          code: "insufficient_credits",
          plan: reservation.plan,
        },
      });
    }
    let creditFinalized = false;
    const settleChatCreditsOnce = async ({ actualTokens, source = "workspace-chat" }) => {
      if (creditFinalized || reservation.reserveFailed) return;
      creditFinalized = true;
      await withTimeout(
        settleCredits(uid, decoded, {
          requestId: chatCreditReqId,
          actualTokens: Math.max(1, Math.round(Number(actualTokens) || 0)),
          source,
        }),
        3000
      ).catch((err) => {
        console.error("[workspace-chat] credit settle failed:", err?.message || err);
      });
    };
    const releaseChatCreditsOnce = async (reason = "request_failed") => {
      if (creditFinalized || reservation.reserveFailed) return;
      creditFinalized = true;
      await withTimeout(releaseCreditReservation(uid, chatCreditReqId, reason), 3000).catch(() => {});
    };
    if (res && typeof res.on === "function") {
      res.on("finish", () => {
        if (creditFinalized || reservation.reserveFailed) return;
        if (res.statusCode >= 200 && res.statusCode < 400) {
          void settleChatCreditsOnce({
            actualTokens: Math.max(500, estimateTokensFromText(question) + 900),
            source: "workspace-chat",
          });
        } else {
          void releaseChatCreditsOnce(`http_${res.statusCode}`);
        }
      });
    }

    const mode = VALID_MODES.has(body.mode) ? body.mode : "general";
    const studyMode = body.studyMode === true;
    const voiceMode = body.voiceMode === true;
    const useWebSearch =
      mode === "research" && body.useWebSearch !== false
        ? true
        : body.useWebSearch === true
        ? true
        : body.useWebSearch === false
        ? false
        : "auto";
    const attachedIds = cleanStringArray(body.attachedResourceIds, { maxItems: 6, maxLen: 120 });
    const requestId = generateRequestId();
    const isStreamAction = action !== "send";

    const searchDecision = decideSearchStrategy({
      question,
      mode: studyMode && mode === "general" ? "study" : mode,
      useWebSearch,
      hasAttachments: attachedIds.length > 0,
    });

    let streamStarted = false;
    const ensureStreamHeaders = () => {
      if (isStreamAction && !streamStarted) {
        streamStarted = true;
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
      }
    };
    const emitStreamStatus = (stage, detail) => {
      if (!isStreamAction) return;
      ensureStreamHeaders();
      res.write(`data: ${JSON.stringify({ event: "status", stage, detail })}\n\n`);
    };

    let chatId = isSafeId(body.chatId) ? body.chatId : null;
    let chatRef = chatId ? col.doc(chatId) : null;
    let existingChatData = null;
    if (chatRef && !degradedFirestore) {
      try {
        const existingSnap = await withTimeout(chatRef.get(), 5000);
        if (!existingSnap.exists) chatRef = null;
        else existingChatData = existingSnap.data();
      } catch (err) {
        if (isQuotaError(err)) {
          degradedFirestore = true;
          const sbChat = await getWorkspaceChatFromSupabase(uid, chatId, 14);
          if (sbChat?.chat) existingChatData = sbChat.chat;
        } else {
          throw err;
        }
      }
    }

    if (!chatRef) {
      chatId = newId("wchat");
      chatRef = col.doc(chatId);
    }
    if (!existingChatData) {
      const newChatPayload = {
        id: chatId,
        uid,
        title: titleFromQuestion(question),
        mode,
        pinned: false,
        archived: false,
        attachedResourceIds: attachedIds,
        messageCount: 0,
        convertedToResearchId: null,
        convertedToPlanId: null,
        linkedPlanId: null,
        linkedStudioId: null,
      };
      if (!degradedFirestore) {
        try {
          await withTimeout(
            chatRef.set({ ...newChatPayload, createdAt: serverTs(), updatedAt: serverTs() }),
            5000
          );
        } catch (err) {
          if (isQuotaError(err)) {
            degradedFirestore = true;
          } else {
            throw err;
          }
        }
      }
      if (degradedFirestore) {
        void upsertWorkspaceChatToSupabase(newChatPayload);
      }
    }

    const linkedPlanId = existingChatData?.linkedPlanId || existingChatData?.convertedToPlanId || null;
    const linkedStudioId = existingChatData?.linkedStudioId || null;
    const shouldGenerateAiTitle =
      !existingChatData ||
      existingChatData.messageCount === 0 ||
      !existingChatData.title ||
      existingChatData.title === "New Chat";

    // Firestore can be in quota exhaustion where raw SDK reads retry for 45s+.
    // Every context read must settle quickly and fall back to empties / Supabase so
    // the request never hits the 45s router timeout and never returns 503.
    const safeRead = (makePromise, fallback, ms = 2000) => {
      if (degradedFirestore) return Promise.resolve(fallback);
      try {
        return withTimeout(Promise.resolve(makePromise()), ms).catch((err) => {
          if (isQuotaError(err)) degradedFirestore = true;
          return fallback;
        });
      } catch {
        return Promise.resolve(fallback);
      }
    };

    // Load recent history + memory + attached library resources + intelligent web research + live linked plan/studio + cross-workspace knowledge
    const [msgsSnap, memorySnap, webRes, attachedDocs, activePlanSummary, studioSnap, learningProfSnap, recentLibSnap, recentResSnap, userProfileContext] = await Promise.all([
      degradedFirestore
        ? getWorkspaceChatFromSupabase(uid, chatId, 14)
            .then((sb) => ({ docs: (sb?.messages || []).slice().reverse().map((m) => ({ id: m.id, data: () => m })) }))
            .catch(() => ({ docs: [] }))
        : withTimeout(chatRef.collection("messages").orderBy("createdAt", "desc").limit(14).get(), 5000).catch((err) => {
            if (isQuotaError(err)) degradedFirestore = true;
            return { docs: [] };
          }),
      safeRead(() => userRoot(uid).collection("learning").doc("memory").get(), null),
      searchDecision.strategy !== "direct"
        ? runWebResearch({
            question,
            strategy: searchDecision.strategy,
            urls: searchDecision.urls,
            count: 5,
            readPages: true,
            onProgress: ({ stage, detail }) => emitStreamStatus(stage, detail),
          }).catch((err) => {
            logAiEvent("warn", "WORKSPACE_CHAT_WEB_RESEARCH_ERR", {
              requestId,
              strategy: searchDecision.strategy,
              error: String(err?.message || err).slice(0, 140),
            });
            return {
              sources: [],
              contextBlock:
                "WEB SEARCH ERROR: Live web search encountered a temporary error. Inform the user honestly that live search could not complete and do NOT invent sources.",
              failedUrls: [],
              searchError: true,
            };
          })
        : Promise.resolve({ sources: [], contextBlock: "", failedUrls: [] }),
      Promise.all(
        attachedIds.map((rid) =>
          safeRead(
            () =>
              userRoot(uid)
                .collection("libraryResources")
                .doc(rid)
                .get()
                .then((s) => (s.exists ? serializeResource(s, true) : null)),
            null
          )
        )
      ),
      linkedPlanId ? safeRead(() => summarizePlanStateForAI(uid, linkedPlanId), null) : Promise.resolve(null),
      linkedStudioId
        ? safeRead(() => userRoot(uid).collection("skillStudios").doc(linkedStudioId).get(), null)
        : Promise.resolve(null),
      safeRead(() => userRoot(uid).collection("learningProfile").doc("state").get(), null),
      safeRead(() => userRoot(uid).collection("libraryResources").orderBy("updatedAt", "desc").limit(12).get(), { docs: [] }),
      safeRead(() => userRoot(uid).collection("researchProjects").orderBy("updatedAt", "desc").limit(6).get(), { docs: [] }),
      safeRead(() => buildUserProfileContext(uid), ""),
    ]);

    const userLevel = VALID_LEVELS.has(body.userLevel)
      ? body.userLevel
      : VALID_LEVELS.has(learningProfSnap?.data()?.preferredLevel)
      ? learningProfSnap.data().preferredLevel
      : "beginner";

    const activeStudioSummary = studioSnap?.exists
      ? (() => {
          const s = studioSnap.data();
          return `Skill: ${s.skillName} (${s.archetype}, ${s.level}, ${s.masteryPct || 0}% mastery)\nGoal: ${s.goal || ""}\nActive Challenge: ${s.activeChallenge?.title || "None"}`;
        })()
      : null;

    const learningProfileSummary = learningProfSnap?.exists
      ? (() => {
          const skills = learningProfSnap.data()?.skills || {};
          const entries = Object.values(skills).slice(0, 6);
          return entries.length
            ? entries.map((sk) => `- ${sk.skillName} (${sk.level}, ${sk.masteryPct || 0}%)`).join("\n")
            : null;
        })()
      : null;

    const projMem = existingChatData?.projectMemory;
    const projectMemorySummary = projMem
      ? [
          projMem.goal ? `Goal: ${projMem.goal}` : "",
          Array.isArray(projMem.decisions) && projMem.decisions.length
            ? `Key Decisions: ${projMem.decisions.slice(0, 5).join("; ")}`
            : "",
          Array.isArray(projMem.completedWork) && projMem.completedWork.length
            ? `Completed: ${projMem.completedWork.slice(0, 5).join("; ")}`
            : "",
          Array.isArray(projMem.openIssues) && projMem.openIssues.length
            ? `Open Issues: ${projMem.openIssues.slice(0, 4).join("; ")}`
            : "",
        ]
          .filter(Boolean)
          .join("\n")
      : null;

    // Cross-Workspace Context: score user's Library & Research against current question (strictly owner-scoped)
    const qTokens = tokenize(question);
    const crossItems = [];
    if (qTokens.length >= 2) {
      for (const docSnap of recentLibSnap.docs || []) {
        const d = docSnap.data();
        if (d.archived || attachedIds.includes(d.id)) continue;
        const sc = scoreOverlap(qTokens, `${d.title || ""} ${d.summary || ""} ${(d.tags || []).join(" ")}`, 0.2, 0);
        if (sc >= 3.5) {
          crossItems.push({ score: sc, text: `[Library: ${d.title}] ${clipInline(d.summary || d.textContent, 300)}` });
        }
      }
      for (const docSnap of recentResSnap.docs || []) {
        const d = docSnap.data();
        if (d.status === "archived") continue;
        const sc = scoreOverlap(qTokens, `${d.name || ""} ${d.objective || ""} ${d.overview || ""}`, 0.2, 0);
        if (sc >= 3.5) {
          crossItems.push({ score: sc, text: `[Research Project: ${d.name}] ${clipInline(d.objective || d.overview, 260)}` });
        }
      }
    }
    crossItems.sort((a, b) => b.score - a.score);
    const crossWorkspaceSummary = crossItems.slice(0, 2).map((x) => x.text).join("\n");

    const history = msgsSnap.docs
      .reverse()
      .map((d) => ({ role: d.data().role, content: d.data().content }));

    const reqStartMs = Date.now();
    const runtimeConfig = await safeRead(
      () => getActiveRuntimeConfig(),
      { version: 1, promptDirectives: [], memoryRetrieval: {} }
    );
    const shortTermMem = buildShortTermMemory({
      messages: history,
      projectMemory: projMem,
      activeTask: question,
    });
    const [retrievedMem, personalCtx] = await Promise.all([
      safeRead(
        () =>
          retrieveRelevantMemories({
            uid,
            query: question,
            workspace: "chat",
            history,
            maxTotal: runtimeConfig.memoryRetrieval?.maxTotal || 8,
            minScore: runtimeConfig.memoryRetrieval?.minScore || 2.2,
            maxCharBudget: runtimeConfig.memoryRetrieval?.maxCharBudget || 2400,
          }),
        { items: [], formatted: "", stats: { retrieved: 0 } }
      ),
      safeRead(
        () =>
          assemblePersonalContext(uid, {
            query: question,
            workspace: "chat",
            maxPerCategory: 3,
          }),
        { promptBlock: "" }
      ),
    ]);

    const legacyMemories = Array.isArray(memorySnap?.data()?.items) && !retrievedMem.formatted
      ? memorySnap
          .data()
          .items.slice(0, 6)
          .map((m) => `- ${clipInline(m.text, 240)}`)
          .join("\n")
      : "";
    const memories = [
      shortTermMem.formatted,
      retrievedMem.formatted || legacyMemories,
      personalCtx?.promptBlock || "",
    ]
      .filter(Boolean)
      .join("\n");

    const validAttachments = attachedDocs.filter(Boolean);
    const attachmentContext = validAttachments
      .map(
        (docItem, i) =>
          `[Doc ${i + 1}: ${docItem.title} (${docItem.resourceType})]\n${clip(
            docItem.textContent || docItem.summary,
            5000
          )}`
      )
      .join("\n\n");

    const webSources = (webRes?.sources || []).slice(0, 8);
    const webContext = webRes?.contextBlock || "";
    const orgContext = getOrganizationContextForQuery(question, history);

    // ── INTELLIGENT PROMPT ENGINEERING ENGINE ────────────────────────────────
    const analysis = voiceMode
      ? {
          intent: "question",
          confidence: 1,
          answerFormat: "conversational",
          needsClarification: false,
          clarifyingQuestions: [],
          shouldCreatePlan: false,
          planBrief: null,
          shouldLaunchStudio: false,
          studioBrief: null,
          suggestedAction: null,
          understoodGoal: clipInline(question, 160),
          strategySummary: ["Concise spoken-friendly voice reply."],
          optimizedDirective: "Reply naturally in 1 to 3 concise sentences unless deep detail is explicitly requested.",
          contextUsed: webSources.length > 0 ? ["Live web research"] : [],
        }
      : await analyzeAndOptimizePrompt({
      question,
      history,
      mode,
      userLevel,
      activePlanSummary,
      activeStudioSummary,
      projectMemorySummary,
      crossWorkspaceSummary,
      learningProfileSummary,
      searchStrategy: searchDecision.strategy,
      webSourceCount: webSources.length,
      hasOrgContext: Boolean(orgContext),
    });

    // Execute embedded workspace actions (Plan Create, Plan Update, or Skill Studio) if triggered
    const artifacts = [];
    const outcomeLogs = [];
    let newLinkedPlanId = linkedPlanId;
    let newLinkedStudioId = linkedStudioId;
    let refreshedPlanSummary = activePlanSummary;

    if (!voiceMode && analysis.shouldCreatePlan && analysis.planBrief) {
      try {
        const transcript = [...history.slice(-6), { role: "user", content: question }]
          .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
          .join("\n");
        const createdFull = await createAndGeneratePlanForChat(uid, decoded, analysis.planBrief, transcript);
        if (createdFull?.plan?.id) {
          newLinkedPlanId = createdFull.plan.id;
          artifacts.push({
            type: "plan_workspace",
            planId: createdFull.plan.id,
            title: createdFull.plan.name,
            planType: createdFull.plan.planType,
          });
          outcomeLogs.push(`PLAN_CREATED: Successfully created interactive plan "${createdFull.plan.name}" (id: ${createdFull.plan.id}).`);
        } else {
          outcomeLogs.push("PLAN_CREATE_FAILED: Could not persist the new plan.");
        }
      } catch (planErr) {
        logAiEvent("warn", "CHAT_EMBEDDED_PLAN_ERR", { error: String(planErr?.message || planErr).slice(0, 120) });
        outcomeLogs.push("PLAN_CREATE_FAILED: Plan generation encountered an error.");
      }
    } else if (!voiceMode && analysis.intent === "plan_update" && linkedPlanId) {
      const mutRes = await applyChatPlanMutation(uid, linkedPlanId, question);
      if (mutRes.ok) {
        refreshedPlanSummary = await summarizePlanStateForAI(uid, linkedPlanId).catch(() => activePlanSummary);
        artifacts.push({ type: "plan_workspace", planId: linkedPlanId });
        outcomeLogs.push(`PLAN_UPDATED: ${mutRes.summary}`);
      } else {
        artifacts.push({ type: "plan_workspace", planId: linkedPlanId });
        outcomeLogs.push(`PLAN_UPDATE_FAILED: ${mutRes.error || "Could not apply update."}`);
      }
    }

    if (!voiceMode && analysis.shouldLaunchStudio && analysis.studioBrief) {
      try {
        const studio = await createSkillStudioForUser(uid, analysis.studioBrief, chatId);
        if (studio?.id) {
          newLinkedStudioId = studio.id;
          artifacts.push({
            type: "skill_studio",
            studioId: studio.id,
            skillName: studio.skillName,
            archetype: studio.archetype,
            runtime: studio.runtime,
          });
          outcomeLogs.push(`STUDIO_CREATED: Launched ${studio.skillName} Studio (${studio.archetype}, id: ${studio.id}).`);
        } else {
          outcomeLogs.push("STUDIO_CREATE_FAILED: Could not initialize Skill Studio.");
        }
      } catch (studioErr) {
        logAiEvent("warn", "CHAT_EMBEDDED_STUDIO_ERR", { error: String(studioErr?.message || studioErr).slice(0, 120) });
        outcomeLogs.push("STUDIO_CREATE_FAILED: Studio creation encountered an error.");
      }
    } else if ((analysis.intent === "studio_assist" || analysis.intent === "continuing" || analysis.intent === "practicing") && linkedStudioId) {
      artifacts.push({
        type: "skill_studio",
        studioId: linkedStudioId,
      });
    }

    const optimizedApproach = {
      intent: analysis.intent,
      confidence: analysis.confidence,
      answerFormat: analysis.answerFormat,
      understoodGoal: analysis.understoodGoal,
      strategySummary: analysis.strategySummary,
      contextUsed: analysis.contextUsed,
      suggestedAction: analysis.suggestedAction || null,
    };

    const modeDirective = {
      general: "Mode: General Workspace Assistant — balanced clarity and depth.",
      brainstorm: "Mode: Brainstorming — explore diverse, creative, structured angles and actionable possibilities.",
      writing: "Mode: Writing Assistance — crisp structure, strong prose, clear revisions or drafts.",
      analysis: "Mode: Document & Problem Analysis — analytical rigor, trade-offs, structured synthesis.",
    }[mode];

    const baseSystemContext = buildAdaptiveAnswerSystemPrompt({
      baseSystemPrompt: GENERAL_CHAT_SYSTEM_PROMPT,
      analysis,
      userLevel,
      userProfileContext,
      modeDirective,
      orgContext,
      memories,
      projectMemoryContext: projectMemorySummary,
      crossWorkspaceContext: crossWorkspaceSummary,
      attachmentContext,
      webContext,
      activePlanContext: refreshedPlanSummary,
      activeStudioContext: activeStudioSummary,
      actionOutcomes: outcomeLogs.join("\n"),
    });
    const directivesBlock =
      Array.isArray(runtimeConfig.promptDirectives) && runtimeConfig.promptDirectives.length
        ? `\n\nLEARNED QUALITY GUARDRAILS (v${runtimeConfig.version}):\n${runtimeConfig.promptDirectives.map((d) => `- ${d}`).join("\n")}`
        : "";
    const voiceBrevityBlock = voiceMode
      ? `\n\nVOICE SESSION BREVITY MODE:\n- Keep your reply concise, natural, and spoken-ready: typically 1 to 3 short sentences for normal questions.\n- Match depth to complexity only if the user explicitly asks a deep or multi-part question.\n- Avoid markdown tables, heavy formatting, or long bullet lists.`
      : "";
    const studyModeBlock = buildStudyModeBlock({
      active: studyMode,
      product: "chat",
      isVoiceTurn: voiceMode,
    });
    const systemContext = `${baseSystemContext}${studyModeBlock}${directivesBlock}${voiceBrevityBlock}`;

    const messages = [
      { role: "system", content: systemContext },
      ...history,
      { role: "user", content: question },
    ];

    // Save user message immediately (best-effort on Firestore quota exhaustion)
    const userMsgId = newId("wmsg");
    const userMsgPayload = {
      id: userMsgId,
      uid,
      role: "user",
      content: question,
      attachments: validAttachments.map((a) => ({
        resourceId: a.id,
        title: a.title,
        resourceType: a.resourceType,
      })),
      webSources: [],
    };
    if (!degradedFirestore) {
      try {
        await withTimeout(
          chatRef.collection("messages").doc(userMsgId).set({ ...userMsgPayload, createdAt: serverTs() }),
          5000
        );
      } catch (err) {
        if (isQuotaError(err)) {
          degradedFirestore = true;
        } else {
          throw err;
        }
      }
    }
    if (degradedFirestore) {
      void insertWorkspaceMessageToSupabase(chatId, { ...userMsgPayload, createdAt: new Date().toISOString() });
    }

    const ALLOWED_USER_CHAT_MODELS = new Set([
      "gemini-4-helium",
      "gemini-4-hydrogen",
      "gemini-3.8-flash",
      "nemotron-3.5-super-vl-120b-a12b",
      "openai/gpt-oss-120b",
    ]);
    const requestedUserModel =
      typeof body.model === "string" && ALLOWED_USER_CHAT_MODELS.has(body.model.trim())
        ? body.model.trim()
        : null;
    const requestedUserProvider =
      requestedUserModel === "nemotron-3.5-super-vl-120b-a12b"
        ? "nvidia"
        : requestedUserModel === "openai/gpt-oss-120b"
        ? "groq"
        : requestedUserModel && requestedUserModel.startsWith("gemini-")
        ? "gemini"
        : "auto";
    const selectedChatModel =
      requestedUserModel ||
      runtimeConfig.activeModelOverride?.modelId ||
      selectGeminiModelForQuery({
        question,
        mode,
        complexity:
          analysis.intent && analysis.intent !== "question"
            ? "deep"
            : analysis.answerFormat === "conversational"
            ? "normal"
            : undefined,
        hasWebResearch: webSources.length > 0,
        hasAttachments: validAttachments.length > 0,
        voiceMode,
      });

    const isBuildModeRequest = /SMART BUILD MODE ROUTING|CURATED 30-TEMPLATE LIBRARY|3D WEBSITE ENGINEERING RULES/i.test(
      String(question || "")
    );
    const effectiveMaxTokens = isBuildModeRequest ? 32768 : 3200;
    const optimalTemperature = resolveOptimalTemperature({
      format: analysis.answerFormat,
      mode,
      hasSources: webSources.length > 0,
      studyMode,
      buildWebsite: isBuildModeRequest,
    });

    if (action === "send") {
      const metaOut = {};
      let rawReply = null;
      if (runtimeConfig.activeModelOverride?.provider === "openai_compatible" && runtimeConfig.activeModelOverride?.modelId) {
        rawReply = await callFineTunedModelOverride({
          modelId: runtimeConfig.activeModelOverride.modelId,
          messages,
          temperature: optimalTemperature,
          maxTokens: effectiveMaxTokens,
          metaOut,
        });
      }
      if (!rawReply) {
        rawReply = await aiComplete({
          messages,
          model: selectedChatModel,
          provider: requestedUserProvider,
          allowFallback: true,
          temperature: optimalTemperature,
          maxTokens: effectiveMaxTokens,
          metaOut,
          requestId,
          apiRoute: "/api/workspace/chat:send",
        });
      }
      const replyText =
        analysis.answerFormat !== "conversational" && rawReply.length > 350
          ? await reviewDraftAnswer({
              question,
              draft: rawReply,
              answerFormat: analysis.answerFormat,
            })
          : rawReply;
      const aiMsgId = newId("wmsg");
      const aiMsgPayload = {
        id: aiMsgId,
        uid,
        role: "assistant",
        content: clip(replyText, 48000),
        attachments: [],
        webSources,
        optimizedApproach,
        artifacts,
        provider: metaOut.provider || null,
        model: metaOut.model || null,
      };
      if (!degradedFirestore) {
        await withTimeout(
          chatRef.collection("messages").doc(aiMsgId).set({ ...aiMsgPayload, createdAt: serverTs() }),
          5000
        ).catch((err) => {
          if (isQuotaError(err)) degradedFirestore = true;
        });
      }
      const aiTitle = shouldGenerateAiTitle
        ? await generateAiChatTitle({ question, answer: replyText, mode })
        : existingChatData?.title;

      if (!degradedFirestore) {
        await withTimeout(
          chatRef.update({
            ...(shouldGenerateAiTitle && aiTitle ? { title: aiTitle } : {}),
            mode,
            linkedPlanId: newLinkedPlanId || null,
            linkedStudioId: newLinkedStudioId || null,
            messageCount: history.length + 2,
            updatedAt: serverTs(),
          }),
          5000
        ).catch((err) => {
          if (isQuotaError(err)) degradedFirestore = true;
        });
      }
      if (degradedFirestore) {
        void upsertWorkspaceChatToSupabase({
          id: chatId,
          uid,
          title: aiTitle || existingChatData?.title || titleFromQuestion(question),
          mode,
          linkedPlanId: newLinkedPlanId || null,
          linkedStudioId: newLinkedStudioId || null,
          messageCount: history.length + 2,
        });
        void insertWorkspaceMessageToSupabase(chatId, { ...aiMsgPayload, createdAt: new Date().toISOString() });
      }
      recordAiInteraction({
        requestId,
        uid,
        capability: mode === "general" ? "general_chat" : `chat_${mode}`,
        workspace: "chat",
        intent: analysis.intent,
        provider: metaOut.provider || "gemini",
        model: metaOut.model || "gemini-4-hydrogen",
        fallbackTriggered: Boolean(metaOut.diagnostics?.fallbackTriggered),
        latencyMs: Date.now() - reqStartMs,
        prompt: question,
        response: replyText,
        usage: metaOut.usage || null,
        toolCalls: webSources.length ? ["web_search"] : [],
        webSourcesCount: webSources.length,
        memoriesUsedCount: retrievedMem.stats?.retrieved || 0,
        success: true,
        configVersion: runtimeConfig.version,
      }).catch(() => {});
      extractAndStoreMemories({ uid, question, answer: replyText, workspace: "chat", mode }).catch(() => {});
      return res.status(200).json({
        chatId,
        chatTitle: aiTitle,
        reply: replyText,
        webSources,
        optimizedApproach,
        artifacts,
        provider: metaOut.provider || null,
        model: metaOut.model || null,
      });
    }

    // Streaming SSE response
    let accumulated = "";
    const metaOut = {};
    const defaultModel =
      typeof resolveGeminiModel === "function" ? resolveGeminiModel() : "gemini-4-hydrogen";

    let metaSent = false;
    const ensureHeaders = () => {
      ensureStreamHeaders();
      if (!metaSent) {
        metaSent = true;
        res.write(
          `data: ${JSON.stringify({
            event: "meta",
            chatId,
            webSources,
            searchStrategy: searchDecision.strategy,
            optimizedApproach,
            artifacts,
          })}\n\n`
        );
      }
    };

    try {
      ensureHeaders();
      await aiStream({
        messages,
        model: selectedChatModel,
        provider: requestedUserProvider,
        allowFallback: true,
        temperature: optimalTemperature,
        maxTokens: effectiveMaxTokens,
        requestId,
        apiRoute: "/api/workspace/chat:stream",
        metaOut,
        onChunk: (chunkText) => {
          ensureHeaders();
          accumulated += chunkText;
          res.write(geminiChunkToOpenAiSse(chunkText, metaOut.model || defaultModel));
        },
        onProviderSwitch: ({ from, to, tokensStreamed, reason }) => {
          ensureHeaders();
          accumulated = "";
          res.write(
            `data: ${JSON.stringify({
              event: "provider_switch",
              provider: to,
              from,
              reset: true,
              tokensStreamed,
              reason,
            })}\n\n`
          );
        },
      });

      const finalContent = clip(accumulated, 48000);
      let aiTitle = existingChatData?.title || titleFromQuestion(question);
      if (finalContent.trim()) {
        if (shouldGenerateAiTitle) {
          aiTitle = await generateAiChatTitle({ question, answer: finalContent, mode });
        }
        const aiMsgId = newId("wmsg");
        const streamAiPayload = {
          id: aiMsgId,
          uid,
          role: "assistant",
          content: finalContent,
          attachments: [],
          webSources,
          optimizedApproach,
          artifacts,
          provider: metaOut?.diagnostics?.finalProvider || metaOut?.provider || null,
          model: metaOut?.model || null,
        };
        if (!degradedFirestore) {
          await withTimeout(
            chatRef.collection("messages").doc(aiMsgId).set({ ...streamAiPayload, createdAt: serverTs() }),
            5000
          ).catch((err) => {
            if (isQuotaError(err)) degradedFirestore = true;
          });
          if (!degradedFirestore) {
            await withTimeout(
              chatRef.update({
                ...(shouldGenerateAiTitle && aiTitle ? { title: aiTitle } : {}),
                mode,
                linkedPlanId: newLinkedPlanId || null,
                linkedStudioId: newLinkedStudioId || null,
                messageCount: history.length + 2,
                updatedAt: serverTs(),
              }),
              5000
            ).catch((err) => {
              if (isQuotaError(err)) degradedFirestore = true;
            });
          }
          if (!degradedFirestore) {
            await withTimeout(
              recordActivity(uid, {
                workspace: "chat",
                action: "chatted",
                entityId: chatId,
                entityTitle: aiTitle,
                summary: clipInline(question, 160),
                href: `/chat?id=${chatId}`,
              }),
              2500
            ).catch(() => {});
          }
        }
        if (degradedFirestore) {
          void upsertWorkspaceChatToSupabase({
            id: chatId,
            uid,
            title: aiTitle || titleFromQuestion(question),
            mode,
            linkedPlanId: newLinkedPlanId || null,
            linkedStudioId: newLinkedStudioId || null,
            messageCount: history.length + 2,
          });
          void insertWorkspaceMessageToSupabase(chatId, { ...streamAiPayload, createdAt: new Date().toISOString() });
        }
        recordAiInteraction({
          requestId,
          uid,
          capability: mode === "general" ? "general_chat" : `chat_${mode}`,
          workspace: "chat",
          intent: analysis.intent,
          provider: metaOut?.diagnostics?.finalProvider || metaOut?.provider || "gemini",
          model: metaOut?.model || defaultModel,
          fallbackTriggered: Boolean(metaOut?.diagnostics?.fallbackTriggered),
          latencyMs: Date.now() - reqStartMs,
          prompt: question,
          response: finalContent,
          usage: metaOut?.usage || null,
          toolCalls: webSources.length ? ["web_search"] : [],
          webSourcesCount: webSources.length,
          memoriesUsedCount: retrievedMem.stats?.retrieved || 0,
          success: true,
          configVersion: runtimeConfig.version,
        }).catch(() => {});
        extractAndStoreMemories({ uid, question, answer: finalContent, workspace: "chat", mode }).catch(() => {});
      }

      const usageObj = metaOut?.usage || null;
      const reportedTokens =
        Number(usageObj?.total_tokens || usageObj?.totalTokens || 0) ||
        (Number(usageObj?.prompt_tokens || usageObj?.promptTokenCount || 0) +
          Number(usageObj?.completion_tokens || usageObj?.candidatesTokenCount || 0));
      const actualTokensUsed =
        reportedTokens > 0
          ? reportedTokens
          : estimateTokensFromText(question) +
            estimateTokensFromText(finalContent) +
            estimateTokensFromText(typeof systemPrompt === "string" ? systemPrompt : "");
      const usedProvider = metaOut?.diagnostics?.finalProvider || metaOut?.provider || null;

      if (finalContent.trim()) {
        await settleChatCreditsOnce({
          actualTokens: actualTokensUsed,
          source: usedProvider ? `workspace-chat:${usedProvider}` : "workspace-chat",
        });
        await withTimeout(
          recordQualifyingActivity(uid, {
            type: "ai_chat",
            label: "AI Chat session",
            timeZone: body.timezone || body.timeZone || undefined,
          }),
          2500
        ).catch(() => {});
      }

      if (streamStarted) {
        res.write(
          `data: ${JSON.stringify({
            event: "meta",
            chatId,
            chatTitle: aiTitle,
            webSources,
            optimizedApproach,
            artifacts,
            provider: usedProvider,
            model: metaOut?.model || null,
          })}\n\n`
        );
        res.write(openAiSseDone(metaOut?.model || defaultModel));
        res.end();
        return;
      }

      await releaseChatCreditsOnce("empty_stream_output");
      return res.status(502).json({ error: "AI stream completed with no output." });
    } catch (err) {
      await releaseChatCreditsOnce(err?.failureCategory || "stream_error");
      logAiEvent("warn", "WORKSPACE_CHAT_STREAM_ERR", {
        requestId,
        error: String(err?.message || err).slice(0, 150),
      });
      if (streamStarted || res.headersSent) {
        try {
          res.write(
            `data: ${JSON.stringify({
              error: {
                message: err?.message || "Stream interrupted.",
                code: err?.failureCategory || "stream_interrupted",
              },
            })}\n\n`
          );
        } catch {}
        res.end();
        return;
      }
      return res.status(err?.statusCode || 502).json({
        error: {
          message: err?.message || "AI service temporarily unavailable.",
          code: err?.failureCategory || "upstream_error",
        },
      });
    }
  }

  if (action === "save_to_library") {
    const title = clipInline(body.title || "Saved AI Note", 200);
    const content = clip(body.content, 30000);
    if (!content) return res.status(400).json({ error: "Content is required." });
    const saved = await upsertLibraryLink(uid, {
      title,
      resourceType: clipInline(body.resourceType || "saved_reference", 32),
      textContent: content,
      tags: Array.isArray(body.tags) ? body.tags : ["chat"],
      folder: "Chat Insights",
      originWorkspace: "chat",
      originEntityId: isSafeId(body.chatId) ? body.chatId : null,
    });
    return res.status(201).json({ resourceId: saved.id, title: saved.title, resource: saved });
  }

  if (action === "update_project_memory") {
    const chatId = String(body.chatId || "").trim();
    if (!isSafeId(chatId)) return res.status(400).json({ error: "Invalid chatId." });
    const ref = col.doc(chatId);
    if (!(await ref.get()).exists) return res.status(404).json({ error: "Conversation not found." });
    const projectMemory = {
      goal: clip(body.goal || "", 400),
      decisions: cleanStringArray(body.decisions, { maxItems: 10, maxLen: 200 }),
      completedWork: cleanStringArray(body.completedWork, { maxItems: 10, maxLen: 200 }),
      openIssues: cleanStringArray(body.openIssues, { maxItems: 10, maxLen: 200 }),
      activeFiles: cleanStringArray(body.activeFiles, { maxItems: 10, maxLen: 120 }),
      updatedAt: new Date().toISOString(),
    };
    await ref.update({ projectMemory, updatedAt: serverTs() });
    return res.status(200).json({ chat: serializeChat(await ref.get()), projectMemory });
  }

  if (action === "set_learning_level") {
    const level = VALID_LEVELS.has(body.level) ? body.level : null;
    if (!level) return res.status(400).json({ error: "Valid level (beginner|intermediate|advanced) is required." });
    await userRoot(uid).collection("learningProfile").doc("state").set(
      { uid, preferredLevel: level, updatedAt: serverTs() },
      { merge: true }
    );
    return res.status(200).json({ preferredLevel: level });
  }

  if (action === "launch_suggested_action") {
    const chatId = String(body.chatId || "").trim();
    const type = String(body.type || "").trim();
    const payload = body.payload && typeof body.payload === "object" ? body.payload : {};
    if (!isSafeId(chatId)) return res.status(400).json({ error: "Invalid chatId." });
    const chatRef = col.doc(chatId);
    const chatSnap = await chatRef.get();
    if (!chatSnap.exists) return res.status(404).json({ error: "Conversation not found." });

    if (type === "launch_studio") {
      const studio = await createSkillStudioForUser(uid, payload, chatId);
      const artifact = {
        type: "skill_studio",
        studioId: studio.id,
        skillName: studio.skillName,
        archetype: studio.archetype,
        runtime: studio.runtime,
      };
      const aiMsgId = newId("wmsg");
      const msgDoc = {
        id: aiMsgId,
        uid,
        role: "assistant",
        content: `Launched your interactive **${studio.skillName} Studio** below.`,
        attachments: [],
        webSources: [],
        artifacts: [artifact],
        createdAt: serverTs(),
      };
      await chatRef.collection("messages").doc(aiMsgId).set(msgDoc);
      await chatRef.update({ linkedStudioId: studio.id, updatedAt: serverTs() });
      return res.status(201).json({ studio, artifact, message: serializeMessage(await chatRef.collection("messages").doc(aiMsgId).get()) });
    }

    if (type === "create_plan") {
      const createdFull = await createAndGeneratePlanForChat(uid, decoded, payload, "");
      if (!createdFull?.plan?.id) return res.status(500).json({ error: "Could not create plan." });
      const artifact = {
        type: "plan_workspace",
        planId: createdFull.plan.id,
        title: createdFull.plan.name,
        planType: createdFull.plan.planType,
      };
      const aiMsgId = newId("wmsg");
      await chatRef.collection("messages").doc(aiMsgId).set({
        id: aiMsgId,
        uid,
        role: "assistant",
        content: `Created your interactive **${createdFull.plan.name}** planning workspace below.`,
        attachments: [],
        webSources: [],
        artifacts: [artifact],
        createdAt: serverTs(),
      });
      await chatRef.update({ linkedPlanId: createdFull.plan.id, updatedAt: serverTs() });
      return res.status(201).json({ plan: createdFull.plan, artifact, message: serializeMessage(await chatRef.collection("messages").doc(aiMsgId).get()) });
    }

    return res.status(400).json({ error: "Unknown suggested action type." });
  }

  if (action === "generate_title") {
    const question = clip(body.question || "", 1000);
    const answer = clip(body.answer || "", 1000);
    if (!question) return res.status(400).json({ error: "Question is required." });
    const title = await generateAiChatTitle({ question, answer, mode: VALID_MODES.has(body.mode) ? body.mode : "general" });
    if (isSafeId(body.chatId)) {
      const ref = col.doc(String(body.chatId).trim());
      const snap = await ref.get().catch(() => null);
      if (snap?.exists) {
        await ref.update({ title, updatedAt: serverTs() }).catch(() => {});
      }
    }
    return res.status(200).json({ title });
  }

  return res.status(400).json({ error: "Unknown chat action." });
}

module.exports = {
  handleChatGet,
  handleChatPost,
  serializeChat,
  titleFromQuestion,
  generateAiChatTitle,
};
