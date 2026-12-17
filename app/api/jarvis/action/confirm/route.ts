import { NextRequest } from "next/server";
import { runNodeHandler } from "../../../../../lib/nodeHandlerAdapter";

const { handleJarvisRoute } = require("../../../../../server/jarvis/http");

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  return runNodeHandler((r: any, s: any) => handleJarvisRoute(r, s, { route: "action/confirm" }), req);
}

export async function OPTIONS(req: NextRequest) {
  return runNodeHandler((r: any, s: any) => handleJarvisRoute(r, s, { route: "action/confirm" }), req);
}
