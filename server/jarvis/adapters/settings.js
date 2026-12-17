/**
 * JARVIS Personal Context Engine — Settings Adapter
 *
 * Manages saved workspace preferences, JARVIS voice/subtitle preferences,
 * and safe notification settings. Sensitive security actions (password, email,
 * billing, account deletion) are blocked from AI mutation.
 */

const { userRoot, serverTs, clipInline } = require("../../workspace/common");
const { defaultPrivacy } = require("../../workspace/social");
const { normalizeEmailPreferences } = require("../../workspace/notification-queue");

const VALID_WORKSPACES = new Set(["dashboard", "research", "planning", "chat", "library", "study", "jarvis"]);
const VALID_STYLES = new Set(["balanced", "concise", "detailed"]);
const VALID_CITATIONS = new Set(["inline", "apa", "mla"]);
const VALID_VOICES = new Set(["Puck", "Charon", "Kore", "Fenrir", "Aoede"]);
const VALID_MODES = new Set(["hybrid", "voice", "text"]);

function normalizeJarvisPreferences(raw = {}) {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    preferredVoice: VALID_VOICES.has(r.preferredVoice) ? r.preferredVoice : "Puck",
    speechEnabled: r.speechEnabled !== false,
    subtitlesEnabled: r.subtitlesEnabled !== false,
    preferredInteractionMode: VALID_MODES.has(r.preferredInteractionMode) ? r.preferredInteractionMode : "hybrid",
    personalizationEnabled: r.personalizationEnabled !== false,
  };
}

async function getUserSettings(uid) {
  const root = userRoot(uid);
  const [userSnap, prefSnap, jarvisPrefSnap] = await Promise.all([
    root.get().catch(() => null),
    root.collection("preferences").doc("workspace").get().catch(() => null),
    root.collection("jarvisPreferences").doc("default").get().catch(() => null),
  ]);

  const u = userSnap?.exists ? userSnap.data() || {} : {};
  const p = prefSnap?.exists ? prefSnap.data() || {} : {};
  const jp = jarvisPrefSnap?.exists ? jarvisPrefSnap.data() || {} : {};

  return {
    workspacePreferences: {
      theme: p.theme === "dark" || u.themePreference === "dark" ? "dark" : "light",
      defaultWorkspace: VALID_WORKSPACES.has(p.defaultWorkspace) ? p.defaultWorkspace : "dashboard",
      aiResponseStyle: VALID_STYLES.has(p.aiResponseStyle) ? p.aiResponseStyle : "balanced",
      citationFormat: VALID_CITATIONS.has(p.citationFormat) ? p.citationFormat : "inline",
    },
    jarvisPreferences: normalizeJarvisPreferences(jp),
    privacy: defaultPrivacy(u.privacy),
    emailPreferences: normalizeEmailPreferences(u.emailPreferences),
    href: "/settings",
  };
}

async function updateUserSettings(uid, updatesInput = {}) {
  if (
    updatesInput.password !== undefined ||
    updatesInput.email !== undefined ||
    updatesInput.deleteAccount !== undefined ||
    updatesInput.billing !== undefined
  ) {
    throw Object.assign(
      new Error("Account security and billing changes require independent verification on the Settings page."),
      { statusCode: 403 }
    );
  }

  const root = userRoot(uid);
  const changed = [];

  const wsPatch = {};
  if (updatesInput.theme === "light" || updatesInput.theme === "dark") {
    wsPatch.theme = updatesInput.theme;
    await root.set({ themePreference: updatesInput.theme, updatedAt: serverTs() }, { merge: true });
    changed.push("theme");
  }
  if (VALID_WORKSPACES.has(updatesInput.defaultWorkspace)) {
    wsPatch.defaultWorkspace = updatesInput.defaultWorkspace;
    changed.push("defaultWorkspace");
  }
  if (VALID_STYLES.has(updatesInput.aiResponseStyle)) {
    wsPatch.aiResponseStyle = updatesInput.aiResponseStyle;
    changed.push("aiResponseStyle");
  }
  if (VALID_CITATIONS.has(updatesInput.citationFormat)) {
    wsPatch.citationFormat = updatesInput.citationFormat;
    changed.push("citationFormat");
  }
  if (Object.keys(wsPatch).length > 0) {
    wsPatch.updatedAt = serverTs();
    await root.collection("preferences").doc("workspace").set(wsPatch, { merge: true });
  }

  const jarvisPatch = {};
  if (VALID_VOICES.has(updatesInput.preferredVoice)) {
    jarvisPatch.preferredVoice = updatesInput.preferredVoice;
    changed.push("preferredVoice");
  }
  if (typeof updatesInput.speechEnabled === "boolean") {
    jarvisPatch.speechEnabled = updatesInput.speechEnabled;
    changed.push("speechEnabled");
  }
  if (typeof updatesInput.subtitlesEnabled === "boolean") {
    jarvisPatch.subtitlesEnabled = updatesInput.subtitlesEnabled;
    changed.push("subtitlesEnabled");
  }
  if (VALID_MODES.has(updatesInput.preferredInteractionMode)) {
    jarvisPatch.preferredInteractionMode = updatesInput.preferredInteractionMode;
    changed.push("preferredInteractionMode");
  }
  if (typeof updatesInput.personalizationEnabled === "boolean") {
    jarvisPatch.personalizationEnabled = updatesInput.personalizationEnabled;
    changed.push("personalizationEnabled");
  }
  if (Object.keys(jarvisPatch).length > 0) {
    jarvisPatch.updatedAt = serverTs();
    await root.collection("jarvisPreferences").doc("default").set(jarvisPatch, { merge: true });
  }

  if (updatesInput.emailPreferences && typeof updatesInput.emailPreferences === "object") {
    const existing = await root.get().catch(() => null);
    const merged = normalizeEmailPreferences({
      ...(existing?.data()?.emailPreferences || {}),
      ...updatesInput.emailPreferences,
    });
    await root.set({ emailPreferences: merged, updatedAt: serverTs() }, { merge: true });
    changed.push("emailPreferences");
  }

  if (changed.length === 0) {
    throw Object.assign(new Error("No permitted settings fields were provided."), { statusCode: 400 });
  }

  const fresh = await getUserSettings(uid);
  return {
    verified: true,
    changedFields: changed,
    ...fresh,
  };
}

module.exports = {
  VALID_VOICES,
  VALID_MODES,
  normalizeJarvisPreferences,
  getUserSettings,
  updateUserSettings,
};
