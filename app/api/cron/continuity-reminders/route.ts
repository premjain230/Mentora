import { NextRequest, NextResponse } from "next/server";

const { requireCron } = require("../../../../server/_admin");
const {
  processDueContinuityReminders,
} = require("../../../../server/workspace/continuity-reminders");

export const maxDuration = 30;
export const dynamic = "force-dynamic";

async function handleContinuityCron(req: NextRequest) {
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
    const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
    const summary = await processDueContinuityReminders({
      limit: 50,
      dryRun,
      enforceHourWindow: false,
    });
    return NextResponse.json({ ok: true, ...summary });
  } catch (err: any) {
    console.error("[cron/continuity-reminders] error:", err);
    return NextResponse.json(
      { error: "Continuity reminder processing failed." },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleContinuityCron(req);
}

export async function POST(req: NextRequest) {
  return handleContinuityCron(req);
}
