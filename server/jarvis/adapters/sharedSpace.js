/**
 * JARVIS Personal Context Engine — Shared Space Adapter
 *
 * Strictly enforces Shared Space membership (`requireMember`), role permissions
 * (`assertPerm`), and per-member privacy settings (`getMemberPrivacyMap`).
 */

const {
  userRoot,
  firestore,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  toIso,
  newId,
} = require("../../workspace/common");
const {
  serializeWorkspace,
  requireMember,
  assertPerm,
  getMemberPrivacyMap,
  logWorkspaceActivity,
} = require("../../workspace/collab");

async function getSharedSpaces(uid) {
  const db = firestore();
  const wsSnap = await db
    .collection("collabWorkspaces")
    .where("memberIds", "array-contains", uid)
    .limit(40)
    .get();

  const spaces = wsSnap.docs
    .map(serializeWorkspace)
    .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")))
    .map((ws) => ({
      id: ws.id,
      name: ws.name,
      description: ws.description,
      topic: ws.topic,
      memberCount: ws.memberIds.length,
      myRole: ws.members?.[uid]?.role || (ws.ownerId === uid ? "owner" : "member"),
      sharedGoalsCount: ws.sharedGoals.length,
      updatedAt: ws.updatedAt,
      href: `/collab/${ws.id}`,
    }));

  return {
    spaces,
    total: spaces.length,
    sources: [{ module: "shared_space", label: "Shared Spaces", href: "/collab" }],
  };
}

async function getSharedSpaceDetails(uid, workspaceId) {
  const { ref, data, role, permissions } = await requireMember(uid, workspaceId);
  const ws = serializeWorkspace({ id: ref.id, data: () => data });

  const [privacyMap, projectsSnap, researchSnap, plansSnap, libSnap, actSnap] = await Promise.all([
    getMemberPrivacyMap(ref, ws.memberIds),
    permissions.viewProjects
      ? ref.collection("projects").orderBy("updatedAt", "desc").limit(20).get()
      : Promise.resolve({ docs: [] }),
    permissions.accessResearch
      ? ref.collection("research").orderBy("updatedAt", "desc").limit(15).get()
      : Promise.resolve({ docs: [] }),
    ref.collection("plans").orderBy("updatedAt", "desc").limit(15).get(),
    permissions.accessResources
      ? ref.collection("library").orderBy("createdAt", "desc").limit(20).get()
      : Promise.resolve({ docs: [] }),
    ref.collection("activity").orderBy("createdAt", "desc").limit(25).get(),
  ]);

  const projects = projectsSnap.docs
    .map((d) => ({ ...d.data(), id: d.id, updatedAt: toIso(d.data().updatedAt) }))
    .filter((p) => {
      if (p.createdBy === uid) return true;
      const priv = privacyMap.get(p.createdBy);
      return !priv || priv.allowViewProjects;
    });

  const activity = actSnap.docs
    .map((d) => ({ ...d.data(), id: d.id, createdAt: toIso(d.data().createdAt) }))
    .filter((a) => {
      if (a.actorUid === uid) return true;
      const priv = privacyMap.get(a.actorUid);
      return !priv || priv.allowViewActivity;
    });

  return {
    workspace: {
      id: ws.id,
      name: ws.name,
      description: ws.description,
      topic: ws.topic,
      myRole: role,
      myPermissions: permissions,
      members: Object.values(ws.members).map((m) => ({
        uid: m.uid,
        displayName: m.displayName,
        username: m.username,
        role: m.role,
      })),
      sharedGoals: ws.sharedGoals,
      href: `/collab/${ws.id}`,
    },
    projects,
    research: researchSnap.docs.map((d) => ({ ...d.data(), id: d.id, updatedAt: toIso(d.data().updatedAt) })),
    plans: plansSnap.docs.map((d) => ({ ...d.data(), id: d.id, updatedAt: toIso(d.data().updatedAt) })),
    library: libSnap.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: toIso(d.data().createdAt) })),
    activity,
  };
}

async function searchSharedSpaceContent(uid, { workspaceId, query = "" } = {}) {
  const q = clipInline(query, 160).toLowerCase();
  const spacesToSearch = [];

  if (workspaceId) {
    // Strictly verifies membership; throws 403 if user is not a member
    await requireMember(uid, workspaceId);
    spacesToSearch.push(workspaceId);
  } else {
    const { spaces } = await getSharedSpaces(uid);
    for (const s of spaces.slice(0, 6)) {
      spacesToSearch.push(s.id);
    }
  }

  const results = [];
  for (const wsId of spacesToSearch) {
    const detail = await getSharedSpaceDetails(uid, wsId);
    const matchesInSpace = [];

    for (const p of detail.projects) {
      const text = `${p.title || ""} ${p.description || ""}`.toLowerCase();
      if (!q || text.includes(q)) {
        matchesInSpace.push({ kind: "project", id: p.id, title: p.title, status: p.status });
      }
    }
    for (const r of detail.research) {
      const text = `${r.title || ""} ${r.summary || ""}`.toLowerCase();
      if (!q || text.includes(q)) {
        matchesInSpace.push({ kind: "research", id: r.id, title: r.title });
      }
    }
    for (const pl of detail.plans) {
      const text = `${pl.title || ""} ${pl.objective || ""}`.toLowerCase();
      if (!q || text.includes(q)) {
        matchesInSpace.push({ kind: "plan", id: pl.id, title: pl.title });
      }
    }
    for (const lib of detail.library) {
      const text = `${lib.title || ""} ${lib.note || ""}`.toLowerCase();
      if (!q || text.includes(q)) {
        matchesInSpace.push({ kind: "library", id: lib.id, title: lib.title });
      }
    }

    if (matchesInSpace.length > 0 || !q) {
      results.push({
        workspaceId: wsId,
        workspaceName: detail.workspace.name,
        href: detail.workspace.href,
        items: matchesInSpace.slice(0, 12),
      });
    }
  }

  return { results };
}

async function createSharedSpaceItem(uid, { workspaceId, itemType = "goal", title, description = "", projectId } = {}) {
  const { ref, data, permissions } = await requireMember(uid, workspaceId);
  const meSnap = await userRoot(uid).get().catch(() => null);
  const meName = meSnap?.data()?.displayName || meSnap?.data()?.name || "Member";

  if (itemType === "project") {
    assertPerm(permissions, "editProjects", "You do not have permission to create Shared Space projects.");
    const cleanTitle = clipInline(title, 180);
    if (!cleanTitle) throw Object.assign(new Error("Project title is required."), { statusCode: 400 });
    const pid = newId("cproj");
    await ref.collection("projects").doc(pid).set({
      id: pid,
      workspaceId,
      title: cleanTitle,
      description: clip(description, 1500),
      status: "active",
      progressPct: 0,
      tasks: [],
      createdBy: uid,
      createdByName: meName,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });
    await logWorkspaceActivity(ref, {
      actorUid: uid,
      actorName: meName,
      type: "project_created",
      summary: `created project "${cleanTitle}"`,
      targetType: "project",
      targetId: pid,
      memberIds: data.memberIds,
      workspaceName: data.name,
      category: "shared_space",
    });
    const saved = await ref.collection("projects").doc(pid).get();
    return {
      verified: saved.exists,
      itemType: "project",
      item: { id: pid, title: cleanTitle },
      href: `/collab/${workspaceId}`,
    };
  }

  if (itemType === "comment" && isSafeId(projectId)) {
    assertPerm(permissions, "viewProjects", "You do not have permission to comment on projects here.");
    const cleanBody = clip(description || title, 1200);
    if (!cleanBody) throw Object.assign(new Error("Comment text is required."), { statusCode: 400 });
    const pRef = ref.collection("projects").doc(projectId);
    if (!(await pRef.get()).exists) {
      throw Object.assign(new Error("Shared project not found."), { statusCode: 404 });
    }
    const cid = newId("pcomm");
    await pRef.collection("comments").doc(cid).set({
      id: cid,
      projectId,
      authorUid: uid,
      authorName: meName,
      body: cleanBody,
      createdAt: serverTs(),
    });
    const saved = await pRef.collection("comments").doc(cid).get();
    return {
      verified: saved.exists,
      itemType: "comment",
      item: { id: cid, body: cleanBody },
      href: `/collab/${workspaceId}`,
    };
  }

  // Default: add a shared goal
  assertPerm(permissions, "editProjects", "You do not have permission to add shared goals.");
  const cleanTitle = clipInline(title, 160);
  if (!cleanTitle) throw Object.assign(new Error("Goal title is required."), { statusCode: 400 });
  const goals = Array.isArray(data.sharedGoals) ? [...data.sharedGoals] : [];
  const goalId = newId("goal");
  goals.push({
    id: goalId,
    title: cleanTitle,
    done: false,
    createdBy: uid,
    createdByName: meName,
    completedByName: null,
    createdAt: new Date().toISOString(),
  });
  await ref.update({ sharedGoals: goals.slice(0, 40), updatedAt: serverTs() });
  await logWorkspaceActivity(ref, {
    actorUid: uid,
    actorName: meName,
    type: "goal_added",
    summary: `added shared goal "${cleanTitle}"`,
    targetType: "goal",
    targetId: goalId,
    memberIds: data.memberIds,
    workspaceName: data.name,
    category: "shared_space",
  });
  return {
    verified: true,
    itemType: "goal",
    item: { id: goalId, title: cleanTitle },
    href: `/collab/${workspaceId}`,
  };
}

module.exports = {
  getSharedSpaces,
  getSharedSpaceDetails,
  searchSharedSpaceContent,
  createSharedSpaceItem,
};
