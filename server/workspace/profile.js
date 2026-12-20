const {
  userRoot,
  firestore,
  serverTs,
  clip,
  clipInline,
  cleanStringArray,
  safeAvatarUrl,
  toIso,
} = require("./common");
const {
  normalizeUsername,
  isValidUsername,
  defaultPrivacy,
  getFriendUids,
  getVerifiedCrucibleStats,
} = require("./social");
const { getUserStreakState, sanitizeTimeZone } = require("./streaks");
const { sendWelcomeEmail } = require("./email");
const { normalizeEmailPreferences } = require("./notification-queue");

const VALID_WORKSPACES = new Set(["dashboard", "research", "planning", "chat", "library", "study"]);
const VALID_STYLES = new Set(["balanced", "concise", "detailed"]);
const VALID_CITATIONS = new Set(["inline", "apa", "mla"]);

function defaultEmailPreferences(raw) {
  return normalizeEmailPreferences(raw);
}

function sanitizeSocialValue(val, maxLen = 180) {
  if (typeof val !== "string") return "";
  const trimmed = val.trim().slice(0, maxLen);
  if (!trimmed) return "";
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return "";
  return clipInline(trimmed, maxLen);
}

function sanitizeSocialLinks(raw) {
  const obj = raw && typeof raw === "object" ? raw : {};
  return {
    linkedin: sanitizeSocialValue(obj.linkedin),
    github: sanitizeSocialValue(obj.github),
    instagram: sanitizeSocialValue(obj.instagram),
    youtube: sanitizeSocialValue(obj.youtube),
  };
}

async function handleProfileGet(req, res, decoded) {
  const uid = decoded.uid;
  const root = userRoot(uid);
  const tzParam = req.query?.tz ? sanitizeTimeZone(req.query.tz) : undefined;

  const [userSnap, prefSnap, resCount, planCount, chatCount, libCount, friendUids] = await Promise.all([
    root.get(),
    root.collection("preferences").doc("workspace").get(),
    root.collection("researchProjects").count().get(),
    root.collection("planningProjects").count().get(),
    root.collection("workspaceChats").count().get(),
    root.collection("libraryResources").count().get(),
    getFriendUids(uid),
  ]);

  const u = userSnap.exists ? userSnap.data() : {};
  const p = prefSnap.exists ? prefSnap.data() : {};

  // Trigger idempotent welcome email once for newly created accounts
  const userEmail = u.email || decoded.email || "";
  if (userEmail && !u.welcomeEmailSent) {
    void sendWelcomeEmail({
      uid,
      email: userEmail,
      displayName: u.displayName || u.name || decoded.name || "Learner",
    }).then((r) => {
      if (r?.sent || r?.reason === "duplicate_suppressed") {
        root.set({ welcomeEmailSent: true }, { merge: true }).catch(() => {});
      }
    }).catch(() => {});
  }

  const [streakState, crucibleStats] = await Promise.all([
    getUserStreakState(uid, tzParam || u.timezone, { skipLostEmail: true }),
    getVerifiedCrucibleStats(uid, u),
  ]);

  return res.status(200).json({
    profile: {
      uid,
      username: u.username || "",
      displayName: u.displayName || u.name || "",
      email: userEmail,
      photoURL: safeAvatarUrl(u.photoURL) || "",
      headline: u.headline || "",
      occupationRole: u.occupationRole || u.role || "",
      primaryGoal: u.primaryGoal || u.goal || "",
      bio: u.bio || "",
      learningInterests: Array.isArray(u.learningInterests) ? u.learningInterests : [],
      skills: Array.isArray(u.skills) ? u.skills : [],
      learningGoals: Array.isArray(u.learningGoals) ? u.learningGoals : [],
      subjects: Array.isArray(u.subjects) ? u.subjects : [],
      socialLinks: sanitizeSocialLinks(u.socialLinks),
      personalizationCompleted: Boolean(u.personalizationCompleted),
      timezone: streakState.timezone,
      friendsCount: friendUids.length,
      crucibleStats,
      streak: streakState,
      privacy: defaultPrivacy(u.privacy),
      emailPreferences: defaultEmailPreferences(u.emailPreferences),
      createdAt: toIso(u.createdAt),
    },
    preferences: {
      theme: p.theme === "dark" || u.themePreference === "dark" ? "dark" : "light",
      defaultWorkspace: VALID_WORKSPACES.has(p.defaultWorkspace) ? p.defaultWorkspace : "dashboard",
      aiResponseStyle: VALID_STYLES.has(p.aiResponseStyle) ? p.aiResponseStyle : "balanced",
      citationFormat: VALID_CITATIONS.has(p.citationFormat) ? p.citationFormat : "inline",
    },
    counts: {
      researchProjects: resCount.data().count,
      planningProjects: planCount.data().count,
      workspaceChats: chatCount.data().count,
      libraryResources: libCount.data().count,
    },
  });
}

async function handleProfilePost(req, res, decoded, body) {
  const uid = decoded.uid;
  const root = userRoot(uid);
  const db = firestore();
  const action = clipInline(body?.action, 40);

  if (action === "update_profile") {
    const updates = { updatedAt: serverTs() };
    if (typeof body.displayName === "string" && body.displayName.trim()) {
      updates.displayName = clipInline(body.displayName, 100);
    }
    if (typeof body.headline === "string") updates.headline = clipInline(body.headline, 160);
    if (typeof body.occupationRole === "string") updates.occupationRole = clipInline(body.occupationRole, 100);
    if (typeof body.primaryGoal === "string") updates.primaryGoal = clipInline(body.primaryGoal, 200);
    if (typeof body.bio === "string") updates.bio = clip(body.bio, 1000);
    if (typeof body.photoURL === "string") {
      updates.photoURL = body.photoURL.trim() ? safeAvatarUrl(body.photoURL) || "" : "";
    }
    if (Array.isArray(body.learningInterests)) {
      updates.learningInterests = cleanStringArray(body.learningInterests, { maxItems: 15, maxLen: 48 });
    }
    if (Array.isArray(body.skills)) {
      updates.skills = cleanStringArray(body.skills, { maxItems: 15, maxLen: 48 });
    }
    if (Array.isArray(body.learningGoals)) {
      updates.learningGoals = cleanStringArray(body.learningGoals, { maxItems: 10, maxLen: 100 });
    }
    if (Array.isArray(body.subjects)) {
      updates.subjects = cleanStringArray(body.subjects, { maxItems: 12, maxLen: 48 });
    }
    if (body.socialLinks && typeof body.socialLinks === "object") {
      updates.socialLinks = sanitizeSocialLinks(body.socialLinks);
    }
    if (typeof body.personalizationCompleted === "boolean") {
      updates.personalizationCompleted = body.personalizationCompleted;
    }
    if (typeof body.timezone === "string" && body.timezone.trim()) {
      updates.timezone = sanitizeTimeZone(body.timezone);
    }

    // Atomic username reservation if username is provided
    if (typeof body.username === "string" && body.username.trim()) {
      const nextUname = normalizeUsername(body.username);
      if (!isValidUsername(nextUname)) {
        return res.status(400).json({
          error: "Username must be 3–24 characters using lowercase letters, numbers, or underscores.",
        });
      }

      await db.runTransaction(async (tx) => {
        const userSnap = await tx.get(root);
        const currentUname = userSnap.exists ? userSnap.data()?.username : null;
        if (currentUname !== nextUname) {
          const unameRef = db.collection("usernames").doc(nextUname);
          const unameSnap = await tx.get(unameRef);
          if (unameSnap.exists && unameSnap.data()?.uid !== uid) {
            throw Object.assign(new Error("That username is already taken."), { statusCode: 409 });
          }
          if (currentUname) {
            tx.delete(db.collection("usernames").doc(currentUname));
          }
          tx.set(unameRef, { uid, createdAt: serverTs() });
          updates.username = nextUname;
        }
        tx.set(root, updates, { merge: true });
      });
    } else {
      await root.set(updates, { merge: true });
    }

    return handleProfileGet(req, res, decoded);
  }

  if (action === "update_privacy") {
    const incoming = body?.privacy || {};
    const nextPrivacy = defaultPrivacy(incoming);
    await root.set({ privacy: nextPrivacy, updatedAt: serverTs() }, { merge: true });
    return handleProfileGet(req, res, decoded);
  }

  if (action === "update_email_preferences") {
    const incoming = body?.emailPreferences || {};
    const nextPrefs = defaultEmailPreferences(incoming);
    await root.set({ emailPreferences: nextPrefs, updatedAt: serverTs() }, { merge: true });
    return handleProfileGet(req, res, decoded);
  }

  if (action === "update_preferences") {
    const prefUpdates = { updatedAt: serverTs() };
    if (body.theme === "light" || body.theme === "dark") {
      prefUpdates.theme = body.theme;
      await root.set({ themePreference: body.theme, updatedAt: serverTs() }, { merge: true });
    }
    if (VALID_WORKSPACES.has(body.defaultWorkspace)) {
      prefUpdates.defaultWorkspace = body.defaultWorkspace;
    }
    if (VALID_STYLES.has(body.aiResponseStyle)) {
      prefUpdates.aiResponseStyle = body.aiResponseStyle;
    }
    if (VALID_CITATIONS.has(body.citationFormat)) {
      prefUpdates.citationFormat = body.citationFormat;
    }

    await root.collection("preferences").doc("workspace").set(prefUpdates, { merge: true });
    return handleProfileGet(req, res, decoded);
  }

  return res.status(400).json({ error: "Unknown profile action." });
}

/**
 * Builds a complete, sanitized profile summary for AI personalization in chat and voice.
 */
async function buildUserProfileContext(uid) {
  if (!uid) return "";
  const root = userRoot(uid);
  const [userSnap, prefSnap, studySnap] = await Promise.all([
    root.get().catch(() => null),
    root.collection("preferences").doc("workspace").get().catch(() => null),
    root.collection("learning").doc("profile").get().catch(() => null),
  ]);

  const u = userSnap?.exists ? userSnap.data() || {} : {};
  const p = prefSnap?.exists ? prefSnap.data() || {} : {};
  const sp = studySnap?.exists ? studySnap.data() || {} : {};

  const lines = [];
  const displayName = clipInline(u.displayName || u.name || "", 100);
  const username = clipInline(u.username || "", 40);
  if (displayName || username) {
    lines.push(`Name: ${displayName || "Learner"}${username ? ` (@${username})` : ""}`);
  }
  if (u.occupationRole || u.role) {
    lines.push(`Role / Occupation: ${clipInline(u.occupationRole || u.role, 100)}`);
  }
  if (u.headline) {
    lines.push(`Headline: ${clipInline(u.headline, 160)}`);
  }
  if (u.primaryGoal || u.goal) {
    lines.push(`Primary Goal: ${clipInline(u.primaryGoal || u.goal, 200)}`);
  }
  if (u.bio) {
    lines.push(`Bio: ${clip(u.bio, 500)}`);
  }
  if (Array.isArray(u.learningInterests) && u.learningInterests.length) {
    lines.push(`Learning Interests: ${u.learningInterests.slice(0, 15).map((x) => clipInline(x, 48)).join(", ")}`);
  }
  if (Array.isArray(u.skills) && u.skills.length) {
    lines.push(`Skills: ${u.skills.slice(0, 15).map((x) => clipInline(x, 48)).join(", ")}`);
  }
  if (Array.isArray(u.learningGoals) && u.learningGoals.length) {
    lines.push(`Learning Goals: ${u.learningGoals.slice(0, 10).map((x) => clipInline(x, 100)).join("; ")}`);
  }
  if (Array.isArray(u.subjects) && u.subjects.length) {
    lines.push(`Subjects: ${u.subjects.slice(0, 12).map((x) => clipInline(x, 48)).join(", ")}`);
  }

  const socials = sanitizeSocialLinks(u.socialLinks);
  const socialParts = [];
  if (socials.linkedin) socialParts.push(`LinkedIn: ${socials.linkedin}`);
  if (socials.github) socialParts.push(`GitHub: ${socials.github}`);
  if (socials.instagram) socialParts.push(`Instagram: ${socials.instagram}`);
  if (socials.youtube) socialParts.push(`YouTube: ${socials.youtube}`);
  if (socialParts.length) {
    lines.push(`Social & Creator Profiles: ${socialParts.join(" | ")}`);
  }

  // Academic / Study Profile if configured
  const studyParts = [];
  if (sp.countryName || sp.country) studyParts.push(`Country: ${clipInline(sp.countryName || sp.country, 60)}`);
  if (sp.trackName || sp.curriculum) studyParts.push(`Track: ${clipInline(sp.trackName || sp.curriculum, 80)}`);
  if (sp.grade || sp.gradeLabel) studyParts.push(`Grade/Level: ${clipInline(sp.gradeLabel || sp.grade, 40)}`);
  if (sp.examTarget) studyParts.push(`Exam Target: ${clipInline(sp.examTarget, 80)}`);
  if (Array.isArray(sp.subjects) && sp.subjects.length) {
    studyParts.push(`Study Subjects: ${sp.subjects.slice(0, 10).map((x) => clipInline(x, 48)).join(", ")}`);
  }
  if (studyParts.length) {
    lines.push(`Academic Profile: ${studyParts.join(" | ")}`);
  }

  // Verified Live Practice & Streak context
  if (u.crucibleStats && typeof u.crucibleStats.highestScore === "number") {
    lines.push(
      `Live Practice: ${u.crucibleStats.completedCount || 0} completed, Best Score ${u.crucibleStats.highestScore}/100${
        u.crucibleStats.bestCategoryLabel ? ` (${clipInline(u.crucibleStats.bestCategoryLabel, 60)})` : ""
      }`
    );
  }
  if (u.streak && (u.streak.currentStreak || u.streak.longestStreak)) {
    lines.push(`Learning Streak: ${u.streak.currentStreak || 0} days current (${u.streak.longestStreak || 0} days longest)`);
  }
  if (u.timezone) {
    lines.push(`Timezone: ${clipInline(u.timezone, 60)}`);
  }

  // AI Response Preferences
  const aiStyle = VALID_STYLES.has(p.aiResponseStyle) ? p.aiResponseStyle : "balanced";
  const citeFmt = VALID_CITATIONS.has(p.citationFormat) ? p.citationFormat : "inline";
  lines.push(`Preferred AI Response Style: ${aiStyle} | Citation Format: ${citeFmt}`);

  if (!lines.length) return "";
  return `<user_profile>\n${lines.join("\n")}\n</user_profile>`;
}

module.exports = {
  handleProfileGet,
  handleProfilePost,
  buildUserProfileContext,
};
