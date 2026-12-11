/**
 * Learning Allied — User Memory & Privacy API Handler (/api/memory)
 *
 * Strictly owner-isolated via Firebase ID token verification.
 * Supports viewing, creating, editing, deleting individual or all memories,
 * and managing user privacy/consent settings.
 */

const { applyCors, rateLimit, readJsonBody, sendError } = require("./_shared");
const { verifyIdToken } = require("./_admin");
const {
  listUserMemories,
  upsertUserMemory,
  updateUserMemory,
  deleteUserMemory,
  clearUserMemories,
} = require("./ai-learning/memory-engine");
const {
  getUserPrivacySettings,
  updateUserPrivacySettings,
} = require("./ai-learning/privacy");

module.exports = async function memoryApiHandler(req, res) {
  if (!applyCors(req, res, ["GET", "POST", "PATCH", "DELETE", "OPTIONS"])) return;
  if (!rateLimit(req, res, { name: "memory-api", limit: 60 })) return;

  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const decoded = await verifyIdToken(token);
  if (!decoded || !decoded.uid) {
    return res.status(401).json({ error: "Not authenticated. Please sign in and try again." });
  }
  const uid = decoded.uid;

  try {
    if (req.method === "GET") {
      const layer = req.query?.layer ? String(req.query.layer).trim() : null;
      const includeSuperseded = req.query?.includeSuperseded === "true";
      const [memories, privacy] = await Promise.all([
        listUserMemories(uid, { layer, includeSuperseded }),
        getUserPrivacySettings(uid),
      ]);
      return res.status(200).json({ ok: true, memories, privacy });
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req);
      if (body.action === "update_privacy") {
        const privacy = await updateUserPrivacySettings(uid, {
          memoryEnabled: body.memoryEnabled,
          learningOptIn: body.learningOptIn,
          trainingConsent: body.trainingConsent,
          retentionDays: body.retentionDays,
        });
        return res.status(200).json({ ok: true, privacy });
      }

      const result = await upsertUserMemory(uid, {
        layer: body.layer || "long_term",
        category: body.category || "user_note",
        topicKey: body.topicKey || null,
        text: body.text || body.content || "",
        source: "user_explicit",
        confidence: typeof body.confidence === "number" ? body.confidence : 0.95,
        tags: Array.isArray(body.tags) ? body.tags : [],
      });

      if (result.skipped) {
        return res.status(400).json({ error: "Could not save memory.", reason: result.reason });
      }
      return res.status(201).json({ ok: true, ...result });
    }

    if (req.method === "PATCH") {
      const body = await readJsonBody(req);
      const memoryId = String(body.id || body.memoryId || "").trim();
      const updated = await updateUserMemory(uid, memoryId, {
        text: body.text,
        layer: body.layer,
        tags: body.tags,
        confidence: body.confidence,
      });
      return res.status(200).json({ ok: true, memory: updated });
    }

    if (req.method === "DELETE") {
      const clearAll = req.query?.all === "true";
      if (clearAll) {
        const out = await clearUserMemories(uid);
        return res.status(200).json({ ok: true, ...out });
      }
      const id = String(req.query?.id || "").trim();
      if (!id) return res.status(400).json({ error: "Memory id or ?all=true is required." });
      const out = await deleteUserMemory(uid, id);
      return res.status(200).json({ ok: true, ...out });
    }

    res.setHeader("Allow", "GET, POST, PATCH, DELETE, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  } catch (err) {
    return sendError(req, res, err, err.message || "Memory operation failed.");
  }
};
