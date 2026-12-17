/**
 * JARVIS HTTP Route Handler
 *
 * Central server-side HTTP adapter for all /api/jarvis/* endpoints.
 * Enforces Firebase ID token auth, ownership, rate limiting, request size bounds,
 * and structured error responses. Never exposes service-account or model keys.
 */

const {
  applyCors,
  rateLimit,
  readJsonBody,
  sendError,
  authenticateRequest,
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

async function handleJarvisRoute(req, res, { route, sessionIdParam } = {}) {
  if (!applyCors(req, res, ["GET", "POST", "OPTIONS"])) return;

  const cleanRoute = String(route || req.query?.route || "").trim().toLowerCase();
  const isVoiceOrAi =
    cleanRoute === "message" ||
    cleanRoute === "stream" ||
    cleanRoute === "voice/session" ||
    cleanRoute === "voice/transcript";

  if (
    !rateLimit(req, res, {
      name: `jarvis-${cleanRoute || "api"}`,
      limit: cleanRoute === "voice/session" ? 12 : isVoiceOrAi ? 40 : 60,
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
      const data = await listSessions(uid, { query, savedOnly, limit });
      return res.status(200).json(data);
    }

    // GET /api/jarvis/session/[sessionId]
    if (req.method === "GET" && cleanRoute === "session-detail") {
      const sid = clipInline(sessionIdParam || req.query?.sessionId || "", 120);
      const data = await getSessionDetail(uid, sid);
      return res.status(200).json(data);
    }

    // GET /api/jarvis/activity
    if (req.method === "GET" && cleanRoute === "activity") {
      const sid = clipInline(req.query?.sessionId || "", 120);
      const [settings, sessionsRes] = await Promise.all([
        settingsAdapter.getUserSettings(uid).catch(() => null),
        listSessions(uid, { limit: 6 }).catch(() => ({ sessions: [] })),
      ]);

      let activities = [];
      if (isSafeId(sid)) {
        const snap = await userRoot(uid)
          .collection("jarvisSessions")
          .doc(sid)
          .collection("activities")
          .orderBy("createdAt", "desc")
          .limit(30)
          .get()
          .catch(() => ({ docs: [] }));
        activities = snap.docs.map(serializeJarvisActivity);
      } else {
        const latestIds = (sessionsRes.sessions || []).slice(0, 4).map((s) => s.id);
        const snaps = await Promise.all(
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
        );
        activities = snaps
          .flatMap((s) => s.docs.map(serializeJarvisActivity))
          .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
          .slice(0, 30);
      }

      return res.status(200).json({
        activities,
        jarvisPreferences: settings?.jarvisPreferences || null,
        capabilities: getProviderCapabilities(),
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
        const { session } = await createOrResolveSession(uid, body?.sessionId, {
          interactionMode: body?.interactionMode || "hybrid",
          title: body?.title,
        });
        return res.status(201).json({ session });
      }

      if (action === "update_preferences") {
        const updated = await settingsAdapter.updateUserSettings(uid, body?.preferences || body || {});
        return res.status(200).json({ jarvisPreferences: updated.jarvisPreferences });
      }

      const sid = clipInline(body?.sessionId || "", 120);
      if (!isSafeId(sid)) {
        return res.status(400).json({ error: "Valid sessionId is required." });
      }
      const ref = col.doc(sid);
      const snap = await ref.get();
      if (!snap.exists) {
        return res.status(404).json({ error: "Session not found." });
      }

      if (action === "rename") {
        const title = clipInline(body?.title || "", 160);
        if (!title) return res.status(400).json({ error: "Title is required." });
        await ref.update({ title, updatedAt: serverTs() });
        return res.status(200).json({ session: serializeSession(await ref.get()) });
      }

      if (action === "toggle_save") {
        const saved = typeof body?.saved === "boolean" ? body.saved : !(snap.data()?.saved === true);
        await ref.update({ saved, updatedAt: serverTs() });
        return res.status(200).json({ session: serializeSession(await ref.get()) });
      }

      if (action === "delete") {
        await firestore().recursiveDelete(ref);
        return res.status(200).json({ ok: true, deleted: sid });
      }

      return res.status(400).json({ error: "Unknown session action." });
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
