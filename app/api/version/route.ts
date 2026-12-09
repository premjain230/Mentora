import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const DEFAULT_ANNOUNCEMENTS = [
  {
    id: "learning-allied-rebrand",
    type: "feature",
    title: "Welcome to Learning Allied",
    description:
      "Aquila is now Learning Allied — same progress, same syllabus, ship-ready polish: unified brand, premium dark/light themes, reliable auth, responsive web + mobile as one product.",
    icon: "sparkles",
    releaseDate: "2026-09-24",
    url: "https://www.learningallied.world/",
    appPath: null,
  },
  {
    id: "study-session",
    type: "feature",
    title: "AI Study Sessions",
    description:
      "Focus on any topic with a guided study session — goals, key concepts, practice questions and a timer. Start one from the app or website.",
    icon: "timer",
    releaseDate: "2026-08-10",
    url: "https://study.learningallied.world/study-session",
    appPath: null,
  },
];

function parseAnnouncements(): typeof DEFAULT_ANNOUNCEMENTS {
  const raw = process.env.LEARNING_ALLIED_ANNOUNCEMENTS ?? process.env.AQUILA_ANNOUNCEMENTS;
  if (!raw) return DEFAULT_ANNOUNCEMENTS;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_ANNOUNCEMENTS;
  } catch (err) {
    console.warn("[version] Invalid announcements JSON env var; using defaults.", err);
    return DEFAULT_ANNOUNCEMENTS;
  }
}

export async function GET() {
  try {
    const latest = process.env.LEARNING_ALLIED_LATEST_VERSION ?? process.env.AQUILA_LATEST_VERSION ?? "10";
    const minimum = process.env.LEARNING_ALLIED_MINIMUM_VERSION ?? process.env.AQUILA_MINIMUM_VERSION ?? "1";
    const dlUrl = process.env.LEARNING_ALLIED_DOWNLOAD_URL ?? process.env.AQUILA_DOWNLOAD_URL ?? "https://github.com/premjain230/Mentora/releases/download/v1.1.0/app-release.apk";
    const notesDefault =
      "What's new in v1.1.0 (Learning Allied): complete rebrand Aquila → Learning Allied, ship-ready polish — unified web+mobile design system, premium dark/light themes with no flash, reliable theme persistence, hardened auth/session, Firestore safety, responsive polish (320-430px phones, tablets, safe areas, 44px targets), navigation/a11y fixes, update-available flow, and updated mobile build (1.1.0+10).";

    return NextResponse.json({
      latestVersion: latest,
      minimumVersion: minimum,
      downloadUrl: dlUrl,
      notes: process.env.LEARNING_ALLIED_UPDATE_NOTES ?? process.env.AQUILA_UPDATE_NOTES ?? notesDefault,
      announcements: parseAnnouncements(),
    });
  } catch (error: any) {
    console.error("Version route error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
