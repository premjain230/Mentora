import { NextRequest } from "next/server";
import { runNodeHandler } from "../../../../lib/nodeHandlerAdapter";

const handler = require("../../../../server/voice-session-settle");

export const maxDuration = 15;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return runNodeHandler(handler, req);
}

export async function OPTIONS(req: NextRequest) {
  return runNodeHandler(handler, req);
}
