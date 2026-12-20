import { NextRequest, NextResponse } from "next/server";

const { verifyIdToken } = require("../../../../../server/_admin");
const { getGitHubStatus } = require("../../../../../server/integrations/github/service");

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let decoded: any = null;
  try {
    decoded = await verifyIdToken(token);
  } catch {
    decoded = null;
  }
  if (!decoded?.uid) {
    return NextResponse.json({ error: "Invalid or expired authentication token." }, { status: 401 });
  }

  try {
    const status = await getGitHubStatus(decoded.uid);
    return NextResponse.json(status, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Could not retrieve GitHub integration status." },
      { status: err?.statusCode || 500 }
    );
  }
}
