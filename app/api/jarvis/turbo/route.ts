import { NextRequest, NextResponse } from "next/server";

const { runNodeHandler } = require("../../../../lib/nodeHandlerAdapter");
const {
  applyCors,
  rateLimit,
  readJsonBody,
  authenticateRequest,
} = require("../../../../server/workspace/common");
const turbo = require("../../../../server/jarvis/turbo");

export const maxDuration = 60;
export const dynamic = "force-dynamic";

async function handler(req: any, res: any) {
  if (!applyCors(req, res, ["GET", "POST", "OPTIONS"])) return;
  if (!rateLimit(req, res, { name: "jarvis-turbo", limit: 30 })) return;

  const decoded = await authenticateRequest(req, res);
  if (!decoded) return;
  const uid = decoded.uid;

  try {
    if (req.method === "GET") {
      const overview = await turbo.getTurboOverview(uid);
      return res.status(200).json({ ok: true, ...overview });
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const action = String(body?.action || "").trim().toLowerCase();

      if (action === "enable") {
        const config = await turbo.enableTurbo(uid, body || {});
        return res.status(200).json({ ok: true, config });
      }
      if (action === "pause") {
        const config = await turbo.pauseTurbo(uid);
        return res.status(200).json({ ok: true, config });
      }
      if (action === "resume") {
        const config = await turbo.resumeTurbo(uid);
        return res.status(200).json({ ok: true, config });
      }
      if (action === "stop") {
        const config = await turbo.stopTurbo(uid);
        return res.status(200).json({ ok: true, config });
      }
      if (action === "update_permissions") {
        const result = await turbo.updateTurboPermissions(uid, body || {});
        return res.status(200).json({ ok: true, ...result });
      }
      if (action === "create_goal" || action === "update_goal") {
        const goal = await turbo.createOrUpdateTurboGoal(uid, body || {});
        return res.status(200).json({ ok: true, goal });
      }
      if (action === "decide_approval") {
        const result = await turbo.decideTurboApproval(uid, body?.approvalId, {
          decision: body?.decision,
          note: body?.note || "",
        });
        return res.status(200).json({ ok: true, ...result });
      }
      if (action === "run_cycle") {
        const result = await turbo.runTurboPlanningCycle(uid, {
          trigger: "manual",
          timeZone: body?.timeZone || null,
          goalId: body?.goalId || null,
          decoded,
          force: body?.force === true,
        });
        return res.status(200).json({ ok: !result.error, ...result });
      }

      return res.status(400).json({ error: `Unknown Turbo action: ${action || "(missing)"}` });
    }

    return res.status(405).json({ error: "Method not allowed." });
  } catch (err: any) {
    return res.status(err?.statusCode || 500).json({
      error: err?.message || "Jarvis Turbo request failed.",
    });
  }
}

export async function GET(req: NextRequest) {
  return runNodeHandler(handler, req);
}

export async function POST(req: NextRequest) {
  return runNodeHandler(handler, req);
}

export async function OPTIONS(req: NextRequest) {
  return runNodeHandler(handler, req);
}
