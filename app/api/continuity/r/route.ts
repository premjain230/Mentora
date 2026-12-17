import { NextRequest, NextResponse } from "next/server";

const {
  verifyTrackingParams,
} = require("../../../../server/workspace/continuity-reminders");
const {
  userRoot,
  serverTs,
  isSafeId,
  newId,
} = require("../../../../server/workspace/common");

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const lid = sp.get("lid") || "";
  const uid = sp.get("uid") || "";
  const pid = sp.get("pid") || "";
  const sig = sp.get("sig") || "";

  const origin = req.nextUrl.origin;

  if (
    !isSafeId(lid) ||
    !isSafeId(uid) ||
    !isSafeId(pid) ||
    !verifyTrackingParams({ logId: lid, uid, planId: pid, sig })
  ) {
    return NextResponse.redirect(`${origin}/plan`, 302);
  }

  try {
    const root = userRoot(uid);
    const logRef = root.collection("continuityReminderLogs").doc(lid);
    const logSnap = await logRef.get();

    const firstClick = !logSnap.exists || !logSnap.data()?.clickedAt;
    await logRef.set(
      {
        clickedAt: firstClick ? serverTs() : logSnap.data()?.clickedAt,
        lastClickedAt: serverTs(),
        clickCount: (Number(logSnap.data()?.clickCount) || 0) + 1,
      },
      { merge: true }
    );

    const analyticsId = newId("ca");
    await root.collection("continuityAnalytics").doc(analyticsId).set({
      id: analyticsId,
      uid,
      eventType: "email_click",
      planId: pid,
      reminderLogId: lid,
      uniqueVisit: firstClick,
      createdAt: serverTs(),
    });
  } catch (err) {
    console.warn("[continuity/r] click log skipped:", err);
  }

  return NextResponse.redirect(
    `${origin}/plan/${encodeURIComponent(pid)}?fromReminder=1&lid=${encodeURIComponent(lid)}`,
    302
  );
}
