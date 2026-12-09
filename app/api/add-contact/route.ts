import { NextRequest, NextResponse } from "next/server";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RATE_WINDOW_MS = 60_000;
const contactRateMap = new Map<string, { start: number; count: number }>();

function checkContactRate(req: NextRequest): boolean {
  const forwarded = req.headers.get("x-forwarded-for");
  const ip =
    (forwarded ? forwarded.split(",")[0]?.trim() : "") ||
    req.headers.get("x-real-ip")?.trim() ||
    req.ip ||
    "unknown";
  const now = Date.now();
  if (contactRateMap.size > 500) {
    contactRateMap.forEach((v, k) => {
      if (now - v.start > RATE_WINDOW_MS * 2) contactRateMap.delete(k);
    });
  }
  const entry = contactRateMap.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    contactRateMap.set(ip, { start: now, count: 1 });
    return true;
  }
  if (entry.count >= 10) return false;
  entry.count += 1;
  return true;
}

export async function POST(req: NextRequest) {
  if (!checkContactRate(req)) {
    return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const rawEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
      return NextResponse.json({ error: "A valid email address is required." }, { status: 400 });
    }

    const cleanName =
      typeof body?.name === "string"
        ? body.name.replace(/[<>]/g, "").trim().slice(0, 100) || "Student"
        : "Student";

    const apiKey = process.env.BREVO_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ success: true, message: "Contact service not configured (skipped)" });
    }

    const response = await fetch("https://api.brevo.com/v3/contacts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        email: rawEmail,
        attributes: {
          FIRSTNAME: cleanName,
        },
        listIds: [3],
        updateEnabled: false,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      // 400 duplicate_parameter when updateEnabled is false means contact already exists.
      const errData = await response.json().catch(() => null);
      if (response.status === 400 && errData?.code === "duplicate_parameter") {
        return NextResponse.json({ success: true, message: "Already subscribed" });
      }
      console.warn("[add-contact] Brevo returned", response.status);
      return NextResponse.json(
        { error: "Could not register contact right now." },
        { status: response.status >= 500 ? 502 : 400 }
      );
    }

    return NextResponse.json({ success: true, message: "Added to Brevo" });
  } catch (error: any) {
    console.error("Add contact error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
