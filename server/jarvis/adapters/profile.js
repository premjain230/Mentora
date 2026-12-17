/**
 * JARVIS Personal Context Engine — Profile Adapter
 *
 * Reads and safely updates only user-editable profile fields.
 * Protected fields (uid, email, isPro, isAdmin, role, crucibleStats, streak, etc.)
 * can never be modified via JARVIS.
 */

const {
  userRoot,
  serverTs,
  clip,
  clipInline,
  cleanStringArray,
  toIso,
} = require("../../workspace/common");
const { getFriendUids, getVerifiedCrucibleStats } = require("../../workspace/social");
const { getUserStreakState, sanitizeTimeZone } = require("../../workspace/streaks");

async function getUserProfile(uid) {
  const root = userRoot(uid);
  const [userSnap, studySnap, friendUids] = await Promise.all([
    root.get(),
    root.collection("learning").doc("profile").get().catch(() => null),
    getFriendUids(uid).catch(() => []),
  ]);

  const u = userSnap.exists ? userSnap.data() || {} : {};
  const sp = studySnap?.exists ? studySnap.data() || {} : {};
  const [streak, crucibleStats] = await Promise.all([
    getUserStreakState(uid, u.timezone, { skipLostEmail: true }).catch(() => null),
    getVerifiedCrucibleStats(uid, u).catch(() => null),
  ]);

  return {
    profile: {
      uid,
      username: u.username || "",
      displayName: u.displayName || u.name || "",
      headline: u.headline || "",
      occupationRole: u.occupationRole || u.role || "",
      primaryGoal: u.primaryGoal || u.goal || "",
      bio: u.bio || "",
      learningInterests: Array.isArray(u.learningInterests) ? u.learningInterests : [],
      skills: Array.isArray(u.skills) ? u.skills : [],
      learningGoals: Array.isArray(u.learningGoals) ? u.learningGoals : [],
      subjects: Array.isArray(u.subjects) ? u.subjects : [],
      exam: sp.trackName || u.exam || "",
      timezone: streak?.timezone || u.timezone || "UTC",
      friendsCount: friendUids.length,
      streak,
      crucibleStats,
      createdAt: toIso(u.createdAt),
    },
    href: "/profile",
  };
}

async function updateUserProfile(uid, updatesInput = {}) {
  const root = userRoot(uid);
  const updates = { updatedAt: serverTs() };
  const changedFields = [];

  if (typeof updatesInput.displayName === "string" && updatesInput.displayName.trim()) {
    updates.displayName = clipInline(updatesInput.displayName, 100);
    changedFields.push("displayName");
  }
  if (typeof updatesInput.headline === "string") {
    updates.headline = clipInline(updatesInput.headline, 160);
    changedFields.push("headline");
  }
  if (typeof updatesInput.occupationRole === "string") {
    updates.occupationRole = clipInline(updatesInput.occupationRole, 100);
    changedFields.push("occupationRole");
  }
  if (typeof updatesInput.primaryGoal === "string") {
    updates.primaryGoal = clipInline(updatesInput.primaryGoal, 200);
    changedFields.push("primaryGoal");
  }
  if (typeof updatesInput.bio === "string") {
    updates.bio = clip(updatesInput.bio, 1000);
    changedFields.push("bio");
  }
  if (Array.isArray(updatesInput.learningInterests)) {
    updates.learningInterests = cleanStringArray(updatesInput.learningInterests, { maxItems: 15, maxLen: 48 });
    changedFields.push("learningInterests");
  }
  if (Array.isArray(updatesInput.skills)) {
    updates.skills = cleanStringArray(updatesInput.skills, { maxItems: 15, maxLen: 48 });
    changedFields.push("skills");
  }
  if (Array.isArray(updatesInput.learningGoals)) {
    updates.learningGoals = cleanStringArray(updatesInput.learningGoals, { maxItems: 10, maxLen: 100 });
    changedFields.push("learningGoals");
  }
  if (Array.isArray(updatesInput.subjects)) {
    updates.subjects = cleanStringArray(updatesInput.subjects, { maxItems: 12, maxLen: 48 });
    changedFields.push("subjects");
  }
  if (typeof updatesInput.timezone === "string" && updatesInput.timezone.trim()) {
    updates.timezone = sanitizeTimeZone(updatesInput.timezone);
    changedFields.push("timezone");
  }

  if (changedFields.length === 0) {
    throw Object.assign(new Error("No permitted profile fields were provided to update."), {
      statusCode: 400,
    });
  }

  await root.set(updates, { merge: true });
  const fresh = await getUserProfile(uid);
  return {
    verified: true,
    changedFields,
    ...fresh,
  };
}

module.exports = {
  getUserProfile,
  updateUserProfile,
};
