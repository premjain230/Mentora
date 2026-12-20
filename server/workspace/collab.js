/**
 * Learning Allied — Complete Shared Space Backend Architecture
 *
 * Server-authoritative collaborative operating environment supporting:
 * - Workspace membership, roles (owner, admin, member) & granular permissions
 * - Per-member Dashboard Visibility & Privacy settings (everyone, selected, private)
 * - Member-scoped Collaborative Dashboards (strictly Shared Space data, never private leaks)
 * - Dedicated Shared AI Chat threads with authorized workspace context
 * - Shared Projects (tasks, deadlines, progress, resources, comments)
 * - Shared Research Workspaces & Shared Planning Roadmaps (with AI assistance)
 * - Shared Knowledge Library & Privacy-filtered Activity Feed
 * - Member blocking, removal, leave, and owner-only deletion
 */

const {
  userRoot,
  firestore,
  adminSdk,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  cleanStringArray,
  safeHttpsUrl,
  toIso,
  newId,
  checkAndIncrementChat,
} = require("./common");
const {
  reserveCredits,
  settleCredits,
  releaseCreditReservation,
  estimateTokensFromText,
} = require("../_credits");
const { aiComplete, extractJson } = require("./ai-service");
const {
  areFriends,
  isBlockedBetween,
  createNotification,
  projectUserSummary,
} = require("./social");
const { enqueueNotificationEvent } = require("./notification-queue");

const VALID_ROLES = new Set(["owner", "admin", "member"]);
const VALID_VISIBILITY = new Set(["everyone", "selected", "private"]);

function defaultPermissionsForRole(role) {
  if (role === "owner") {
    return {
      viewDashboard: true,
      viewProjects: true,
      editProjects: true,
      accessResearch: true,
      accessResources: true,
      inviteMembers: true,
      manageSettings: true,
    };
  }
  if (role === "admin") {
    return {
      viewDashboard: true,
      viewProjects: true,
      editProjects: true,
      accessResearch: true,
      accessResources: true,
      inviteMembers: true,
      manageSettings: true,
    };
  }
  return {
    viewDashboard: true,
    viewProjects: true,
    editProjects: true,
    accessResearch: true,
    accessResources: true,
    inviteMembers: false,
    manageSettings: false,
  };
}

function normalizePermissions(raw, role = "member") {
  const base = defaultPermissionsForRole(role);
  if (!raw || typeof raw !== "object") return base;
  if (role === "owner") return base;
  return {
    viewDashboard: raw.viewDashboard !== undefined ? Boolean(raw.viewDashboard) : base.viewDashboard,
    viewProjects: raw.viewProjects !== undefined ? Boolean(raw.viewProjects) : base.viewProjects,
    editProjects: raw.editProjects !== undefined ? Boolean(raw.editProjects) : base.editProjects,
    accessResearch: raw.accessResearch !== undefined ? Boolean(raw.accessResearch) : base.accessResearch,
    accessResources: raw.accessResources !== undefined ? Boolean(raw.accessResources) : base.accessResources,
    inviteMembers: raw.inviteMembers !== undefined ? Boolean(raw.inviteMembers) : base.inviteMembers,
    manageSettings: raw.manageSettings !== undefined ? Boolean(raw.manageSettings) : base.manageSettings,
  };
}

function defaultMemberPrivacy(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  return {
    dashboardVisibility: VALID_VISIBILITY.has(p.dashboardVisibility) ? p.dashboardVisibility : "everyone",
    selectedViewerUids: Array.isArray(p.selectedViewerUids)
      ? p.selectedViewerUids.filter((id) => isSafeId(id)).slice(0, 50)
      : [],
    allowViewDashboard: p.allowViewDashboard !== false,
    allowViewActivity: p.allowViewActivity !== false,
    allowViewProjects: p.allowViewProjects !== false,
    allowViewContributions: p.allowViewContributions !== false,
    allowViewProfile: p.allowViewProfile !== false,
    allowMentions: p.allowMentions !== false,
    allowCollabRequests: p.allowCollabRequests !== false,
  };
}

function serializeWorkspace(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  const membersObj = d.members && typeof d.members === "object" ? d.members : {};
  const normalizedMembers = {};
  for (const [muid, m] of Object.entries(membersObj)) {
    const role = VALID_ROLES.has(m?.role) ? m.role : muid === d.ownerId ? "owner" : "member";
    normalizedMembers[muid] = {
      uid: muid,
      role,
      displayName: m?.displayName || "Learner",
      username: m?.username || null,
      photoURL: m?.photoURL || null,
      joinedAt: m?.joinedAt || null,
      permissions: normalizePermissions(m?.permissions, role),
    };
  }
  return {
    id: d.id || docSnap.id,
    name: d.name || "Shared Learning Space",
    description: d.description || "",
    topic: d.topic || "",
    ownerId: d.ownerId,
    memberIds: Array.isArray(d.memberIds) ? d.memberIds : [],
    members: normalizedMembers,
    defaultPermissions: normalizePermissions(d.defaultPermissions, "member"),
    sharedGoals: Array.isArray(d.sharedGoals) ? d.sharedGoals : [],
    sharedResources: Array.isArray(d.sharedResources) ? d.sharedResources : [],
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

async function requireMember(uid, workspaceId) {
  if (!isSafeId(workspaceId)) {
    throw Object.assign(new Error("Invalid workspace ID."), { statusCode: 400 });
  }
  const ref = firestore().collection("collabWorkspaces").doc(workspaceId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw Object.assign(new Error("Shared Space not found."), { statusCode: 404 });
  }
  const data = snap.data();
  if (!Array.isArray(data.memberIds) || !data.memberIds.includes(uid)) {
    throw Object.assign(new Error("Access denied: you are not a member of this Shared Space."), {
      statusCode: 403,
    });
  }
  const memberRecord = data.members?.[uid] || {};
  const role = VALID_ROLES.has(memberRecord.role)
    ? memberRecord.role
    : data.ownerId === uid
    ? "owner"
    : "member";
  const permissions = normalizePermissions(memberRecord.permissions, role);
  return { ref, data, role, permissions };
}

function assertPerm(permissions, key, msg = "You do not have permission for this action.") {
  if (!permissions?.[key]) {
    throw Object.assign(new Error(msg), { statusCode: 403 });
  }
}

async function getMemberPrivacyMap(wsRef, memberIds) {
  if (!memberIds.length) return new Map();
  const db = firestore();
  const snaps = await db.getAll(...memberIds.map((id) => wsRef.collection("privacy").doc(id)));
  const map = new Map();
  for (const s of snaps) {
    map.set(s.id, defaultMemberPrivacy(s.exists ? s.data() : null));
  }
  return map;
}

function canViewerSeeDashboard(viewerUid, targetUid, targetPrivacy, viewerBlocked = false) {
  if (viewerUid === targetUid) return true;
  if (viewerBlocked) return false;
  if (!targetPrivacy.allowViewDashboard) return false;
  if (targetPrivacy.dashboardVisibility === "private") return false;
  if (targetPrivacy.dashboardVisibility === "selected") {
    return targetPrivacy.selectedViewerUids.includes(viewerUid);
  }
  return true;
}

async function logWorkspaceActivity(wsRef, { actorUid, actorName, type, summary, targetType, targetId, memberIds, workspaceName, category }) {
  try {
    const id = newId("wact");
    await wsRef.collection("activity").doc(id).set({
      id,
      actorUid,
      actorName: clipInline(actorName, 80) || "Member",
      type: clipInline(type, 50) || "updated",
      summary: clipInline(summary, 240),
      targetType: clipInline(targetType, 40) || "workspace",
      targetId: clipInline(targetId, 120) || "",
      createdAt: serverTs(),
    });
    if (category && Array.isArray(memberIds)) {
      const wsLabel = workspaceName ? ` in "${workspaceName}"` : "";
      for (const mUid of memberIds) {
        if (!mUid || mUid === actorUid) continue;
        void enqueueNotificationEvent(mUid, {
          category,
          senderUid: actorUid,
          senderName: actorName,
          summary: `${actorName} ${summary}${wsLabel}`,
          href: `/collab/${wsRef.id}`,
          dedupeKey: `${id}_${mUid}`,
        }).catch(() => {});
      }
    }
  } catch (err) {
    console.warn("[collab:activity] failed:", err?.message || err);
  }
}

async function createInvitesForFriends({
  workspaceId,
  workspaceName,
  workspaceTopic,
  inviterUid,
  inviterName,
  inviteeUids,
}) {
  const db = firestore();
  const created = [];
  for (const targetUid of (inviteeUids || []).slice(0, 12)) {
    if (!isSafeId(targetUid) || targetUid === inviterUid) continue;
    if (!(await areFriends(inviterUid, targetUid)) || (await isBlockedBetween(inviterUid, targetUid))) {
      continue;
    }

    const existing = await db
      .collection("collabInvites")
      .where("workspaceId", "==", workspaceId)
      .limit(50)
      .get();
    const alreadyInvited = existing.docs.some((d) => {
      const x = d.data();
      return x.inviteeId === targetUid && x.status === "pending";
    });
    if (alreadyInvited) continue;

    const targetSnap = await userRoot(targetUid).get().catch(() => null);
    const targetData = targetSnap?.exists ? targetSnap.data() : {};
    if (targetData?.privacy?.allowFriendRequests === false) continue;
    const targetName = targetData?.displayName || "Friend";
    const inviteId = newId("cinv");

    await db.collection("collabInvites").doc(inviteId).set({
      id: inviteId,
      workspaceId,
      workspaceName,
      workspaceTopic: workspaceTopic || "",
      inviterId: inviterUid,
      inviterName,
      inviteeId: targetUid,
      inviteeName: targetName,
      status: "pending",
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });

    await createNotification(targetUid, {
      type: "workspace_invite",
      title: `Invited to "${workspaceName}"`,
      body: `${inviterName} invited you to collaborate in "${workspaceName}".`,
      href: "/collab",
      actorUid: inviterUid,
      actorName: inviterName,
    });

    void enqueueNotificationEvent(targetUid, {
      category: "workspace_invite",
      senderUid: inviterUid,
      senderName: inviterName,
      summary: `${inviterName} invited you to "${workspaceName}"`,
      href: "/collab",
      dedupeKey: `wsinv_${inviteId}`,
    }).catch(() => {});

    created.push(inviteId);
  }
  return created;
}

/* ─────────────────────────────────────────────────────────────────────────────
   GET HANDLERS
   ───────────────────────────────────────────────────────────────────────────── */

async function handleCollabGet(req, res, decoded) {
  const uid = decoded.uid;
  const action = clipInline(req.query?.action || "list", 40);
  const db = firestore();

  if (action === "list") {
    const [wsSnap, invitesSnap] = await Promise.all([
      db.collection("collabWorkspaces").where("memberIds", "array-contains", uid).limit(40).get(),
      db.collection("collabInvites").where("inviteeId", "==", uid).limit(40).get(),
    ]);

    const workspaces = wsSnap.docs
      .map(serializeWorkspace)
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));

    const pendingInvites = invitesSnap.docs
      .filter((d) => d.data()?.status === "pending")
      .map((d) => {
        const inv = d.data();
        return {
          id: d.id,
          workspaceId: inv.workspaceId,
          workspaceName: inv.workspaceName || "Shared Learning Space",
          workspaceTopic: inv.workspaceTopic || "",
          inviterId: inv.inviterId,
          inviterName: inv.inviterName || "A friend",
          createdAt: toIso(inv.createdAt),
        };
      });

    return res.status(200).json({
      workspaces,
      pendingInvites,
    });
  }

  const workspaceId = clipInline(req.query?.workspaceId, 120);
  const { ref, data, role, permissions } = await requireMember(uid, workspaceId);
  const ws = serializeWorkspace({ id: ref.id, data: () => data });

  if (action === "overview" || action === "detail") {
    const [privacyMap, projectsSnap, researchSnap, plansSnap, libSnap, actSnap, invitesSnap] = await Promise.all([
      getMemberPrivacyMap(ref, ws.memberIds),
      permissions.viewProjects
        ? ref.collection("projects").orderBy("updatedAt", "desc").limit(20).get()
        : Promise.resolve({ docs: [] }),
      permissions.accessResearch
        ? ref.collection("research").orderBy("updatedAt", "desc").limit(15).get()
        : Promise.resolve({ docs: [] }),
      ref.collection("plans").orderBy("updatedAt", "desc").limit(15).get(),
      permissions.accessResources
        ? ref.collection("library").orderBy("createdAt", "desc").limit(25).get()
        : Promise.resolve({ docs: [] }),
      ref.collection("activity").orderBy("createdAt", "desc").limit(40).get(),
      db.collection("collabInvites").where("workspaceId", "==", workspaceId).limit(40).get(),
    ]);

    const myPrivacy = privacyMap.get(uid) || defaultMemberPrivacy(null);

    // Filter projects & activity by each member's privacy settings
    const visibleProjects = projectsSnap.docs
      .map((d) => ({ ...d.data(), id: d.id, createdAt: toIso(d.data().createdAt), updatedAt: toIso(d.data().updatedAt) }))
      .filter((p) => {
        if (p.createdBy === uid) return true;
        const pPriv = privacyMap.get(p.createdBy);
        return !pPriv || pPriv.allowViewProjects;
      });

    const visibleActivity = actSnap.docs
      .map((d) => ({ ...d.data(), id: d.id, createdAt: toIso(d.data().createdAt) }))
      .filter((a) => {
        if (a.actorUid === uid) return true;
        const aPriv = privacyMap.get(a.actorUid);
        return !aPriv || aPriv.allowViewActivity;
      });

    const memberSummaries = Object.values(ws.members).map((m) => {
      const mPriv = privacyMap.get(m.uid) || defaultMemberPrivacy(null);
      const canSeeDash = canViewerSeeDashboard(uid, m.uid, mPriv);
      return {
        ...m,
        canViewDashboard: canSeeDash,
        allowViewProfile: m.uid === uid || mPriv.allowViewProfile,
      };
    });

    return res.status(200).json({
      workspace: ws,
      myRole: role,
      myPermissions: permissions,
      myPrivacy,
      members: memberSummaries,
      projects: visibleProjects,
      research: researchSnap.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: toIso(d.data().createdAt), updatedAt: toIso(d.data().updatedAt) })),
      plans: plansSnap.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: toIso(d.data().createdAt), updatedAt: toIso(d.data().updatedAt) })),
      library: libSnap.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: toIso(d.data().createdAt) })),
      activity: visibleActivity,
      pendingInvites: invitesSnap.docs
        .filter((d) => d.data()?.status === "pending")
        .map((d) => ({
          id: d.id,
          inviteeId: d.data().inviteeId,
          inviteeName: d.data().inviteeName || "Friend",
          createdAt: toIso(d.data().createdAt),
        })),
    });
  }

  if (action === "member_dashboard") {
    assertPerm(permissions, "viewDashboard", "You do not have permission to view Shared Space dashboards.");
    const targetUid = clipInline(req.query?.targetUid || uid, 120);
    if (!ws.memberIds.includes(targetUid)) {
      return res.status(404).json({ error: "Member not found in this Shared Space." });
    }
    const blocked = targetUid !== uid ? await isBlockedBetween(uid, targetUid) : false;
    const privacyMap = await getMemberPrivacyMap(ref, [targetUid]);
    const targetPrivacy = privacyMap.get(targetUid) || defaultMemberPrivacy(null);

    if (!canViewerSeeDashboard(uid, targetUid, targetPrivacy, blocked)) {
      return res.status(403).json({
        error: "This member's Shared Space dashboard is private or restricted.",
        isPrivate: true,
      });
    }

    const [projectsSnap, researchSnap, plansSnap, libSnap, actSnap] = await Promise.all([
      ref.collection("projects").orderBy("updatedAt", "desc").limit(20).get(),
      ref.collection("research").orderBy("updatedAt", "desc").limit(15).get(),
      ref.collection("plans").orderBy("updatedAt", "desc").limit(15).get(),
      ref.collection("library").orderBy("createdAt", "desc").limit(20).get(),
      ref.collection("activity").orderBy("createdAt", "desc").limit(40).get(),
    ]);

    const showProjects = uid === targetUid || targetPrivacy.allowViewProjects;
    const showActivity = uid === targetUid || targetPrivacy.allowViewActivity;
    const showContribs = uid === targetUid || targetPrivacy.allowViewContributions;

    const allProjects = projectsSnap.docs.map((d) => ({
      ...d.data(),
      id: d.id,
      createdAt: toIso(d.data().createdAt),
      updatedAt: toIso(d.data().updatedAt),
    }));
    const memberProjects = showProjects
      ? allProjects.filter(
          (p) => p.createdBy === targetUid || (Array.isArray(p.assigneeUids) && p.assigneeUids.includes(targetUid))
        )
      : [];

    const allPlans = plansSnap.docs.map((d) => ({
      ...d.data(),
      id: d.id,
      createdAt: toIso(d.data().createdAt),
      updatedAt: toIso(d.data().updatedAt),
    }));
    const allResearch = researchSnap.docs.map((d) => ({
      ...d.data(),
      id: d.id,
      createdAt: toIso(d.data().createdAt),
      updatedAt: toIso(d.data().updatedAt),
    }));
    const allLibrary = libSnap.docs.map((d) => ({
      ...d.data(),
      id: d.id,
      createdAt: toIso(d.data().createdAt),
    }));

    const memberActivity = showActivity
      ? actSnap.docs
          .map((d) => ({ ...d.data(), id: d.id, createdAt: toIso(d.data().createdAt) }))
          .filter((a) => a.actorUid === targetUid)
      : [];

    const targetMember = ws.members[targetUid] || { uid: targetUid, displayName: "Member", role: "member" };

    return res.status(200).json({
      owner: targetMember,
      isSelf: uid === targetUid,
      privacy: {
        allowViewProjects: showProjects,
        allowViewActivity: showActivity,
        allowViewContributions: showContribs,
      },
      projects: memberProjects,
      plans: showContribs ? allPlans : [],
      research: showContribs ? allResearch : [],
      library: showContribs ? allLibrary : [],
      activity: memberActivity,
      sharedGoals: ws.sharedGoals,
    });
  }

  if (action === "ai_chats") {
    const snap = await ref.collection("aiChats").orderBy("updatedAt", "desc").limit(30).get();
    return res.status(200).json({
      chats: snap.docs.map((d) => ({
        ...d.data(),
        id: d.id,
        createdAt: toIso(d.data().createdAt),
        updatedAt: toIso(d.data().updatedAt),
      })),
    });
  }

  if (action === "ai_chat_messages") {
    const chatId = clipInline(req.query?.chatId, 120);
    if (!isSafeId(chatId)) return res.status(400).json({ error: "Invalid chat ID." });
    const chatRef = ref.collection("aiChats").doc(chatId);
    const chatSnap = await chatRef.get();
    if (!chatSnap.exists) return res.status(404).json({ error: "Shared AI chat not found." });
    const msgSnap = await chatRef.collection("messages").orderBy("createdAt", "asc").limit(80).get();
    return res.status(200).json({
      chat: { ...chatSnap.data(), id: chatSnap.id, updatedAt: toIso(chatSnap.data().updatedAt) },
      messages: msgSnap.docs.map((d) => ({
        ...d.data(),
        id: d.id,
        createdAt: toIso(d.data().createdAt),
      })),
    });
  }

  if (action === "project_detail") {
    assertPerm(permissions, "viewProjects");
    const projectId = clipInline(req.query?.projectId, 120);
    if (!isSafeId(projectId)) return res.status(400).json({ error: "Invalid project ID." });
    const pRef = ref.collection("projects").doc(projectId);
    const [pSnap, cSnap] = await Promise.all([
      pRef.get(),
      pRef.collection("comments").orderBy("createdAt", "asc").limit(60).get(),
    ]);
    if (!pSnap.exists) return res.status(404).json({ error: "Project not found." });
    const pData = pSnap.data();
    if (pData.createdBy !== uid) {
      const pMap = await getMemberPrivacyMap(ref, [pData.createdBy]);
      if (!pMap.get(pData.createdBy)?.allowViewProjects) {
        return res.status(403).json({ error: "This project is private to its creator." });
      }
    }
    return res.status(200).json({
      project: { ...pData, id: pSnap.id, createdAt: toIso(pData.createdAt), updatedAt: toIso(pData.updatedAt) },
      comments: cSnap.docs.map((d) => ({ ...d.data(), id: d.id, createdAt: toIso(d.data().createdAt) })),
    });
  }

  return res.status(400).json({ error: "Unknown collab action." });
}

/* ─────────────────────────────────────────────────────────────────────────────
   POST HANDLERS
   ───────────────────────────────────────────────────────────────────────────── */

async function handleCollabPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const action = clipInline(body?.action, 40);
  const db = firestore();

  if (action === "create_workspace") {
    const name = clipInline(body?.name, 80);
    const description = clip(body?.description || "", 400);
    const topic = clipInline(body?.topic || "", 80);
    const inviteeUids = Array.isArray(body?.inviteeUids) ? body.inviteeUids : [];
    if (!name || name.length < 2) {
      return res.status(400).json({ error: "Workspace name must be at least 2 characters." });
    }

    const meSnap = await userRoot(uid).get();
    const meSummary = projectUserSummary(uid, meSnap.exists ? meSnap.data() : {});
    const wsId = newId("cws");

    await db.collection("collabWorkspaces").doc(wsId).set({
      id: wsId,
      name,
      description,
      topic,
      ownerId: uid,
      memberIds: [uid],
      members: {
        [uid]: {
          uid,
          role: "owner",
          displayName: meSummary.displayName,
          username: meSummary.username,
          photoURL: meSummary.photoURL,
          joinedAt: new Date().toISOString(),
          permissions: defaultPermissionsForRole("owner"),
        },
      },
      defaultPermissions: defaultPermissionsForRole("member"),
      sharedGoals: [],
      sharedResources: [],
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });

    const wsRef = db.collection("collabWorkspaces").doc(wsId);
    await Promise.all([
      wsRef.collection("privacy").doc(uid).set({ ...defaultMemberPrivacy(null), updatedAt: serverTs() }),
      logWorkspaceActivity(wsRef, {
        actorUid: uid,
        actorName: meSummary.displayName,
        type: "workspace_created",
        summary: `created Shared Space "${name}"`,
        targetType: "workspace",
        targetId: wsId,
      }),
    ]);

    if (inviteeUids.length) {
      await createInvitesForFriends({
        workspaceId: wsId,
        workspaceName: name,
        workspaceTopic: topic,
        inviterUid: uid,
        inviterName: meSummary.displayName,
        inviteeUids,
      });
    }

    const saved = await wsRef.get();
    return res.status(201).json({ workspace: serializeWorkspace(saved) });
  }

  if (action === "respond_invite") {
    const inviteId = clipInline(body?.inviteId, 120);
    const accept = body?.accept === true;
    if (!isSafeId(inviteId)) return res.status(400).json({ error: "Invalid invite ID." });

    const invRef = db.collection("collabInvites").doc(inviteId);
    const meSnap = await userRoot(uid).get();
    const meSummary = projectUserSummary(uid, meSnap.exists ? meSnap.data() : {});
    let workspaceId = null;

    await db.runTransaction(async (tx) => {
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists) throw Object.assign(new Error("Invitation not found."), { statusCode: 404 });
      const inv = invSnap.data();
      if (inv.inviteeId !== uid) throw Object.assign(new Error("Not authorized."), { statusCode: 403 });
      if (inv.status !== "pending") throw Object.assign(new Error("Invitation already handled."), { statusCode: 400 });

      workspaceId = inv.workspaceId;
      tx.update(invRef, { status: accept ? "accepted" : "declined", updatedAt: serverTs() });

      if (accept) {
        const wsRef = db.collection("collabWorkspaces").doc(workspaceId);
        const wsSnap = await tx.get(wsRef);
        if (!wsSnap.exists) throw Object.assign(new Error("Workspace no longer exists."), { statusCode: 404 });
        const wsData = wsSnap.data();
        const FieldValue = adminSdk().firestore.FieldValue;
        const defaultPerms = normalizePermissions(wsData.defaultPermissions, "member");
        tx.update(wsRef, {
          memberIds: FieldValue.arrayUnion(uid),
          [`members.${uid}`]: {
            uid,
            role: "member",
            displayName: meSummary.displayName,
            username: meSummary.username,
            photoURL: meSummary.photoURL,
            joinedAt: new Date().toISOString(),
            permissions: defaultPerms,
          },
          updatedAt: serverTs(),
        });
      }
    });

    if (accept && workspaceId) {
      const wsRef = db.collection("collabWorkspaces").doc(workspaceId);
      await Promise.all([
        wsRef.collection("privacy").doc(uid).set({ ...defaultMemberPrivacy(null), updatedAt: serverTs() }),
        logWorkspaceActivity(wsRef, {
          actorUid: uid,
          actorName: meSummary.displayName,
          type: "member_joined",
          summary: `joined the Shared Space`,
          targetType: "member",
          targetId: uid,
        }),
      ]);
    }

    return res.status(200).json({ accepted: accept, workspaceId });
  }

  // All remaining actions require workspace membership
  const workspaceId = clipInline(body?.workspaceId, 120);
  const { ref: wsRef, data: wsData, role, permissions } = await requireMember(uid, workspaceId);
  const meName = wsData.members?.[uid]?.displayName || "Member";

  if (action === "invite_friends") {
    assertPerm(permissions, "inviteMembers", "You do not have permission to invite members.");
    const inviteeUids = Array.isArray(body?.inviteeUids) ? body.inviteeUids : [];
    const invited = await createInvitesForFriends({
      workspaceId,
      workspaceName: wsData.name,
      workspaceTopic: wsData.topic,
      inviterUid: uid,
      inviterName: meName,
      inviteeUids: inviteeUids.filter((id) => !(wsData.memberIds || []).includes(id)),
    });
    return res.status(200).json({ invitedCount: invited.length });
  }

  if (action === "leave_workspace") {
    if (wsData.ownerId === uid) {
      return res.status(400).json({ error: "Owners cannot leave; delete the workspace instead." });
    }
    const FieldValue = adminSdk().firestore.FieldValue;
    await Promise.all([
      wsRef.update({
        memberIds: FieldValue.arrayRemove(uid),
        [`members.${uid}`]: FieldValue.delete(),
        updatedAt: serverTs(),
      }),
      logWorkspaceActivity(wsRef, {
        actorUid: uid,
        actorName: meName,
        type: "member_left",
        summary: `left the Shared Space`,
        targetType: "member",
        targetId: uid,
      }),
    ]);
    return res.status(200).json({ left: true });
  }

  if (action === "delete_workspace") {
    if (wsData.ownerId !== uid) {
      return res.status(403).json({ error: "Only the Shared Space owner can delete this workspace." });
    }
    const subcols = ["messages", "projects", "research", "plans", "library", "activity", "privacy", "aiChats"];
    for (const sub of subcols) {
      const snap = await wsRef.collection(sub).limit(150).get();
      if (!snap.empty) {
        const b = db.batch();
        snap.docs.forEach((d) => b.delete(d.ref));
        await b.commit();
      }
    }
    await wsRef.delete();
    return res.status(200).json({ deleted: true });
  }

  if (action === "update_workspace_settings") {
    assertPerm(permissions, "manageSettings", "You do not have permission to manage workspace settings.");
    const updates = { updatedAt: serverTs() };
    if (typeof body?.name === "string" && body.name.trim().length >= 2) {
      updates.name = clipInline(body.name, 80);
    }
    if (typeof body?.topic === "string") updates.topic = clipInline(body.topic, 80);
    if (typeof body?.description === "string") updates.description = clip(body.description, 400);
    if (body?.defaultPermissions && role === "owner") {
      updates.defaultPermissions = normalizePermissions(body.defaultPermissions, "member");
    }
    await wsRef.update(updates);
    const updated = await wsRef.get();
    return res.status(200).json({ workspace: serializeWorkspace(updated) });
  }

  if (action === "update_privacy") {
    const nextPrivacy = defaultMemberPrivacy(body?.privacy);
    await wsRef.collection("privacy").doc(uid).set({ ...nextPrivacy, updatedAt: serverTs() });
    return res.status(200).json({ privacy: nextPrivacy });
  }

  if (action === "update_member_permissions") {
    if (role !== "owner" && !permissions.manageSettings) {
      return res.status(403).json({ error: "Only owners or admins can update member permissions." });
    }
    const targetUid = clipInline(body?.targetUid, 120);
    if (!wsData.memberIds.includes(targetUid) || targetUid === wsData.ownerId) {
      return res.status(400).json({ error: "Cannot modify owner or non-member." });
    }
    const nextRole = VALID_ROLES.has(body?.role) && body.role !== "owner" ? body.role : wsData.members?.[targetUid]?.role || "member";
    const nextPerms = normalizePermissions(body?.permissions, nextRole);
    await wsRef.update({
      [`members.${targetUid}.role`]: nextRole,
      [`members.${targetUid}.permissions`]: nextPerms,
      updatedAt: serverTs(),
    });
    const updated = await wsRef.get();
    return res.status(200).json({ workspace: serializeWorkspace(updated) });
  }

  if (action === "remove_member") {
    if (role !== "owner" && role !== "admin") {
      return res.status(403).json({ error: "Only owners or admins can remove members." });
    }
    const targetUid = clipInline(body?.targetUid, 120);
    if (!wsData.memberIds.includes(targetUid) || targetUid === wsData.ownerId || targetUid === uid) {
      return res.status(400).json({ error: "Cannot remove this member." });
    }
    const FieldValue = adminSdk().firestore.FieldValue;
    await Promise.all([
      wsRef.update({
        memberIds: FieldValue.arrayRemove(targetUid),
        [`members.${targetUid}`]: FieldValue.delete(),
        updatedAt: serverTs(),
      }),
      logWorkspaceActivity(wsRef, {
        actorUid: uid,
        actorName: meName,
        type: "member_removed",
        summary: `removed a member from the Shared Space`,
        targetType: "member",
        targetId: targetUid,
      }),
    ]);
    const updated = await wsRef.get();
    return res.status(200).json({ workspace: serializeWorkspace(updated) });
  }

  if (action === "block_member") {
    const targetUid = clipInline(body?.targetUid, 120);
    if (!isSafeId(targetUid) || targetUid === uid) {
      return res.status(400).json({ error: "Invalid member." });
    }
    await userRoot(uid).collection("blocked").doc(targetUid).set({ uid: targetUid, createdAt: serverTs() });
    return res.status(200).json({ blocked: true });
  }

  /* ── SHARED AI CHAT THREADS ── */
  if (action === "ai_chat_create") {
    const title = clipInline(body?.title || "Shared AI Session", 100);
    const chatId = newId("sach");
    await wsRef.collection("aiChats").doc(chatId).set({
      id: chatId,
      title,
      createdBy: uid,
      createdByName: meName,
      messageCount: 0,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });
    const snap = await wsRef.collection("aiChats").doc(chatId).get();
    return res.status(201).json({ chat: { ...snap.data(), id: snap.id, updatedAt: toIso(snap.data().updatedAt) } });
  }

  if (action === "ai_chat_rename") {
    const chatId = clipInline(body?.chatId, 120);
    const title = clipInline(body?.title, 100);
    if (!isSafeId(chatId) || !title) return res.status(400).json({ error: "Valid chatId and title required." });
    await wsRef.collection("aiChats").doc(chatId).update({ title, updatedAt: serverTs() });
    return res.status(200).json({ renamed: true });
  }

  if (action === "ai_chat_delete") {
    const chatId = clipInline(body?.chatId, 120);
    if (!isSafeId(chatId)) return res.status(400).json({ error: "Invalid chatId." });
    const cRef = wsRef.collection("aiChats").doc(chatId);
    const msgs = await cRef.collection("messages").limit(100).get();
    const b = db.batch();
    msgs.docs.forEach((d) => b.delete(d.ref));
    b.delete(cRef);
    await b.commit();
    return res.status(200).json({ deleted: true });
  }

  if (action === "ai_chat_send") {
    let chatId = clipInline(body?.chatId, 120);
    const content = clip(body?.content || "", 3000);
    if (!content) return res.status(400).json({ error: "Message cannot be empty." });

    const quota = await checkAndIncrementChat(uid);
    if (!quota.allowed) return res.status(429).json({ error: quota.reason || "Daily AI chat limit reached." });

    const collabCreditReqId = `collab_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const collabRes = await reserveCredits(uid, decoded, {
      estimatedTokens: Math.max(1200, estimateTokensFromText(content) + 1000),
      requestId: collabCreditReqId,
      source: "collab:ai_chat",
    }).catch(() => ({ allowed: true }));
    if (!collabRes.allowed) {
      return res.status(collabRes.status || 429).json({ error: collabRes.error || "Insufficient credits." });
    }

    if (!chatId) {
      chatId = newId("sach");
      const autoTitle = clipInline(content, 48);
      await wsRef.collection("aiChats").doc(chatId).set({
        id: chatId,
        title: autoTitle || "Shared AI Session",
        createdBy: uid,
        createdByName: meName,
        messageCount: 0,
        createdAt: serverTs(),
        updatedAt: serverTs(),
      });
    }

    const chatRef = wsRef.collection("aiChats").doc(chatId);
    const userMsgId = newId("samsg");
    await chatRef.collection("messages").doc(userMsgId).set({
      id: userMsgId,
      senderId: uid,
      senderName: meName,
      role: "user",
      content,
      createdAt: serverTs(),
    });

    // Gather ONLY authorized Shared Space context for the current user
    const [projectsSnap, plansSnap, researchSnap, libSnap, histSnap] = await Promise.all([
      permissions.viewProjects ? wsRef.collection("projects").limit(6).get() : Promise.resolve({ docs: [] }),
      wsRef.collection("plans").limit(5).get(),
      permissions.accessResearch ? wsRef.collection("research").limit(5).get() : Promise.resolve({ docs: [] }),
      permissions.accessResources ? wsRef.collection("library").limit(8).get() : Promise.resolve({ docs: [] }),
      chatRef.collection("messages").orderBy("createdAt", "desc").limit(12).get(),
    ]);

    const contextBlocks = [
      `Shared Space: "${wsData.name}" (${wsData.topic || "Collaborative Learning"})`,
      wsData.description ? `Description: ${wsData.description}` : "",
      projectsSnap.docs.length
        ? `Shared Projects:\n${projectsSnap.docs.map((d) => `- ${d.data().title} (${d.data().progressPct || 0}% complete)`).join("\n")}`
        : "",
      plansSnap.docs.length
        ? `Shared Plans:\n${plansSnap.docs.map((d) => `- ${d.data().title}: ${d.data().goal || ""}`).join("\n")}`
        : "",
      researchSnap.docs.length
        ? `Shared Research:\n${researchSnap.docs.map((d) => `- ${d.data().title}: ${clipInline(d.data().summary || "", 140)}`).join("\n")}`
        : "",
      libSnap.docs.length
        ? `Shared Library:\n${libSnap.docs.map((d) => `- ${d.data().title}`).join("\n")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const history = histSnap.docs
      .map((d) => d.data())
      .reverse()
      .map((m) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.role === "assistant" ? m.content : `${m.senderName}: ${m.content}`,
      }));

    let aiRes;
    try {
      aiRes = await aiComplete({
        messages: [
          {
            role: "system",
            content: `You are Learning Allied AI inside the collaborative Shared Space "${wsData.name}".
Help members collaborate, plan, research, and understand shared projects and resources.
Only use the authorized Shared Space context below. Never invent or expose private user data.

${contextBlocks}`,
          },
          ...history,
        ],
        maxTokens: 1600,
        temperature: 0.4,
      });
    } catch (err) {
      await releaseCreditReservation(uid, collabCreditReqId, "collab_ai_failed").catch(() => {});
      throw err;
    }

    const aiText = typeof aiRes === "string" ? aiRes : aiRes?.content || "I couldn't generate a response right now.";
    await settleCredits(uid, decoded, {
      requestId: collabCreditReqId,
      actualTokens: estimateTokensFromText(content) + estimateTokensFromText(aiText),
      source: "collab:ai_chat",
    }).catch(() => {});
    const aiMsgId = newId("samsg");
    await Promise.all([
      chatRef.collection("messages").doc(aiMsgId).set({
        id: aiMsgId,
        senderId: "ai",
        senderName: "Learning Allied",
        role: "assistant",
        content: clip(aiText, 5000),
        createdAt: serverTs(),
      }),
      chatRef.update({
        messageCount: adminSdk().firestore.FieldValue.increment(2),
        updatedAt: serverTs(),
      }),
      wsRef.update({ updatedAt: serverTs() }),
    ]);

    const [uSnap, aSnap] = await Promise.all([
      chatRef.collection("messages").doc(userMsgId).get(),
      chatRef.collection("messages").doc(aiMsgId).get(),
    ]);

    return res.status(201).json({
      chatId,
      userMessage: { ...uSnap.data(), id: uSnap.id, createdAt: toIso(uSnap.data().createdAt) },
      aiMessage: { ...aSnap.data(), id: aSnap.id, createdAt: toIso(aSnap.data().createdAt) },
    });
  }

  /* ── SHARED PROJECTS ── */
  if (action === "create_project") {
    assertPerm(permissions, "editProjects", "You do not have permission to create projects.");
    const title = clipInline(body?.title, 120);
    if (!title) return res.status(400).json({ error: "Project title is required." });
    const pId = newId("proj");
    await wsRef.collection("projects").doc(pId).set({
      id: pId,
      title,
      description: clip(body?.description || "", 600),
      deadline: clipInline(body?.deadline || "", 40),
      status: "active",
      progressPct: 0,
      assigneeUids: Array.isArray(body?.assigneeUids) ? body.assigneeUids.filter((x) => wsData.memberIds.includes(x)) : [uid],
      tasks: [],
      resources: [],
      createdBy: uid,
      createdByName: meName,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });
    await logWorkspaceActivity(wsRef, {
      actorUid: uid,
      actorName: meName,
      type: "project_created",
      summary: `created project "${title}"`,
      targetType: "project",
      targetId: pId,
      memberIds: wsData.memberIds,
      workspaceName: wsData.name,
      category: "project_collaboration",
    });
    const snap = await wsRef.collection("projects").doc(pId).get();
    return res.status(201).json({ project: { ...snap.data(), id: snap.id, createdAt: toIso(snap.data().createdAt), updatedAt: toIso(snap.data().updatedAt) } });
  }

  if (action === "project_add_task") {
    assertPerm(permissions, "editProjects");
    const projectId = clipInline(body?.projectId, 120);
    const title = clipInline(body?.title, 160);
    if (!isSafeId(projectId) || !title) return res.status(400).json({ error: "Project ID and task title required." });
    const pRef = wsRef.collection("projects").doc(projectId);
    const pSnap = await pRef.get();
    if (!pSnap.exists) return res.status(404).json({ error: "Project not found." });
    const p = pSnap.data();
    const tasks = Array.isArray(p.tasks) ? [...p.tasks] : [];
    tasks.push({
      id: newId("ptask"),
      title,
      done: false,
      assigneeName: clipInline(body?.assigneeName || meName, 80),
      deadline: clipInline(body?.deadline || "", 40),
    });
    const doneCount = tasks.filter((t) => t.done).length;
    const progressPct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;
    await pRef.update({ tasks, progressPct, updatedAt: serverTs() });
    const updated = await pRef.get();
    return res.status(200).json({ project: { ...updated.data(), id: updated.id } });
  }

  if (action === "project_toggle_task") {
    assertPerm(permissions, "editProjects");
    const projectId = clipInline(body?.projectId, 120);
    const taskId = clipInline(body?.taskId, 120);
    const pRef = wsRef.collection("projects").doc(projectId);
    const pSnap = await pRef.get();
    if (!pSnap.exists) return res.status(404).json({ error: "Project not found." });
    const p = pSnap.data();
    const tasks = (p.tasks || []).map((t) => (t.id === taskId ? { ...t, done: !t.done } : t));
    const doneCount = tasks.filter((t) => t.done).length;
    const progressPct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;
    await pRef.update({ tasks, progressPct, updatedAt: serverTs() });
    const updated = await pRef.get();
    return res.status(200).json({ project: { ...updated.data(), id: updated.id } });
  }

  if (action === "project_add_comment") {
    assertPerm(permissions, "viewProjects");
    const projectId = clipInline(body?.projectId, 120);
    const text = clip(body?.text || "", 800);
    if (!isSafeId(projectId) || !text) return res.status(400).json({ error: "Comment text required." });
    const pRef = wsRef.collection("projects").doc(projectId);
    const pSnap = await pRef.get();
    if (!pSnap.exists) return res.status(404).json({ error: "Project not found." });
    const cId = newId("pcmt");
    await pRef.collection("comments").doc(cId).set({
      id: cId,
      authorUid: uid,
      authorName: meName,
      text,
      createdAt: serverTs(),
    });
    await logWorkspaceActivity(wsRef, {
      actorUid: uid,
      actorName: meName,
      type: "project_commented",
      summary: `commented on "${pSnap.data().title}"`,
      targetType: "project",
      targetId: projectId,
      memberIds: wsData.memberIds,
      workspaceName: wsData.name,
      category: "project_collaboration",
    });
    const cSnap = await pRef.collection("comments").doc(cId).get();
    return res.status(201).json({ comment: { ...cSnap.data(), id: cSnap.id, createdAt: toIso(cSnap.data().createdAt) } });
  }

  /* ── SHARED RESEARCH WORKSPACE ── */
  if (action === "create_research") {
    assertPerm(permissions, "accessResearch", "You do not have permission to access shared research.");
    const title = clipInline(body?.title, 140);
    const queryText = clip(body?.query || title, 400);
    if (!title) return res.status(400).json({ error: "Research topic is required." });

    let summary = clip(body?.summary || "", 1500);
    if (!summary && body?.generateWithAi !== false) {
      const aiRes = await aiComplete({
        messages: [
          { role: "system", content: "Produce a crisp, structured collaborative research brief (key concepts, open questions, and recommended study angles) in 3-4 short paragraphs." },
          { role: "user", content: `Research topic: ${title}\nContext: ${queryText}` },
        ],
        maxTokens: 700,
        temperature: 0.35,
      }).catch(() => null);
      if (aiRes) summary = clip(typeof aiRes === "string" ? aiRes : aiRes.content || "", 1800);
    }

    const rId = newId("sres");
    await wsRef.collection("research").doc(rId).set({
      id: rId,
      title,
      query: queryText,
      summary,
      findings: [],
      createdBy: uid,
      createdByName: meName,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });
    await logWorkspaceActivity(wsRef, {
      actorUid: uid,
      actorName: meName,
      type: "research_created",
      summary: `started shared research "${title}"`,
      targetType: "research",
      targetId: rId,
      memberIds: wsData.memberIds,
      workspaceName: wsData.name,
      category: "workspace_activity",
    });
    const snap = await wsRef.collection("research").doc(rId).get();
    return res.status(201).json({ research: { ...snap.data(), id: snap.id, createdAt: toIso(snap.data().createdAt), updatedAt: toIso(snap.data().updatedAt) } });
  }

  if (action === "add_research_finding") {
    assertPerm(permissions, "accessResearch");
    const researchId = clipInline(body?.researchId, 120);
    const title = clipInline(body?.title, 140);
    const content = clip(body?.content || "", 1200);
    const sourceUrl = body?.sourceUrl ? safeHttpsUrl(body.sourceUrl) : null;
    if (!isSafeId(researchId) || !title) return res.status(400).json({ error: "Finding title required." });
    const rRef = wsRef.collection("research").doc(researchId);
    const rSnap = await rRef.get();
    if (!rSnap.exists) return res.status(404).json({ error: "Research item not found." });
    const findings = Array.isArray(rSnap.data().findings) ? [...rSnap.data().findings] : [];
    findings.unshift({
      id: newId("find"),
      title,
      content,
      sourceUrl,
      addedByUid: uid,
      addedByName: meName,
      createdAt: new Date().toISOString(),
    });
    await rRef.update({ findings: findings.slice(0, 40), updatedAt: serverTs() });
    await logWorkspaceActivity(wsRef, {
      actorUid: uid,
      actorName: meName,
      type: "research_finding",
      summary: `shared a finding in "${rSnap.data().title}"`,
      targetType: "research",
      targetId: researchId,
    });
    const updated = await rRef.get();
    return res.status(200).json({ research: { ...updated.data(), id: updated.id } });
  }

  /* ── SHARED PLANNING & ROADMAPS ── */
  if (action === "create_plan") {
    const title = clipInline(body?.title, 140);
    const goal = clip(body?.goal || "", 400);
    if (!title) return res.status(400).json({ error: "Plan title is required." });

    let milestones = [];
    if (body?.generateWithAi !== false) {
      const aiRes = await aiComplete({
        messages: [
          { role: "system", content: "Return ONLY valid JSON: { \"milestones\": [ { \"title\": \"...\", \"description\": \"...\" } ] } with 4-6 clear milestones." },
          { role: "user", content: `Collaborative Plan: ${title}\nGoal: ${goal || title}` },
        ],
        maxTokens: 700,
        temperature: 0.3,
        json: true,
      }).catch(() => null);
      const parsed = aiRes ? (typeof aiRes === "object" && aiRes.milestones ? aiRes : extractJson(aiRes?.content || "")) : null;
      if (Array.isArray(parsed?.milestones)) {
        milestones = parsed.milestones.slice(0, 8).map((m) => ({
          id: newId("ms"),
          title: clipInline(m.title || "Milestone", 120),
          description: clipInline(m.description || "", 240),
          done: false,
          completedByName: null,
        }));
      }
    }

    const pId = newId("splan");
    await wsRef.collection("plans").doc(pId).set({
      id: pId,
      title,
      goal,
      milestones,
      progressPct: 0,
      createdBy: uid,
      createdByName: meName,
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });
    await logWorkspaceActivity(wsRef, {
      actorUid: uid,
      actorName: meName,
      type: "plan_created",
      summary: `created shared plan "${title}"`,
      targetType: "plan",
      targetId: pId,
      memberIds: wsData.memberIds,
      workspaceName: wsData.name,
      category: "workspace_activity",
    });
    const snap = await wsRef.collection("plans").doc(pId).get();
    return res.status(201).json({ plan: { ...snap.data(), id: snap.id, createdAt: toIso(snap.data().createdAt), updatedAt: toIso(snap.data().updatedAt) } });
  }

  if (action === "toggle_plan_milestone") {
    const planId = clipInline(body?.planId, 120);
    const milestoneId = clipInline(body?.milestoneId, 120);
    const pRef = wsRef.collection("plans").doc(planId);
    const pSnap = await pRef.get();
    if (!pSnap.exists) return res.status(404).json({ error: "Plan not found." });
    const milestones = (pSnap.data().milestones || []).map((m) =>
      m.id === milestoneId
        ? { ...m, done: !m.done, completedByName: !m.done ? meName : null }
        : m
    );
    const done = milestones.filter((m) => m.done).length;
    const progressPct = milestones.length ? Math.round((done / milestones.length) * 100) : 0;
    await pRef.update({ milestones, progressPct, updatedAt: serverTs() });
    await logWorkspaceActivity(wsRef, {
      actorUid: uid,
      actorName: meName,
      type: "plan_updated",
      summary: `updated roadmap "${pSnap.data().title}" (${progressPct}%)`,
      targetType: "plan",
      targetId: planId,
    });
    const updated = await pRef.get();
    return res.status(200).json({ plan: { ...updated.data(), id: updated.id } });
  }

  /* ── SHARED KNOWLEDGE LIBRARY ── */
  if (action === "add_library_item" || action === "add_resource") {
    assertPerm(permissions, "accessResources", "You do not have permission to add shared resources.");
    const title = clipInline(body?.title, 140);
    const url = body?.url ? safeHttpsUrl(body.url) : null;
    const content = clip(body?.content || body?.note || "", 2000);
    const kind = ["note", "link", "snippet"].includes(body?.kind) ? body.kind : url ? "link" : "note";
    const tags = cleanStringArray(body?.tags || [], { maxItems: 6, maxLen: 32 });
    if (!title) return res.status(400).json({ error: "Resource title is required." });

    const itemId = newId("slib");
    await wsRef.collection("library").doc(itemId).set({
      id: itemId,
      title,
      kind,
      url,
      content,
      tags,
      addedByUid: uid,
      addedByName: meName,
      createdAt: serverTs(),
    });
    await logWorkspaceActivity(wsRef, {
      actorUid: uid,
      actorName: meName,
      type: "resource_shared",
      summary: `added "${title}" to Shared Library`,
      targetType: "library",
      targetId: itemId,
    });
    const snap = await wsRef.collection("library").doc(itemId).get();
    return res.status(201).json({ item: { ...snap.data(), id: snap.id, createdAt: toIso(snap.data().createdAt) } });
  }

  /* ── LEGACY SHARED GOALS COMPATIBILITY ── */
  if (action === "add_goal") {
    const title = clipInline(body?.title, 160);
    if (!title) return res.status(400).json({ error: "Goal title is required." });
    const goals = Array.isArray(wsData.sharedGoals) ? [...wsData.sharedGoals] : [];
    goals.push({
      id: newId("goal"),
      title,
      done: false,
      createdBy: uid,
      createdByName: meName,
      completedByName: null,
      createdAt: new Date().toISOString(),
    });
    await wsRef.update({ sharedGoals: goals.slice(0, 40), updatedAt: serverTs() });
    const updated = await wsRef.get();
    return res.status(200).json({ workspace: serializeWorkspace(updated) });
  }

  if (action === "toggle_goal") {
    const goalId = clipInline(body?.goalId, 120);
    const goals = (wsData.sharedGoals || []).map((g) => {
      if (g.id !== goalId) return g;
      const nextDone = !g.done;
      return { ...g, done: nextDone, completedByName: nextDone ? meName : null };
    });
    await wsRef.update({ sharedGoals: goals, updatedAt: serverTs() });
    const updated = await wsRef.get();
    return res.status(200).json({ workspace: serializeWorkspace(updated) });
  }

  return res.status(400).json({ error: "Unknown collab action." });
}

module.exports = {
  VALID_ROLES,
  VALID_VISIBILITY,
  defaultPermissionsForRole,
  normalizePermissions,
  defaultMemberPrivacy,
  canViewerSeeDashboard,
  serializeWorkspace,
  requireMember,
  assertPerm,
  getMemberPrivacyMap,
  logWorkspaceActivity,
  handleCollabGet,
  handleCollabPost,
};
