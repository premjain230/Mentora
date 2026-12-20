import { NextRequest } from "next/server";
import { runNodeHandler } from "../../../lib/nodeHandlerAdapter";

const { applyCors, rateLimit, authenticateRequest, readJsonBody, sendError } = require("../../../server/workspace/common");
const { getOrGrantDailyCredits, getUsageHistory } = require("../../../server/_credits");

export const dynamic = "force-dynamic";

async function handler(req: any, res: any) {
  if (!applyCors(req, res, ["GET", "POST", "OPTIONS"])) return;
  if (!rateLimit(req, res, { name: "credits-api", limit: 30 })) return;

  const decoded = await authenticateRequest(req, res);
  if (!decoded) return;
  const uid = decoded.uid;

  try {
    if (req.method === "GET") {
      const includeHistory = req.query?.history === "1" || req.query?.history === "true";
      const [credits, history] = await Promise.all([
        getOrGrantDailyCredits(uid, decoded),
        includeHistory ? getUsageHistory(uid, Number(req.query?.limit) || 25) : Promise.resolve(undefined),
      ]);
      return res.status(200).json(includeHistory ? { ...credits, history } : credits);
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req);
      if (body?.action === "apply_promo") {
        const code = String(body?.code || "").trim().toUpperCase();
        if (!code || code.length < 3 || code.length > 32) {
          return res.status(400).json({ error: "Please enter a valid promo code." });
        }
        // Server-side promo validation — never trust client-supplied credit amounts.
        return res.status(400).json({ error: "Promo code is invalid or expired." });
      }
      return res.status(400).json({ error: "Unknown credits action." });
    }

    res.setHeader("Allow", "GET, POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  } catch (err) {
    return sendError(req, res, err, "Could not load credits.");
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
