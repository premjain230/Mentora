const {
  userRoot,
  serverTs,
  clip,
  clipInline,
  toIso,
} = require("./common");

const VALID_WORKSPACES = new Set(["dashboard", "research", "planning", "chat", "library", "study"]);
const VALID_STYLES = new Set(["balanced", "concise", "detailed"]);
const VALID_CITATIONS = new Set(["inline", "apa", "mla"]);

async function handleProfileGet(req, res, decoded) {
  const uid = decoded.uid;
  const root = userRoot(uid);
  const [userSnap, prefSnap, resCount, planCount, chatCount, libCount] = await Promise.all([
    root.get(),
    root.collection("preferences").doc("workspace").get(),
    root.collection("researchProjects").count().get(),
    root.collection("planningProjects").count().get(),
    root.collection("workspaceChats").count().get(),
    root.collection("libraryResources").count().get(),
  ]);

  const u = userSnap.exists ? userSnap.data() : {};
  const p = prefSnap.exists ? prefSnap.data() : {};

  return res.status(200).json({
    profile: {
      uid,
      displayName: u.displayName || u.name || "",
      email: u.email || decoded.email || "",
      headline: u.headline || "",
      occupationRole: u.occupationRole || u.role || "",
      primaryGoal: u.primaryGoal || u.goal || "",
      bio: u.bio || "",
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

    await root.set(updates, { merge: true });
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

module.exports = {
  handleProfileGet,
  handleProfilePost,
};
