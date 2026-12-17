import { NextRequest, NextResponse } from "next/server";

const {
  verifyUnsubscribeToken,
} = require("../../../../server/workspace/continuity-reminders");
const {
  userRoot,
  serverTs,
  newId,
} = require("../../../../server/workspace/common");
const {
  syncReminderSubscriptionIndex,
} = require("../../../../server/workspace/continuity");

export const dynamic = "force-dynamic";

function renderHtmlPage(title: string, message: string, ok: boolean) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title} — Learning Allied</title>
</head>
<body style="margin:0;padding:40px 16px;background:#07080a;color:#fafafa;font-family:-apple-system,BlinkMacSystemFont,'Inter','Segoe UI',sans-serif;">
  <div style="max-width:480px;margin:48px auto;padding:28px;background:#0e1014;border:1px solid #23262f;border-radius:14px;">
    <div style="font-size:13px;font-weight:600;color:#a1a1aa;margin-bottom:10px;">Learning Allied · Personal Continuity</div>
    <h1 style="margin:0 0 10px;font-size:20px;font-weight:600;">${title}</h1>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#d4d4d8;">${message}</p>
    <a href="/plan" style="display:inline-block;padding:10px 18px;border-radius:8px;background:${ok ? "#fafafa" : "#27272a"};color:${ok ? "#07080a" : "#fafafa"};text-decoration:none;font-size:13.5px;font-weight:600;">
      Return to My Plans
    </a>
  </div>
</body>
</html>`;
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  const verified = verifyUnsubscribeToken(token);
  if (!verified) {
    return new NextResponse(
      renderHtmlPage(
        "Invalid or expired link",
        "This unsubscribe link is invalid or has expired. You can manage your reminder preferences anytime from your My Plans page.",
        false
      ),
      { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }

  try {
    const { uid, planId } = verified;
    const root = userRoot(uid);

    if (planId && planId !== "all") {
      const planRef = root.collection("continuityPlans").doc(planId);
      const snap = await planRef.get();
      if (snap.exists) {
        await planRef.update({
          "reminderSettings.enabled": false,
          updatedAt: serverTs(),
        });
      }
    } else {
      const snap = await root.collection("continuityPlans").get();
      for (const doc of snap.docs) {
        if (doc.data()?.reminderSettings?.enabled === true) {
          await doc.ref.update({
            "reminderSettings.enabled": false,
            updatedAt: serverTs(),
          });
        }
      }
    }

    await syncReminderSubscriptionIndex(uid);

    const logId = newId("ca");
    await root.collection("continuityAnalytics").doc(logId).set({
      id: logId,
      uid,
      eventType: "reminder_unsubscribe",
      planId: planId || "all",
      createdAt: serverTs(),
    });

    return new NextResponse(
      renderHtmlPage(
        "Plan reminders paused",
        "You have been unsubscribed from Personal Continuity plan reminder emails. Your plans and progress remain saved, and you can re-enable reminders anytime.",
        true
      ),
      { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  } catch (err) {
    console.error("[continuity/unsubscribe] error:", err);
    return new NextResponse(
      renderHtmlPage(
        "Could not update preference",
        "Something went wrong while updating your reminder preferences. Please adjust them directly in My Plans.",
        false
      ),
      { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
}
