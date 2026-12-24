/**
 * JARVIS HTTP Route Handler
 *
 * Central server-side HTTP adapter for all /api/jarvis/* endpoints.
 * Enforces Firebase ID token auth, ownership, rate limiting, request size bounds,
 * and structured error responses. Never exposes service-account or model keys.
 */

const { isQuotaError, withTimeout } = require("../_shared");
const {
  applyCors,
  rateLimit,
  readJsonBody,
  sendError,
  authenticateRequest,
  checkAndIncrementChat,
  userRoot,
  serverTs,
  isSafeId,
  clipInline,
  firestore,
} = require("../workspace/common");
const {
  createOrResolveSession,
  listSessions,
  getSessionDetail,
  appendVoiceTranscriptTurn,
  processJarvisMessage,
  createJarvisVoiceSession,
  serializeSession,
  serializeJarvisActivity,
} = require("./orchestrator");
const {
  executeTool,
  confirmPendingAction,
  cancelPendingAction,
} = require("./tools");
const { getProviderCapabilities } = require("./providers");
const settingsAdapter = require("./adapters/settings");
const intelligence = require("./intelligence");
const { universalSearch } = require("./search");
const { queryKnowledgeGraph } = require("./knowledge-graph");
const memoryAdapter = require("./adapters/memory");
const { recordJarvisFeedback, listWorkflowInsights } = require("./workflows");
const continuityEngine = require("./continuity-engine");
const captureService = require("./capture");
const briefingService = require("./briefing");
const recoveryService = require("./recovery");
const commitmentsService = require("./commitments");
const watchtowerService = require("./watchtower");
const radarService = require("./research-radar");
const proofOfWorkService = require("./proof-of-work");
const { listDecisions, recordDecisionWithRationale, flagDecisionForReview } = require("./decisions");
const { getDefaultMultiAgentOrchestrator } = require("./multi-agent/orchestrator");

async function handleJarvisRoute(req, res, { route, sessionIdParam } = {}) {
  if (!applyCors(req, res, ["GET", "POST", "OPTIONS"])) return;

  const cleanRoute = String(route || req.query?.route || "").trim().toLowerCase();
  const isVoiceOrAi =
    cleanRoute === "message" ||
    cleanRoute === "stream" ||
    cleanRoute === "voice/session" ||
    cleanRoute === "voice/transcript";

  const isMultiAgentRun =
    req.method === "POST" && (cleanRoute === "agents" || cleanRoute === "agents/tasks");

  if (
    !rateLimit(req, res, {
      name: `jarvis-${cleanRoute || "api"}`,
      limit: isMultiAgentRun ? 8 : cleanRoute === "voice/session" ? 12 : isVoiceOrAi ? 40 : 60,
    })
  ) {
    return;
  }

  const decoded = await authenticateRequest(req, res);
  if (!decoded) return;
  const uid = decoded.uid;

  try {
    // GET /api/jarvis/sessions
    if (req.method === "GET" && cleanRoute === "sessions") {
      const query = clipInline(req.query?.q || "", 120);
      const savedOnly = req.query?.saved === "true";
      const limit = Math.min(50, Math.max(1, Number(req.query?.limit) || 30));
      try {
        const data = await withTimeout(listSessions(uid, { query, savedOnly, limit }), 10000);
        return res.status(200).json(data);
      } catch (err) {
        if (isQuotaError(err)) {
          return res.status(200).json({ sessions: [], degraded: true, reason: "firestore_quota" });
        }
        throw err;
      }
    }

    // GET /api/jarvis/session/[sessionId]
    if (req.method === "GET" && cleanRoute === "session-detail") {
      const sid = clipInline(sessionIdParam || req.query?.sessionId || "", 120);
      try {
        const data = await withTimeout(getSessionDetail(uid, sid), 5000);
        return res.status(200).json(data);
      } catch (err) {
        if (isQuotaError(err) || /timeout|timed out/i.test(String(err?.message || ""))) {
          if (!isSafeId(sid)) {
            return res.status(400).json({ error: "Invalid sessionId." });
          }
          const nowIso = new Date().toISOString();
          return res.status(200).json({
            session: {
              id: sid,
              uid,
              title: "JARVIS Conversation",
              status: "active",
              interactionMode: "hybrid",
              saved: false,
              messageCount: 0,
              lastMessageAt: nowIso,
              createdAt: nowIso,
              updatedAt: nowIso,
            },
            messages: [],
            activities: [],
            pendingActions: [],
            degraded: true,
            reason: isQuotaError(err) ? "firestore_quota" : "timeout",
          });
        }
        throw err;
      }
    }

    // GET /api/jarvis/dashboard
    if (req.method === "GET" && cleanRoute === "dashboard") {
      const timeZone = clipInline(req.query?.timeZone || "", 64) || undefined;
      const [
        situation,
        predictions,
        watcher,
        followUps,
        memoriesRes,
        workflowsRes,
        continuity,
        briefing,
        briefingPrefs,
        capturesRes,
        commitmentsRes,
        recovery,
        watchesRes,
        radarRes,
        decisionsRes,
        proofRes,
      ] = await Promise.all([
        intelligence.buildSituationAwareness(uid, { timeZone }),
        intelligence.generatePredictiveInsights(uid, { timeZone }),
        intelligence.getProjectWatcherReport(uid),
        intelligence.listFollowUps(uid, { status: "pending", limit: 15 }),
        memoryAdapter.listJarvisMemories(uid, { limit: 25 }),
        listWorkflowInsights(uid, { limit: 10 }),
        continuityEngine.getContinuityState(uid).catch(() => ({ resumableWork: [], recentDecisions: [], outstandingCommitments: [] })),
        briefingService.generateBriefing(uid, { period: "daily", timeZone }).catch(() => null),
        briefingService.getBriefingPreferences(uid).catch(() => null),
        captureService.listCaptures(uid, { limit: 20 }).catch(() => ({ captures: [] })),
        commitmentsService.listCommitments(uid, { includeCompleted: false, limit: 20 }).catch(() => ({ commitments: [] })),
        recoveryService.buildRecoveryPlan(uid).catch(() => ({ needsRecovery: false, proposals: [] })),
        watchtowerService.listWatches(uid, { activeOnly: true, limit: 15 }).catch(() => ({ watches: [] })),
        radarService.listRadarTopics(uid, { limit: 15 }).catch(() => ({ topics: [] })),
        listDecisions(uid, { limit: 20 }).catch(() => ({ decisions: [] })),
        proofOfWorkService.listProofOfWork(uid, { limit: 15 }).catch(() => ({ records: [] })),
      ]);

      const memories = memoriesRes.memories || [];
      const recentDecisions = decisionsRes.decisions?.length
        ? decisionsRes.decisions
        : memories.filter((m) => m.factType === "decision" || m.category === "decision");

      return res.status(200).json({
        generatedAt: situation.generatedAt,
        overview: {
          activeGoalsCount: situation.activeGoals.length,
          upcomingDeadlinesCount: situation.upcomingDeadlines.length,
          delayedCount: watcher.delayedCount,
          stalledCount: watcher.stalledCount,
          pendingFollowUpsCount: (followUps.followUps || []).length,
          pendingCommitmentsCount: (commitmentsRes.commitments || []).length,
          memoriesCount: memories.length,
          streak: situation.streak,
        },
        upcoming: situation.upcomingDeadlines,
        activeGoals: situation.activeGoals,
        projectProgress: watcher.projects,
        suggestions: predictions.suggestions,
        memories,
        recentDecisions,
        pendingFollowUps: followUps.followUps || [],
        workflows: workflowsRes.workflows || [],
        continuity,
        briefing,
        briefingPrefs,
        captures: capturesRes.captures || [],
        commitments: commitmentsRes.commitments || [],
        recovery,
        watches: watchesRes.watches || [],
        radarTopics: radarRes.topics || [],
        proofOfWork: proofRes.records || [],
      });
    }

    // GET /api/jarvis/search
    if (req.method === "GET" && cleanRoute === "search") {
      const q = clipInline(req.query?.q || "", 240);
      const limit = Math.min(30, Math.max(1, Number(req.query?.limit) || 15));
      const data = await universalSearch(uid, q, { limit });
      return res.status(200).json(data);
    }

    // GET /api/jarvis/knowledge-graph
    if (req.method === "GET" && cleanRoute === "knowledge-graph") {
      const q = clipInline(req.query?.q || "", 160);
      const data = await queryKnowledgeGraph(uid, q, { limit: 15 });
      return res.status(200).json(data);
    }

    // GET /api/jarvis/followups
    if (req.method === "GET" && cleanRoute === "followups") {
      const status = clipInline(req.query?.status || "pending", 24);
      const data = await intelligence.listFollowUps(uid, { status, limit: 25 });
      return res.status(200).json(data);
    }

    // GET /api/jarvis/activity
    if (req.method === "GET" && cleanRoute === "activity") {
      const sid = clipInline(req.query?.sessionId || "", 120);
      let settings = null;
      let activities = [];
      let degraded = false;
      try {
        const [settingsRes, sessionsRes] = await withTimeout(
          Promise.all([
            settingsAdapter.getUserSettings(uid).catch(() => null),
            listSessions(uid, { limit: 6 }).catch(() => ({ sessions: [] })),
          ]),
          5000
        );
        settings = settingsRes;

        if (isSafeId(sid)) {
          const snap = await withTimeout(
            userRoot(uid)
              .collection("jarvisSessions")
              .doc(sid)
              .collection("activities")
              .orderBy("createdAt", "desc")
              .limit(30)
              .get(),
            3000
          ).catch(() => ({ docs: [] }));
          activities = snap.docs.map(serializeJarvisActivity);
        } else {
          const latestIds = (sessionsRes.sessions || []).slice(0, 4).map((s) => s.id);
          const snaps = await withTimeout(
            Promise.all(
              latestIds.map((id) =>
                userRoot(uid)
                  .collection("jarvisSessions")
                  .doc(id)
                  .collection("activities")
                  .orderBy("createdAt", "desc")
                  .limit(10)
                  .get()
                  .catch(() => ({ docs: [] }))
              )
            ),
            3000
          ).catch(() => []);
          activities = snaps
            .flatMap((s) => s.docs.map(serializeJarvisActivity))
            .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
            .slice(0, 30);
        }
      } catch (err) {
        if (!isQuotaError(err)) console.warn("[jarvis] activity degraded:", err?.message || err);
        degraded = true;
      }

      return res.status(200).json({
        activities,
        jarvisPreferences: settings?.jarvisPreferences || null,
        capabilities: getProviderCapabilities(),
        ...(degraded ? { degraded: true, reason: "firestore_quota" } : {}),
      });
    }

    // GET /api/jarvis/agents — List permanent agents, temporary templates & real performance
    if (req.method === "GET" && cleanRoute === "agents") {
      const orch = getDefaultMultiAgentOrchestrator();
      const catalog = orch.getAgentCatalog(uid);
      const persistedPerf = await orch.store.listPerformance(uid).catch(() => []);
      const perfMap = new Map(persistedPerf.map((p) => [p.agentId || p.id, p]));
      catalog.permanent = catalog.permanent.map((a) => ({
        ...a,
        performance: perfMap.get(a.id) || a.performance || null,
      }));
      return res.status(200).json(catalog);
    }

    // GET /api/jarvis/agents/tasks — List user's multi-agent tasks (live + history)
    if (req.method === "GET" && cleanRoute === "agents/tasks") {
      const orch = getDefaultMultiAgentOrchestrator();
      const limit = Math.max(1, Math.min(50, Number(req.query?.limit) || 30));
      const tasks = await orch.store.listTasks(uid, { limit });
      return res.status(200).json({ tasks });
    }

    // GET /api/jarvis/agents/tasks/:taskId — Full multi-agent task detail
    if (req.method === "GET" && cleanRoute === "agents/task") {
      const targetTaskId = String(sessionIdParam || req.query?.taskId || "").trim();
      if (!isSafeId(targetTaskId)) {
        return res.status(400).json({ error: "Invalid taskId." });
      }
      const orch = getDefaultMultiAgentOrchestrator();
      const task = await orch.store.getTask(uid, targetTaskId);
      if (!task) {
        return res.status(404).json({ error: "Agent task not found." });
      }
      return res.status(200).json({ task });
    }

    // GET /api/jarvis/agents/improvements — Tenant-isolated agent metrics & safe proposals
    if (req.method === "GET" && cleanRoute === "agents/improvements") {
      const orch = getDefaultMultiAgentOrchestrator();
      const persistedPerf = await orch.store.listPerformance(uid).catch(() => []);
      return res.status(200).json({
        metrics: persistedPerf.length ? persistedPerf : orch.selfImprovement.getAllStats(uid),
        proposals: orch.selfImprovement.listProposals(uid),
      });
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST, OPTIONS");
      return res.status(405).json({ error: "Method not allowed." });
    }

    const body = await readJsonBody(req);

    // POST /api/jarvis/session
    if (cleanRoute === "session") {
      const action = clipInline(body?.action || "create", 40);
      const col = userRoot(uid).collection("jarvisSessions");

      if (action === "create") {
        try {
          const { session } = await withTimeout(
            createOrResolveSession(uid, body?.sessionId, {
              interactionMode: body?.interactionMode || "hybrid",
              title: body?.title,
            }),
            6000
          );
          return res.status(201).json({ session });
        } catch (err) {
          if (isQuotaError(err) || /timeout|timed out/i.test(String(err?.message || ""))) {
            const nowIso = new Date().toISOString();
            const fallbackId = isSafeId(body?.sessionId)
              ? body.sessionId
              : `jsess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
            const mode = ["voice", "text", "hybrid"].includes(body?.interactionMode)
              ? body.interactionMode
              : "hybrid";
            return res.status(200).json({
              session: {
                id: fallbackId,
                uid,
                title: clipInline(body?.title || "New JARVIS Session", 160),
                status: "active",
                interactionMode: mode,
                saved: false,
                messageCount: 0,
                lastMessageAt: nowIso,
                createdAt: nowIso,
                updatedAt: nowIso,
              },
              degraded: true,
              reason: isQuotaError(err) ? "firestore_quota" : "timeout",
            });
          }
          throw err;
        }
      }

      if (action === "update_preferences") {
        try {
          const updated = await withTimeout(
            settingsAdapter.updateUserSettings(uid, body?.preferences || body || {}),
            6000
          );
          return res.status(200).json({ jarvisPreferences: updated.jarvisPreferences });
        } catch (err) {
          if (isQuotaError(err) || /timeout|timed out/i.test(String(err?.message || ""))) {
            return res.status(200).json({
              jarvisPreferences: body?.preferences || {},
              degraded: true,
              reason: isQuotaError(err) ? "firestore_quota" : "timeout",
            });
          }
          throw err;
        }
      }

      const sid = clipInline(body?.sessionId || "", 120);
      if (!isSafeId(sid)) {
        return res.status(400).json({ error: "Valid sessionId is required." });
      }
      try {
        const ref = col.doc(sid);
        const snap = await withTimeout(ref.get(), 6000);
        if (!snap.exists) {
          return res.status(404).json({ error: "Session not found." });
        }

        if (action === "rename") {
          const title = clipInline(body?.title || "", 160);
          if (!title) return res.status(400).json({ error: "Title is required." });
          await withTimeout(ref.update({ title, updatedAt: serverTs() }), 6000);
          return res.status(200).json({ session: { ...serializeSession(snap), title, updatedAt: new Date().toISOString() } });
        }

        if (action === "toggle_save") {
          const saved = typeof body?.saved === "boolean" ? body.saved : !(snap.data()?.saved === true);
          await withTimeout(ref.update({ saved, updatedAt: serverTs() }), 6000);
          return res.status(200).json({ session: { ...serializeSession(snap), saved, updatedAt: new Date().toISOString() } });
        }

        if (action === "delete") {
          await withTimeout(firestore().recursiveDelete(ref), 6000);
          return res.status(200).json({ ok: true, deleted: sid });
        }

        return res.status(400).json({ error: "Unknown session action." });
      } catch (err) {
        if (isQuotaError(err) || /timeout|timed out/i.test(String(err?.message || ""))) {
          return res.status(503).json({
            error: "Jarvis session service is temporarily unavailable. Please retry.",
            reason: isQuotaError(err) ? "firestore_quota" : "timeout",
          });
        }
        throw err;
      }
    }

    // POST /api/jarvis/message
    if (cleanRoute === "message") {
      const payload = await processJarvisMessage({
        uid,
        decoded,
        sessionId: body?.sessionId,
        message: body?.message,
        inputMode: body?.inputMode || "text",
        pageContext: body?.pageContext || null,
        timeZone: body?.timeZone,
        idempotencyKey: body?.idempotencyKey,
        explicitTeamRequest: body?.explicitTeamRequest === true,
        buildWebsite: body?.buildWebsite === true,
        autoPrompt: body?.autoPrompt === true,
        studyMode: body?.studyMode === true,
        turboMode: body?.turboMode === true,
        model: typeof body?.model === "string" ? body.model : undefined,
        provider: typeof body?.provider === "string" ? body.provider : undefined,
      });
      return res.status(200).json(payload);
    }

    // POST /api/jarvis/stream (SSE)
    if (cleanRoute === "stream") {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");

      const writeEvent = (evt) => {
        res.write(`data: ${JSON.stringify(evt)}\n\n`);
      };

      try {
        await processJarvisMessage({
          uid,
          decoded,
          sessionId: body?.sessionId,
          message: body?.message,
          inputMode: body?.inputMode || "text",
          pageContext: body?.pageContext || null,
          timeZone: body?.timeZone,
          idempotencyKey: body?.idempotencyKey,
          explicitTeamRequest: body?.explicitTeamRequest === true,
          buildWebsite: body?.buildWebsite === true,
          autoPrompt: body?.autoPrompt === true,
          studyMode: body?.studyMode === true,
          turboMode: body?.turboMode === true,
          model: typeof body?.model === "string" ? body.model : undefined,
          provider: typeof body?.provider === "string" ? body.provider : undefined,
          onEvent: (evt) => writeEvent(evt),
        });
      } catch (streamErr) {
        writeEvent({
          type: "error",
          error: streamErr?.message || "JARVIS could not complete this request.",
        });
      }

      res.write("data: [DONE]\n\n");
      return res.end();
    }

    // POST /api/jarvis/voice/session
    if (cleanRoute === "voice/session") {
      const sessionData = await createJarvisVoiceSession(uid, {
        sessionId: body?.sessionId,
        pageContext: body?.pageContext || null,
        decoded,
      });
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
      return res.status(200).json(sessionData);
    }

    // POST /api/jarvis/voice/transcript (syncs voice transcripts AND executes live voice tool calls)
    if (cleanRoute === "voice/transcript") {
      const action = clipInline(body?.action || "append_turn", 40);

      if (action === "execute_tool") {
        const execRes = await executeTool({
          uid,
          decoded,
          toolName: body?.toolName,
          args: body?.args || {},
          idempotencyKey: body?.idempotencyKey,
          sessionId: body?.sessionId,
          pageContext: body?.pageContext || null,
        });
        return res.status(200).json(execRes);
      }

      const saved = await appendVoiceTranscriptTurn(uid, {
        sessionId: body?.sessionId,
        role: body?.role === "user" ? "user" : "assistant",
        text: body?.text,
        interactionMode: body?.interactionMode || "voice",
        relatedModule: body?.relatedModule || null,
      });
      return res.status(200).json(saved || { ok: true });
    }

    // POST /api/jarvis/action/confirm
    if (cleanRoute === "action/confirm") {
      const result = await confirmPendingAction(uid, decoded, {
        sessionId: body?.sessionId,
        actionId: body?.actionId,
        selectedArgs: body?.selectedArgs || {},
      });
      return res.status(200).json(result);
    }

    // POST /api/jarvis/followups
    if (cleanRoute === "followups") {
      const action = clipInline(body?.action || "create", 32);
      if (action === "update_status") {
        const out = await intelligence.updateFollowUpStatus(uid, body?.followUpId, body?.status);
        return res.status(200).json(out);
      }
      if (action === "dismiss_suggestion") {
        const out = await intelligence.dismissSuggestion(uid, body?.suggestionId, {
          snoozeHours: Number(body?.snoozeHours) || 0,
        });
        return res.status(200).json(out);
      }
      const created = await intelligence.createFollowUp(uid, body || {});
      return res.status(201).json({ followUp: created });
    }

    // POST /api/jarvis/feedback
    if (cleanRoute === "feedback") {
      const out = await recordJarvisFeedback(uid, {
        sessionId: body?.sessionId,
        messageId: body?.messageId,
        rating: body?.rating,
        correction: body?.correction,
        intent: body?.intent,
      });
      return res.status(200).json(out);
    }

    // POST /api/jarvis/intelligence (unified endpoint for Capture, Briefing, Commitments, Watchtower, Radar, Decisions, Resume)
    if (cleanRoute === "intelligence") {
      const action = clipInline(body?.action || "", 48);
      if (action === "capture") {
        const out = await captureService.captureItem(uid, body || {});
        return res.status(201).json(out);
      }
      if (action === "delete_capture") {
        const out = await captureService.deleteCapture(uid, body?.captureId);
        return res.status(200).json(out);
      }
      if (action === "refresh_briefing") {
        const out = await briefingService.generateBriefing(uid, {
          period: body?.period || "daily",
          timeZone: body?.timeZone,
          forceRefresh: true,
        });
        return res.status(200).json({ briefing: out });
      }
      if (action === "update_briefing_prefs") {
        const out = await briefingService.updateBriefingPreferences(uid, body || {});
        return res.status(200).json({ briefingPrefs: out });
      }
      if (action === "create_commitment") {
        const out = await commitmentsService.createCommitment(uid, body || {});
        return res.status(201).json({ commitment: out });
      }
      if (action === "update_commitment_status") {
        const out = await commitmentsService.updateCommitmentStatus(uid, body?.commitmentId, body?.status);
        return res.status(200).json(out);
      }
      if (action === "create_watch") {
        const out = await watchtowerService.createWatch(uid, body || {});
        return res.status(201).json({ watch: out });
      }
      if (action === "check_watch") {
        const out = await watchtowerService.runWatchCheck(uid, body?.watchId);
        return res.status(200).json(out);
      }
      if (action === "delete_watch") {
        const out = await watchtowerService.deleteWatch(uid, body?.watchId);
        return res.status(200).json(out);
      }
      if (action === "follow_radar") {
        const out = await radarService.followRadarTopic(uid, body || {});
        return res.status(201).json({ topic: out });
      }
      if (action === "refresh_radar") {
        const out = await radarService.refreshRadarTopic(uid, body?.topicId);
        return res.status(200).json(out);
      }
      if (action === "delete_radar") {
        const out = await radarService.deleteRadarTopic(uid, body?.topicId);
        return res.status(200).json(out);
      }
      if (action === "record_decision") {
        const out = await recordDecisionWithRationale(uid, body || {});
        return res.status(201).json(out);
      }
      if (action === "flag_decision") {
        const out = await flagDecisionForReview(uid, body?.decisionId, body || {});
        return res.status(200).json(out);
      }
      if (action === "resume_work") {
        const out = await continuityEngine.resumeWork(uid, body || {});
        return res.status(200).json(out);
      }
      return res.status(400).json({ error: "Unknown intelligence action." });
    }

    // POST /api/jarvis/agents/tasks — Run a new multi-agent task (quota-gated)
    if (cleanRoute === "agents/tasks" || cleanRoute === "agents") {
      const goal = String(body?.goal || body?.prompt || "").trim();
      if (!goal) {
        return res.status(400).json({ error: "Task goal is required." });
      }
      const quota = await checkAndIncrementChat(uid, decoded);
      if (!quota.allowed) {
        return res.status(quota.status || 429).json({
          error: quota.error || "Daily AI limit reached.",
          plan: quota.plan,
          used: quota.used,
          limit: quota.limit,
        });
      }
      const orch = getDefaultMultiAgentOrchestrator();
      const task = await orch.runTask({
        uid,
        goal,
        idempotencyKey: body?.idempotencyKey ? clipInline(body.idempotencyKey, 120) : null,
        allowTemporary: body?.allowTemporary !== false,
      });
      return res.status(200).json({ task });
    }

    // POST /api/jarvis/agents/tasks/:taskId — Cancel or submit feedback on a task
    if (cleanRoute === "agents/task") {
      const targetTaskId = String(sessionIdParam || body?.taskId || "").trim();
      if (!isSafeId(targetTaskId)) {
        return res.status(400).json({ error: "Invalid taskId." });
      }
      const action = clipInline(body?.action || "", 40).toLowerCase();
      const orch = getDefaultMultiAgentOrchestrator();
      if (action === "cancel") {
        const task = await orch.cancelTask(uid, targetTaskId);
        if (!task) return res.status(404).json({ error: "Agent task not found." });
        return res.status(200).json({ task });
      }
      if (action === "feedback") {
        const rating = body?.rating === "helpful" || body?.rating === "not_helpful" ? body.rating : null;
        if (!rating) return res.status(400).json({ error: "Rating must be 'helpful' or 'not_helpful'." });
        const task = await orch.store.getTask(uid, targetTaskId);
        if (!task) return res.status(404).json({ error: "Agent task not found." });
        orch.selfImprovement.recordUserFeedback({ uid, agentIds: task.selectedAgents || [], rating });
        for (const stat of orch.selfImprovement.getAllStats(uid)) {
          await orch.store.savePerformance(uid, stat);
        }
        return res.status(200).json({ ok: true, rating });
      }
      return res.status(400).json({ error: "Unknown agent task action." });
    }

    // POST /api/jarvis/action/cancel
    if (cleanRoute === "action/cancel") {
      const result = await cancelPendingAction(uid, {
        sessionId: body?.sessionId,
        actionId: body?.actionId,
      });
      return res.status(200).json(result);
    }

    return res.status(404).json({ error: "Unknown JARVIS endpoint." });
  } catch (err) {
    return sendError(req, res, err, "JARVIS request failed. Please try again.");
  }
}

module.exports = {
  handleJarvisRoute,
};
