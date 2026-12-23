import { NextRequest } from "next/server";
import { runNodeHandler } from "../../../lib/nodeHandlerAdapter";
import { getSupabaseAdmin, isFirestoreQuotaError } from "../../../lib/supabase-admin";

const { applyCors, rateLimit, authenticateRequest, readJsonBody, sendError } = require("../../../server/workspace/common");
const { getOrGrantDailyCredits, getUsageHistory } = require("../../../server/_credits");

export const dynamic = "force-dynamic";

function buildDefaultCreditFallback(month: string) {
  return {
    plan: "free",
    planLabel: "Free Plan",
    period: "monthly",
    date: month,
    grantedToday: false,
    signupBonusJustGranted: false,
    signupBonusUsd: 3.0,
    tokensPerDollar: 100_000,
    dailyCreditsUsd: 3.0,
    monthlyCreditsUsd: 3.0,
    dailyTokenLimit: 300_000,
    monthlyTokenLimit: 300_000,
    tokensUsed: 0,
    creditsUsedUsd: 0,
    remainingTokens: 300_000,
    monthlyRemainingUsd: 3.0,
    prepaidCreditsUsd: 3.0,
    remainingCreditsUsd: 6.0,
    totalRemainingUsd: 6.0,
    pctRemaining: 100,
    fallback: "supabase",
  };
}

async function saveCreditSnapshot(uid: string, credits: any) {
  const sb = getSupabaseAdmin();
  if (!sb || !credits) return;
  try {
    await sb.from("credit_snapshots").upsert(
      {
        uid,
        plan: String(credits.plan || "free"),
        credit_month: String(credits.date || new Date().toISOString().slice(0, 7)),
        monthly_credits_usd: Number(credits.monthlyCreditsUsd ?? 3),
        monthly_tokens_used: Math.round(Number(credits.tokensUsed ?? 0)),
        prepaid_credits_usd: Number(credits.prepaidCreditsUsd ?? 0),
        signup_bonus_granted: true,
        payload: credits,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "uid" }
    );
  } catch {
    // Best-effort snapshot sync; never block primary response.
  }
}

async function loadCreditSnapshotFallback(uid: string) {
  const month = new Date().toISOString().slice(0, 7);
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  try {
    const { data, error } = await sb
      .from("credit_snapshots")
      .select("payload, credit_month")
      .eq("uid", uid)
      .maybeSingle();
    if (error) return null;
    if (data?.payload && typeof data.payload === "object") {
      return { ...data.payload, fallback: "supabase" };
    }
    return buildDefaultCreditFallback(month);
  } catch {
    return null;
  }
}

async function handler(req: any, res: any) {
  if (!applyCors(req, res, ["GET", "POST", "OPTIONS"])) return;
  if (!rateLimit(req, res, { name: "credits-api", limit: 30 })) return;

  const decoded = await authenticateRequest(req, res);
  if (!decoded) return;
  const uid = decoded.uid;

  try {
    if (req.method === "GET") {
      const includeHistory = req.query?.history === "1" || req.query?.history === "true";
      try {
        const [credits, history] = await Promise.all([
          getOrGrantDailyCredits(uid, decoded),
          includeHistory ? getUsageHistory(uid, Number(req.query?.limit) || 25) : Promise.resolve(undefined),
        ]);
        void saveCreditSnapshot(uid, credits);
        return res.status(200).json(includeHistory ? { ...credits, history } : credits);
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          const fallbackCredits =
            (await loadCreditSnapshotFallback(uid)) ||
            buildDefaultCreditFallback(new Date().toISOString().slice(0, 7));
          return res.status(200).json(includeHistory ? { ...fallbackCredits, history: [] } : fallbackCredits);
        }
        throw err;
      }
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
