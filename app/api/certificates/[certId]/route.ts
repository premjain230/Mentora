import { NextRequest, NextResponse } from "next/server";

const { getPublicCertificate } = require("../../../../server/workspace/course-progress");

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: { certId: string } }
) {
  try {
    const cert = await getPublicCertificate(context.params.certId);
    if (!cert) {
      return NextResponse.json({ error: "Certificate not found or invalid ID." }, { status: 404 });
    }
    return NextResponse.json({ certificate: cert }, { status: 200 });
  } catch (err) {
    console.error("[certificates:verify]", err);
    return NextResponse.json({ error: "Could not verify certificate." }, { status: 500 });
  }
}
