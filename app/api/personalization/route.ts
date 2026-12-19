import { NextRequest } from "next/server";
import { runNodeHandler } from "../../../lib/nodeHandlerAdapter";

const {
  applyCors,
  rateLimit,
  authenticateRequest,
  readJsonBody,
  sendError,
  userRoot,
  serverTs,
  clip,
} = require("../../../server/workspace/common");

export const dynamic = "force-dynamic";

const ALLOWED_STYLES = new Set(["default", "concise", "detailed", "socratic", "professional"]);

async function handler(req: any, res: any) {
  if (!applyCors(req, res, ["GET", "POST", "OPTIONS"])) return;
  if (!rateLimit(req, res, { name: "personalization-api", limit: 30 })) return;

  const decoded = await authenticateRequest(req, res);
  if (!decoded) return;
  const uid = decoded.uid;

  try {
    const ref = userRoot(uid).collection("preferences").doc("personalization");

    if (req.method === "GET") {
      const snap = await ref.get();
      const d = snap.exists ? snap.data() || {} : {};
      return res.status(200).json({
        aboutMe: d.aboutMe || "",
        responsePreferences: d.responsePreferences || "",
        responseStyle: ALLOWED_STYLES.has(d.responseStyle) ? d.responseStyle : "default",
        memoryEnabled: d.memoryEnabled !== false,
        nickname: d.nickname || "",
      });
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const responseStyle = ALLOWED_STYLES.has(body?.responseStyle) ? body.responseStyle : "default";
      const payload = {
        uid,
        aboutMe: clip(body?.aboutMe || "", 1500),
        responsePreferences: clip(body?.responsePreferences || "", 1500),
        responseStyle,
        memoryEnabled: body?.memoryEnabled !== false,
        nickname: clip(body?.nickname || "", 60),
        updatedAt: serverTs(),
      };
      await ref.set(payload, { merge: true });
      return res.status(200).json({ ok: true, ...payload, updatedAt: new Date().toISOString() });
    }

    res.setHeader("Allow", "GET, POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  } catch (err) {
    return sendError(req, res, err, "Could not save personalization settings.");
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
