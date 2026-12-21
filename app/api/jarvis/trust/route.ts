import { NextRequest, NextResponse } from "next/server";

const { requireJarvisAuth } = require("../../../../server/jarvis/http");
const {
  listAutomationRules,
  upsertAutomationRule,
  listActionLogs,
} = require("../../../../server/jarvis/trust-gate");

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireJarvisAuth(req);
  if (auth.error) return auth.error;
  try {
    const [rules, logs] = await Promise.all([
      listAutomationRules(auth.uid),
      listActionLogs(auth.uid, { limit: 40 }),
    ]);
    return NextResponse.json({ ok: true, rules, actions: logs.actions });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load trust settings." },
      { status: err?.statusCode || 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireJarvisAuth(req);
  if (auth.error) return auth.error;
  try {
    const body = await req.json();
    const rule = await upsertAutomationRule(auth.uid, body || {});
    return NextResponse.json({ ok: true, rule });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update automation rule." },
      { status: err?.statusCode || 500 }
    );
  }
}
