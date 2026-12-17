import { NextRequest, NextResponse } from "next/server";

const { firestore, serverTs, newId, clipInline } = require("../../../../server/workspace/common");
const { timingSafeEqualStr } = require("../../../../server/_security");

export const dynamic = "force-dynamic";

const SUPPRESS_EVENTS = new Set([
  "hard_bounce",
  "spam",
  "complaint",
  "unsubscribed",
  "blocked",
]);

const TRACKED_EVENTS = new Set([
  "delivered",
  "soft_bounce",
  "hard_bounce",
  "spam",
  "complaint",
  "unsubscribed",
  "blocked",
]);

export async function POST(req: NextRequest) {
  const configuredSecret = process.env.BREVO_WEBHOOK_SECRET || "";
  if (configuredSecret) {
    const provided =
      req.headers.get("x-brevo-secret") ||
      req.nextUrl.searchParams.get("secret") ||
      "";
    if (!timingSafeEqualStr(provided, configuredSecret)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const event = clipInline(body.event, 40).toLowerCase();
  const messageId = clipInline(body["message-id"] || body.messageId, 160);
  const email = clipInline(body.email, 254).toLowerCase();

  if (!TRACKED_EVENTS.has(event)) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  try {
    const db = firestore();
    const evId = newId("bev");
    await db.collection("continuityEmailEvents").doc(evId).set({
      id: evId,
      event,
      messageId: messageId || null,
      emailHash: email ? require("crypto").createHash("sha256").update(email).digest("hex").slice(0, 16) : null,
      reason: clipInline(body.reason || "", 240) || null,
      createdAt: serverTs(),
    });

    if (SUPPRESS_EVENTS.has(event) && email) {
      // Look up recipientUid in emailLogs or continuityEmailSuppressions by email hash
      const snap = await db
        .collection("emailLogs")
        .where("toEmail", "==", email)
        .limit(5)
        .get()
        .catch(() => ({ docs: [] }));

      const uids = new Set<string>();
      for (const doc of snap.docs) {
        const u = doc.data()?.recipientUid;
        if (u) uids.add(String(u));
      }

      for (const uid of Array.from(uids)) {
        await db.collection("continuityEmailSuppressions").doc(uid).set(
          {
            uid,
            suppressed: true,
            reason: event,
            updatedAt: serverTs(),
          },
          { merge: true }
        );
        await db.collection("continuityReminderSubscriptions").doc(uid).set(
          {
            uid,
            enabled: false,
            updatedAt: serverTs(),
          },
          { merge: true }
        );
      }
    }

    return NextResponse.json({ ok: true, event });
  } catch (err) {
    console.error("[continuity/brevo-webhook] error:", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
