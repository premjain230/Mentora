import { NextRequest, NextResponse } from "next/server";

const { requireJarvisAuth } = require("../../../../server/jarvis/http");
const {
  listReminders,
  createReminder,
  updateReminderStatus,
} = require("../../../../server/jarvis/reminders");

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireJarvisAuth(req);
  if (auth.error) return auth.error;
  try {
    const status = req.nextUrl.searchParams.get("status") || "pending";
    const data = await listReminders(auth.uid, { status });
    return NextResponse.json({ ok: true, ...data });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load reminders." },
      { status: err?.statusCode || 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireJarvisAuth(req);
  if (auth.error) return auth.error;
  try {
    const body = await req.json();
    const res = await createReminder(auth.uid, body || {});
    return NextResponse.json({ ok: true, ...res }, { status: res.created ? 201 : 200 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to create reminder." },
      { status: err?.statusCode || 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireJarvisAuth(req);
  if (auth.error) return auth.error;
  try {
    const body = await req.json();
    const res = await updateReminderStatus(auth.uid, body?.id || "", {
      status: body?.status,
      snoozeHours: Number(body?.snoozeHours) || 0,
    });
    return NextResponse.json({ ok: true, ...res });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update reminder." },
      { status: err?.statusCode || 500 }
    );
  }
}
