import { NextRequest } from "next/server";
import { runNodeHandler } from "../../../../lib/nodeHandlerAdapter";

const handler = require("../../../../server/workspace/router");

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: { domain: string } }
) {
  return runNodeHandler(handler, req, { domain: context.params.domain });
}

export async function POST(
  req: NextRequest,
  context: { params: { domain: string } }
) {
  return runNodeHandler(handler, req, { domain: context.params.domain });
}

export async function OPTIONS(
  req: NextRequest,
  context: { params: { domain: string } }
) {
  return runNodeHandler(handler, req, { domain: context.params.domain });
}
