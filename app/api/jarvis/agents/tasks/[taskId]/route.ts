import { NextRequest } from "next/server";
import { runNodeHandler } from "../../../../../../lib/nodeHandlerAdapter";

const { handleJarvisRoute } = require("../../../../../../server/jarvis/http");

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: { taskId: string } }
) {
  return runNodeHandler(
    (r: any, s: any) => handleJarvisRoute(r, s, { route: "agents/task", sessionIdParam: context.params.taskId }),
    req
  );
}

export async function POST(
  req: NextRequest,
  context: { params: { taskId: string } }
) {
  return runNodeHandler(
    (r: any, s: any) => handleJarvisRoute(r, s, { route: "agents/task", sessionIdParam: context.params.taskId }),
    req
  );
}

export async function OPTIONS(
  req: NextRequest,
  context: { params: { taskId: string } }
) {
  return runNodeHandler(
    (r: any, s: any) => handleJarvisRoute(r, s, { route: "agents/task", sessionIdParam: context.params.taskId }),
    req
  );
}
