import { NextRequest, NextResponse } from "next/server";

const { requireAdmin } = require("../../../../server/_admin");
const { checkBrevoDomainHealth, SENDER_EMAIL, SENDER_NAME } = require("../../../../server/workspace/email");
const { firestore } = require("../../../../server/workspace/common");

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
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

  const admin = await requireAdmin(mockReq, mockRes);
  if (!admin) {
    return NextResponse.json(body || { error: "Forbidden" }, { status: statusCode });
  }

  try {
    const [domainHealth, eventsSnap] = await Promise.all([
      checkBrevoDomainHealth("learningallied.world"),
      firestore()
        .collection("continuityEmailEvents")
        .orderBy("createdAt", "desc")
        .limit(200)
        .get()
        .catch(() => ({ docs: [] })),
    ]);

    const counts: Record<string, number> = {};
    for (const d of eventsSnap.docs) {
      const ev = String(d.data()?.event || "unknown");
      counts[ev] = (counts[ev] || 0) + 1;
    }

    return NextResponse.json({
      ok: true,
      sender: { name: SENDER_NAME, email: SENDER_EMAIL },
      domainHealth,
      recentEvents: counts,
    });
  } catch (err) {
    console.error("[continuity/email-health] error:", err);
    return NextResponse.json({ error: "Health check failed" }, { status: 500 });
  }
}
