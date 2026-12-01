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
const {
  GENERAL_CHAT_SYSTEM_PROMPT,
  performVerifiedResearchSearch,
  aiComplete,
  aiStream,
  geminiChunkToOpenAiSse,
  openAiSseDone,
  logAiEvent,
  generateRequestId,
  resolveGeminiModel,
} = require("./ai-service");
const { serializeResource } = require("./library");

const VALID_MODES = new Set(["general", "brainstorm", "writing", "analysis"]);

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
    provider: d.provider || null,
    model: d.model || null,
    createdAt: toIso(d.createdAt),
  };
}

function titleFromQuestion(text) {
  const clean = clipInline(text, 80);
  if (!clean) return "New Chat";
  if (clean.length <= 52) return clean;
  const cut = clean.slice(0, 48);
  const space = cut.lastIndexOf(" ");
  return space > 16 ? `${cut.slice(0, space)}…` : `${cut}…`;
}

async function handleChatGet(req, res, decoded) {
  const uid = decoded.uid;
  const col = userRoot(uid).collection("workspaceChats");
  const id = req.query?.id ? String(req.query.id).trim() : "";

  if (id) {
    if (!isSafeId(id)) return res.status(400).json({ error: "Invalid chat id." });
    const chatRef = col.doc(id);
    const chatSnap = await chatRef.get();
    if (!chatSnap.exists) return res.status(404).json({ error: "Conversation not found." });

    const limitNum = Math.min(100, Math.max(10, Number(req.query?.limit) || 60));
    const msgsSnap = await chatRef
      .collection("messages")
      .orderBy("createdAt", "desc")
      .limit(limitNum)
      .get();

    const messages = msgsSnap.docs.reverse().map(serializeMessage);
    return res.status(200).json({ chat: serializeChat(chatSnap), messages });
  }

  const limitNum = Math.min(60, Math.max(1, Number(req.query?.limit) || 40));
  const snap = await col.orderBy("updatedAt", "desc").limit(limitNum).get();
  const chats = snap.docs.map(serializeChat).filter((c) => !c.archived);
  return res.status(200).json({ chats });
}

async function handleChatPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const action = clipInline(body?.action, 40);
  const col = userRoot(uid).collection("workspaceChats");

  if (action === "create_chat") {
    const id = newId("wchat");
    const title = clipInline(body.title || "New Chat", 200) || "New Chat";
    const mode = VALID_MODES.has(body.mode) ? body.mode : "general";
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

    // Enforce existing daily free-plan / Pro entitlement gate ONCE
    let gate;
    try {
      gate = await checkAndIncrementChat(uid, decoded);
    } catch (err) {
      console.error("[workspace:chat] gate failed:", err?.message || err);
      return res.status(503).json({ error: "Usage service temporarily unavailable. Please retry." });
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

    const mode = VALID_MODES.has(body.mode) ? body.mode : "general";
    const useWebSearch = body.useWebSearch === true;
    const attachedIds = cleanStringArray(body.attachedResourceIds, { maxItems: 6, maxLen: 120 });
    const requestId = generateRequestId();

    let chatId = isSafeId(body.chatId) ? body.chatId : null;
    let chatRef = chatId ? col.doc(chatId) : null;
    if (chatRef) {
      const existingSnap = await chatRef.get();
      if (!existingSnap.exists) chatRef = null;
    }

    if (!chatRef) {
      chatId = newId("wchat");
      chatRef = col.doc(chatId);
      await chatRef.set({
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
        createdAt: serverTs(),
        updatedAt: serverTs(),
      });
    }

    // Load recent history + memory + attached library resources + optional web search
    const [msgsSnap, memorySnap, webRes, attachedDocs] = await Promise.all([
      chatRef.collection("messages").orderBy("createdAt", "desc").limit(14).get(),
      userRoot(uid).collection("learning").doc("memory").get().catch(() => null),
      useWebSearch
        ? performVerifiedResearchSearch(question, { academicPriority: false, count: 5 }).catch(() => ({
            results: [],
          }))
        : Promise.resolve({ results: [] }),
      Promise.all(
        attachedIds.map((rid) =>
          userRoot(uid)
            .collection("libraryResources")
            .doc(rid)
            .get()
            .then((s) => (s.exists ? serializeResource(s, true) : null))
            .catch(() => null)
        )
      ),
    ]);

    const history = msgsSnap.docs
      .reverse()
      .map((d) => ({ role: d.data().role, content: d.data().content }));

    const memories = Array.isArray(memorySnap?.data()?.items)
      ? memorySnap
          .data()
          .items.slice(0, 12)
          .map((m) => `- ${clipInline(m.text, 240)}`)
          .join("\n")
      : "";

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

    const webSources = (webRes?.results || []).slice(0, 5);
    const webContext = webSources
      .map((w, i) => `[Web ${i + 1}] ${w.title} (${w.url})\n${w.snippet}`)
      .join("\n\n");

    const modeDirective = {
      general: "Mode: General Workspace Assistant — balanced clarity and depth.",
      brainstorm: "Mode: Brainstorming — explore diverse, creative, structured angles and actionable possibilities.",
      writing: "Mode: Writing Assistance — crisp structure, strong prose, clear revisions or drafts.",
      analysis: "Mode: Document & Problem Analysis — analytical rigor, trade-offs, structured synthesis.",
    }[mode];

    const systemContext = [
      GENERAL_CHAT_SYSTEM_PROMPT,
      modeDirective,
      memories ? `USER SAVED PREFERENCES / MEMORY:\n${memories}` : "",
      attachmentContext ? `ATTACHED LIBRARY DOCUMENTS:\n${attachmentContext}` : "",
      webContext ? `LIVE WEB SEARCH RESULTS (cite exact URLs if used):\n${webContext}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const messages = [
      { role: "system", content: systemContext },
      ...history,
      { role: "user", content: question },
    ];

    // Save user message immediately
    const userMsgId = newId("wmsg");
    await chatRef.collection("messages").doc(userMsgId).set({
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
      createdAt: serverTs(),
    });

    if (action === "send") {
      const metaOut = {};
      const replyText = await aiComplete({
        messages,
        temperature: mode === "brainstorm" ? 0.75 : 0.55,
        maxTokens: 3200,
        metaOut,
        requestId,
        apiRoute: "/api/workspace/chat:send",
      });
      const aiMsgId = newId("wmsg");
      await chatRef.collection("messages").doc(aiMsgId).set({
        id: aiMsgId,
        uid,
        role: "assistant",
        content: clip(replyText, 48000),
        attachments: [],
        webSources,
        provider: metaOut.provider || null,
        model: metaOut.model || null,
        createdAt: serverTs(),
      });
      await chatRef.update({
        mode,
        messageCount: history.length + 2,
        updatedAt: serverTs(),
      });
      return res.status(200).json({
        chatId,
        reply: replyText,
        webSources,
        provider: metaOut.provider || null,
        model: metaOut.model || null,
      });
    }

    // Streaming SSE response
    let streamStarted = false;
    let accumulated = "";
    const metaOut = {};
    const defaultModel =
      typeof resolveGeminiModel === "function" ? resolveGeminiModel() : "gemini-3.8-flash";

    const ensureHeaders = () => {
      if (!streamStarted) {
        streamStarted = true;
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        res.write(
          `data: ${JSON.stringify({
            event: "meta",
            chatId,
            webSources,
          })}\n\n`
        );
      }
    };

    try {
      await aiStream({
        messages,
        temperature: mode === "brainstorm" ? 0.75 : 0.55,
        maxTokens: 3200,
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
      if (finalContent.trim()) {
        const aiMsgId = newId("wmsg");
        await chatRef.collection("messages").doc(aiMsgId).set({
          id: aiMsgId,
          uid,
          role: "assistant",
          content: finalContent,
          attachments: [],
          webSources,
          provider: metaOut?.diagnostics?.finalProvider || metaOut?.provider || null,
          model: metaOut?.model || null,
          createdAt: serverTs(),
        });
        await chatRef.update({
          mode,
          messageCount: history.length + 2,
          updatedAt: serverTs(),
        });
        await recordActivity(uid, {
          workspace: "chat",
          action: "chatted",
          entityId: chatId,
          entityTitle: titleFromQuestion(question),
          summary: clipInline(question, 160),
          href: `/chat?id=${chatId}`,
        });
      }

      if (streamStarted) {
        res.write(
          `data: ${JSON.stringify({
            event: "meta",
            chatId,
            webSources,
            provider: metaOut?.diagnostics?.finalProvider || metaOut?.provider || null,
            model: metaOut?.model || null,
          })}\n\n`
        );
        res.write(openAiSseDone(metaOut?.model || defaultModel));
        res.end();
        return;
      }

      return res.status(502).json({ error: "AI stream completed with no output." });
    } catch (err) {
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

  return res.status(400).json({ error: "Unknown chat action." });
}

module.exports = {
  handleChatGet,
  handleChatPost,
  serializeChat,
};
