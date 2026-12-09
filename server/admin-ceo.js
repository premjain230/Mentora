"use strict";

/**
 * Admin-only AI CEO Management & Telemetry Endpoint.
 *
 *   GET /api/admin/ceo
 *   Authorization: Bearer <Firebase ID token>
 *
 *   POST /api/admin/ceo
 *   Authorization: Bearer <Firebase ID token>
 *   { "action": "delegate", "departmentId": "...", "title": "...", "objective": "..." }
 *   { "action": "decision", "department": "...", "title": "...", "rationale": "...", "impact": "..." }
 *   { "action": "approve", "requestId": "..." }
 */

const { applyCors, rateLimit, readJsonBody, sendError } = require("./_shared");
const { requireAdmin } = require("./_admin");
const { aiCeo } = require("./_ai-ceo");

module.exports = async function handler(req, res) {
  if (!applyCors(req, res, ["GET", "POST", "OPTIONS"])) return;

  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  }

  if (!rateLimit(req, res, { name: "admin-ceo", limit: 60 })) return;

  // 1. Authenticate & ensure Admin privilege
  const adminUser = await requireAdmin(req, res);
  if (!adminUser) return;

  await aiCeo.syncFromFirestore().catch(() => {});

  // 2. Handle GET: Executive Brief & Department Statuses
  if (req.method === "GET") {
    const brief = aiCeo.getExecutiveBrief();
    return res.status(200).json({ ok: true, data: brief });
  }

  // 3. Handle POST: Strategic Actions
  try {
    const body = await readJsonBody(req);
    const action = typeof body?.action === "string" ? body.action.trim() : "";

    if (action === "delegate") {
      const { departmentId, title, objective, priority } = body;
      if (!departmentId || !title || typeof departmentId !== "string" || typeof title !== "string") {
        return res.status(400).json({ error: "departmentId and title are required for delegation." });
      }
      const task = aiCeo.delegateTask(
        departmentId.slice(0, 60),
        title.slice(0, 160),
        typeof objective === "string" ? objective.slice(0, 1000) : "",
        typeof priority === "string" ? priority.slice(0, 10) : "P1"
      );
      await aiCeo.persistToFirestore().catch(() => {});
      return res.status(200).json({ ok: true, task });
    }

    if (action === "decision") {
      const { department, title, rationale, impact } = body;
      if (!title || !rationale || typeof title !== "string" || typeof rationale !== "string") {
        return res.status(400).json({ error: "title and rationale are required for decision log." });
      }
      const dec = aiCeo.logDecision(
        typeof department === "string" ? department.slice(0, 60) : "ai_ceo",
        title.slice(0, 160),
        rationale.slice(0, 1500),
        typeof impact === "string" ? impact.slice(0, 500) : "",
        adminUser.email
      );
      await aiCeo.persistToFirestore().catch(() => {});
      return res.status(200).json({ ok: true, decision: dec });
    }

    if (action === "approve") {
      const { requestId } = body;
      if (!requestId || typeof requestId !== "string") {
        return res.status(400).json({ error: "requestId is required for approval." });
      }
      const approved = aiCeo.approveRequest(requestId.slice(0, 80), adminUser.email);
      if (!approved) {
        return res.status(404).json({ error: "Approval request not found." });
      }
      await aiCeo.persistToFirestore().catch(() => {});
      return res.status(200).json({ ok: true, request: approved });
    }

    return res.status(400).json({ error: `Unknown action: ${action}` });
  } catch (err) {
    return sendError(req, res, err, "Failed to process AI CEO action.");
  }
};
