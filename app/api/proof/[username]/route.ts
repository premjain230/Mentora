import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const common = require("../../../../server/workspace/common");
const social = require("../../../../server/workspace/social");

function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes(".")) return `https://${trimmed}`;
  return null;
}

export async function GET(
  _req: NextRequest,
  context: { params: { username: string } }
) {
  try {
    const rawIdentifier = decodeURIComponent(context.params.username || "").trim();
    if (!rawIdentifier) {
      return NextResponse.json({ error: "Missing username." }, { status: 400 });
    }

    const db = common.firestore();
    const normalized = social.normalizeUsername(rawIdentifier);
    let targetUid = "";

    if (normalized && social.isValidUsername(normalized)) {
      const unameSnap = await db.collection("usernames").doc(normalized).get();
      if (unameSnap.exists) {
        targetUid = String(unameSnap.data()?.uid || "");
      }
    }

    if (!targetUid && common.isSafeId(rawIdentifier)) {
      targetUid = rawIdentifier;
    }

    if (!targetUid || !common.isSafeId(targetUid)) {
      return NextResponse.json({ error: "Proof-of-Work profile not found." }, { status: 404 });
    }

    const root = common.userRoot(targetUid);
    const [userSnap, skillProjectsSnap, masterySnap, studiosSnap] = await Promise.all([
      root.get(),
      root.collection("skillProjects").orderBy("updatedAt", "desc").limit(12).get().catch(() => null),
      root.collection("learning").doc("mastery").get().catch(() => null),
      root.collection("skillStudios").orderBy("updatedAt", "desc").limit(8).get().catch(() => null),
    ]);

    if (!userSnap.exists) {
      return NextResponse.json({ error: "Proof-of-Work profile not found." }, { status: 404 });
    }

    const u = userSnap.data() || {};
    const privacy = social.defaultPrivacy(u.privacy);

    if (privacy.profileVisibility === "private") {
      return NextResponse.json(
        { error: "This Proof-of-Work profile is set to private." },
        { status: 403 }
      );
    }

    const crucibleStats = await social.getVerifiedCrucibleStats(targetUid, u).catch(() => ({
      highestScore: null,
      completedCount: 0,
      bestCategoryLabel: null,
    }));

    const streak = u.streak && typeof u.streak === "object"
      ? {
          currentStreak: Number(u.streak.currentStreak || 0),
          longestStreak: Number(u.streak.longestStreak || 0),
        }
      : { currentStreak: 0, longestStreak: 0 };

    const projects = (skillProjectsSnap?.docs || []).map((docSnap: any) => {
      const d = docSnap.data() || {};
      const defendedLive =
        d.defendedLive === true ||
        (crucibleStats.highestScore !== null && crucibleStats.highestScore >= 75);
      return {
        id: docSnap.id,
        title: String(d.title || "Untitled Project").slice(0, 120),
        runtimeType: String(d.runtimeType || "code").slice(0, 40),
        defendedLive,
        updatedAt: common.toIso(d.updatedAt),
      };
    });

    const studios = (studiosSnap?.docs || []).map((docSnap: any) => {
      const d = docSnap.data() || {};
      return {
        id: docSnap.id,
        skillName: String(d.skillName || d.title || "Skill Track").slice(0, 80),
        masteryPct: Math.min(100, Math.max(0, Number(d.masteryPct || 0))),
        updatedAt: common.toIso(d.updatedAt),
      };
    });

    let masteredConceptsCount = 0;
    if (masterySnap?.exists) {
      const mData = masterySnap.data() || {};
      const concepts = mData.concepts && typeof mData.concepts === "object" ? mData.concepts : {};
      masteredConceptsCount = Object.values(concepts).filter(
        (c: any) => c && (c.mastered === true || Number(c.score || 0) >= 80)
      ).length;
    }

    const completedLessonsCount = Number(u.completedLessonsCount || u.skillsSummary?.completedLessonsCount || 0);

    const achievements: Array<{ id: string; title: string; detail: string }> = [];
    if (crucibleStats.highestScore !== null && crucibleStats.highestScore >= 80) {
      achievements.push({
        id: "crucible_ace",
        title: "Live Practice Standout",
        detail: `Verified score of ${crucibleStats.highestScore}/100${crucibleStats.bestCategoryLabel ? ` in ${crucibleStats.bestCategoryLabel}` : ""}.`,
      });
    } else if (crucibleStats.completedCount > 0) {
      achievements.push({
        id: "crucible_runner",
        title: "Active Interview Rehearser",
        detail: `Completed ${crucibleStats.completedCount} live AI practice session${crucibleStats.completedCount === 1 ? "" : "s"}.`,
      });
    }
    if (streak.longestStreak >= 7) {
      achievements.push({
        id: "streak_builder",
        title: "Consistent Learner",
        detail: `Maintained a verified ${streak.longestStreak}-day learning streak.`,
      });
    }
    if (projects.length > 0) {
      achievements.push({
        id: "code_builder",
        title: "Hands-On Builder",
        detail: `Built ${projects.length} project${projects.length === 1 ? "" : "s"} in Code Studio.`,
      });
    }
    if (masteredConceptsCount > 0) {
      achievements.push({
        id: "concept_master",
        title: "Concept Mastery",
        detail: `Mastered ${masteredConceptsCount} core concept${masteredConceptsCount === 1 ? "" : "s"}.`,
      });
    }

    const rawSocial = u.socialLinks && typeof u.socialLinks === "object" ? u.socialLinks : {};
    const socialLinks = {
      linkedin: sanitizeExternalUrl(rawSocial.linkedin),
      github: rawSocial.github
        ? sanitizeExternalUrl(
            String(rawSocial.github).startsWith("@")
              ? `https://github.com/${String(rawSocial.github).slice(1)}`
              : !String(rawSocial.github).includes(".")
                ? `https://github.com/${String(rawSocial.github)}`
                : String(rawSocial.github)
          )
        : null,
      instagram: rawSocial.instagram
        ? sanitizeExternalUrl(
            String(rawSocial.instagram).startsWith("@")
              ? `https://instagram.com/${String(rawSocial.instagram).slice(1)}`
              : String(rawSocial.instagram)
          )
        : null,
      youtube: sanitizeExternalUrl(rawSocial.youtube),
    };

    return NextResponse.json({
      proof: {
        username: u.username || normalized || null,
        displayName: String(u.displayName || u.name || "Learning Allied Member").slice(0, 100),
        photoURL: common.safeAvatarUrl(u.photoURL) || null,
        headline: String(u.headline || "").slice(0, 160),
        occupationRole: String(u.occupationRole || u.role || "").slice(0, 100),
        primaryGoal: String(u.primaryGoal || u.goal || "").slice(0, 200),
        bio: String(u.bio || "").slice(0, 1000),
        skills: Array.isArray(u.skills) ? u.skills.slice(0, 20) : [],
        learningInterests: Array.isArray(u.learningInterests) ? u.learningInterests.slice(0, 15) : [],
        learningGoals: Array.isArray(u.learningGoals) ? u.learningGoals.slice(0, 10) : [],
        socialLinks,
        stats: {
          highestScore: crucibleStats.highestScore,
          bestCategoryLabel: crucibleStats.bestCategoryLabel,
          completedSimulationsCount: crucibleStats.completedCount,
          currentStreak: streak.currentStreak,
          longestStreak: streak.longestStreak,
          projectsCount: projects.length,
          masteredConceptsCount,
          completedLessonsCount,
        },
        projects,
        studios,
        achievements,
        memberSince: common.toIso(u.createdAt),
        verifiedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error("Proof-of-Work API error:", err);
    return NextResponse.json({ error: "Could not load Proof-of-Work profile." }, { status: 500 });
  }
}
