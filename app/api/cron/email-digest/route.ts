import { NextRequest, NextResponse } from "next/server";

const { requireCron } = require("../../../../server/_admin");
const { processDueDigests } = require("../../../../server/workspace/notification-queue");
const { processDueContinuityReminders } = require("../../../../server/workspace/continuity-reminders");

export const maxDuration = 30;
export const dynamic = "force-dynamic";

async function handleDigestCron(req: NextRequest) {
  // Build minimal Node-style req/res shim for requireCron
  let statusCode = 200;
  let body: any = null;
  const mockReq = {
    headers: Object.fromEntries(req.headers.entries()),
    method: req.method,
  };
  const mockRes = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(data: any) {
      body = data;
      return this;
    },
  };

  if (!requireCron(mockReq, mockRes)) {
    return NextResponse.json(body || { error: "Unauthorized" }, { status: statusCode });
  }

  try {
    const results = await processDueDigests({ limit: 40 });
    const continuityReminders = await processDueContinuityReminders({ limit: 40 }).catch((e: any) => ({
      error: e?.message || "continuity_reminder_error",
    }));
    return NextResponse.json({
      ok: true,
      processed: results.length,
      results,
      continuityReminders,
    });
  } catch (err: any) {
    console.error("[cron/email-digest] error:", err);
    return NextResponse.json({ error: "Digest processing failed." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return handleDigestCron(req);
}

export async function POST(req: NextRequest) {
  return handleDigestCron(req);
}
