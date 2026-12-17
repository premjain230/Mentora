import { NextRequest } from "next/server";
import { runNodeHandler } from "../../../../../lib/nodeHandlerAdapter";

const { handleJarvisRoute } = require("../../../../../server/jarvis/http");

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: { sessionId: string } }
) {
  return runNodeHandler(
    (r: any, s: any) =>
      handleJarvisRoute(r, s, {
        route: "session-detail",
        sessionIdParam: context.params.sessionId,
      }),
    req
  );
}

export async function OPTIONS(req: NextRequest) {
  return runNodeHandler(
    (r: any, s: any) => handleJarvisRoute(r, s, { route: "session-detail" }),
    req
  );
}
