/**
 * Learning Allied — Collaborative Friend Learning Dashboard Backend
 *
 * Shared learning spaces where friends explicitly accept invitations to join,
 * collaborate on shared learning goals & resources, and converse with a shared
 * AI learning assistant scoped strictly to the workspace context.
 */

const {
  userRoot,
  firestore,
  adminSdk,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  safeHttpsUrl,
  toIso,
  newId,
  checkAndIncrementChat,
} = require("./common");
const { aiComplete } = require("./ai-service");
const {
  areFriends,
  isBlockedBetween,
  createNotification,
  projectUserSummary,
} = require("./social");
const { sendWorkspaceInviteEmail } = require("./email");

function serializeWorkspace(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    name: d.name || "Shared Learning Space",
    description: d.description || "",
    topic: d.topic || "",
    ownerId: d.ownerId,
    memberIds: Array.isArray(d.memberIds) ? d.memberIds : [],
    members: d.members && typeof d.members === "object" ? d.members : {},
    sharedGoals: Array.isArray(d.sharedGoals) ? d.sharedGoals : [],
    sharedResources: Array.isArray(d.sharedResources) ? d.sharedResources : [],
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeWorkspaceMessage(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    workspaceId: d.workspaceId,
    senderId: d.senderId,
    senderName: d.senderName || "Learner",
    role: d.role === "assistant" ? "assistant" : "user",
    content: d.content || "",
    createdAt: toIso(d.createdAt),
  };
}

async function requireMember(uid, workspaceId) {
  if (!isSafeId(workspaceId)) {
    throw Object.assign(new Error("Invalid workspace ID."), { statusCode: 400 });
  }
  const ref = firestore().collection("collabWorkspaces").doc(workspaceId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw Object.assign(new Error("Collaborative workspace not found."), { statusCode: 404 });
  }
  const data = snap.data();
  if (!Array.isArray(data.memberIds) || !data.memberIds.includes(uid)) {
    throw Object.assign(new Error("You are not a member of this workspace."), { statusCode: 403 });
  }
  return { ref, data };
}

async function handleCollabGet(req, res, decoded) {
  const uid = decoded.uid;
  const action = clipInline(req.query?.action || "list", 40);
  const db = firestore();

  if (action === "list") {
    const [wsSnap, invitesSnap] = await Promise.all([
      db.collection("collabWorkspaces").where("memberIds", "array-contains", uid).orderBy("updatedAt", "desc").limit(30).get(),
      db.collection("collabInvites").where("inviteeId", "==", uid).where("status", "==", "pending").limit(30).get(),
    ]);

    const workspaces = wsSnap.docs.map(serializeWorkspace);
    const pendingInvites = invitesSnap.docs.map((d) => {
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

    return res.status(200).json({ workspaces, pendingInvites });
  }

  if (action === "detail") {
    const workspaceId = clipInline(req.query?.workspaceId, 120);
    const { ref, data } = await requireMember(uid, workspaceId);

    const [msgSnap, invitesSnap] = await Promise.all([
      ref.collection("messages").orderBy("createdAt", "asc").limit(80).get(),
      db.collection("collabInvites").where("workspaceId", "==", workspaceId).where("status", "==", "pending").limit(20).get(),
    ]);

    return res.status(200).json({
      workspace: serializeWorkspace({ id: ref.id, data: () => data }),
      messages: msgSnap.docs.map(serializeWorkspaceMessage),
      pendingInvites: invitesSnap.docs.map((d) => ({
        id: d.id,
        inviteeId: d.data().inviteeId,
        inviteeName: d.data().inviteeName || "Friend",
        createdAt: toIso(d.data().createdAt),
      })),
    });
  }

  return res.status(400).json({ error: "Unknown collab action." });
}

async function createInvitesForFriends({ workspaceId, workspaceName, workspaceTopic, inviterUid, inviterName, inviteeUids }) {
  const db = firestore();
  const created = [];
  for (const targetUid of (inviteeUids || []).slice(0, 10)) {
    if (!isSafeId(targetUid) || targetUid === inviterUid) continue;
    if (!(await areFriends(inviterUid, targetUid)) || (await isBlockedBetween(inviterUid, targetUid))) {
      continue;
    }

    const existing = await db
      .collection("collabInvites")
      .where("workspaceId", "==", workspaceId)
      .where("inviteeId", "==", targetUid)
      .where("status", "==", "pending")
      .limit(1)
      .get();
    if (!existing.empty) continue;

    const targetSnap = await userRoot(targetUid).get().catch(() => null);
    const targetName = targetSnap?.data()?.displayName || "Friend";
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

    void sendWorkspaceInviteEmail({
      inviteId,
      workspaceId,
      workspaceName,
      inviterName,
      toUid: targetUid,
    }).catch(() => {});

    created.push(inviteId);
  }
  return created;
}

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

    const wsDoc = {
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
        },
      },
      sharedGoals: [],
      sharedResources: [],
      createdAt: serverTs(),
      updatedAt: serverTs(),
    };

    await db.collection("collabWorkspaces").doc(wsId).set(wsDoc);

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

    const saved = await db.collection("collabWorkspaces").doc(wsId).get();
    return res.status(201).json({ workspace: serializeWorkspace(saved) });
  }

  if (action === "invite_friends") {
    const workspaceId = clipInline(body?.workspaceId, 120);
    const inviteeUids = Array.isArray(body?.inviteeUids) ? body.inviteeUids : [];
    const { data } = await requireMember(uid, workspaceId);
    const meSnap = await userRoot(uid).get();
    const inviterName = meSnap.data()?.displayName || "A friend";

    const invited = await createInvitesForFriends({
      workspaceId,
      workspaceName: data.name,
      workspaceTopic: data.topic,
      inviterUid: uid,
      inviterName,
      inviteeUids: inviteeUids.filter((id) => !(data.memberIds || []).includes(id)),
    });
    return res.status(200).json({ invitedCount: invited.length });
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
      tx.update(invRef, {
        status: accept ? "accepted" : "declined",
        updatedAt: serverTs(),
      });

      if (accept) {
        const wsRef = db.collection("collabWorkspaces").doc(workspaceId);
        const wsSnap = await tx.get(wsRef);
        if (!wsSnap.exists) throw Object.assign(new Error("Workspace no longer exists."), { statusCode: 404 });
        const FieldValue = adminSdk().firestore.FieldValue;
        tx.update(wsRef, {
          memberIds: FieldValue.arrayUnion(uid),
          [`members.${uid}`]: {
            uid,
            role: "member",
            displayName: meSummary.displayName,
            username: meSummary.username,
            photoURL: meSummary.photoURL,
            joinedAt: new Date().toISOString(),
          },
          updatedAt: serverTs(),
        });
      }
    });

    return res.status(200).json({ accepted: accept, workspaceId });
  }

  if (action === "leave_workspace") {
    const workspaceId = clipInline(body?.workspaceId, 120);
    const { ref, data } = await requireMember(uid, workspaceId);
    if (data.ownerId === uid) {
      return res.status(400).json({ error: "Workspace owners cannot leave; delete the workspace instead." });
    }
    const FieldValue = adminSdk().firestore.FieldValue;
    await ref.update({
      memberIds: FieldValue.arrayRemove(uid),
      [`members.${uid}`]: FieldValue.delete(),
      updatedAt: serverTs(),
    });
    return res.status(200).json({ left: true });
  }

  if (action === "delete_workspace") {
    const workspaceId = clipInline(body?.workspaceId, 120);
    const { ref, data } = await requireMember(uid, workspaceId);
    if (data.ownerId !== uid) {
      return res.status(403).json({ error: "Only the workspace owner can delete this workspace." });
    }
    const msgs = await ref.collection("messages").limit(200).get();
    const batch = db.batch();
    msgs.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(ref);
    await batch.commit();
    return res.status(200).json({ deleted: true });
  }

  if (action === "add_goal") {
    const workspaceId = clipInline(body?.workspaceId, 120);
    const title = clipInline(body?.title, 160);
    if (!title) return res.status(400).json({ error: "Goal title is required." });
    const { ref, data } = await requireMember(uid, workspaceId);
    const meSnap = await userRoot(uid).get();
    const meName = meSnap.data()?.displayName || "Member";
    const goals = Array.isArray(data.sharedGoals) ? [...data.sharedGoals] : [];
    if (goals.length >= 40) return res.status(400).json({ error: "Maximum of 40 shared goals reached." });

    goals.push({
      id: newId("goal"),
      title,
      done: false,
      createdBy: uid,
      createdByName: meName,
      completedByName: null,
      createdAt: new Date().toISOString(),
    });

    await ref.update({ sharedGoals: goals, updatedAt: serverTs() });
    const updated = await ref.get();
    return res.status(200).json({ workspace: serializeWorkspace(updated) });
  }

  if (action === "toggle_goal") {
    const workspaceId = clipInline(body?.workspaceId, 120);
    const goalId = clipInline(body?.goalId, 120);
    const { ref, data } = await requireMember(uid, workspaceId);
    const meSnap = await userRoot(uid).get();
    const meName = meSnap.data()?.displayName || "Member";

    const goals = (data.sharedGoals || []).map((g) => {
      if (g.id !== goalId) return g;
      const nextDone = !g.done;
      return {
        ...g,
        done: nextDone,
        completedByName: nextDone ? meName : null,
      };
    });

    await ref.update({ sharedGoals: goals, updatedAt: serverTs() });
    const updated = await ref.get();
    return res.status(200).json({ workspace: serializeWorkspace(updated) });
  }

  if (action === "add_resource") {
    const workspaceId = clipInline(body?.workspaceId, 120);
    const title = clipInline(body?.title, 140);
    const url = body?.url ? safeHttpsUrl(body.url) : null;
    const note = clip(body?.note || "", 500);
    if (!title) return res.status(400).json({ error: "Resource title is required." });

    const { ref, data } = await requireMember(uid, workspaceId);
    const meSnap = await userRoot(uid).get();
    const meName = meSnap.data()?.displayName || "Member";
    const resources = Array.isArray(data.sharedResources) ? [...data.sharedResources] : [];
    if (resources.length >= 40) return res.status(400).json({ error: "Maximum of 40 shared resources reached." });

    resources.unshift({
      id: newId("res"),
      title,
      url,
      note,
      addedBy: uid,
      addedByName: meName,
      createdAt: new Date().toISOString(),
    });

    await ref.update({ sharedResources: resources, updatedAt: serverTs() });
    const updated = await ref.get();
    return res.status(200).json({ workspace: serializeWorkspace(updated) });
  }

  if (action === "send_message") {
    const workspaceId = clipInline(body?.workspaceId, 120);
    const content = clip(body?.content || "", 2500);
    const askAi = body?.askAi === true;
    if (!content) return res.status(400).json({ error: "Message cannot be empty." });

    const { ref, data } = await requireMember(uid, workspaceId);
    const meSnap = await userRoot(uid).get();
    const senderName = meSnap.data()?.displayName || meSnap.data()?.name || "Learner";

    const userMsgId = newId("cmsg");
    await ref.collection("messages").doc(userMsgId).set({
      id: userMsgId,
      workspaceId,
      senderId: uid,
      senderName,
      role: "user",
      content,
      createdAt: serverTs(),
    });
    await ref.update({ updatedAt: serverTs() });

    let aiMessage = null;
    if (askAi) {
      const quota = await checkAndIncrementChat(uid);
      if (!quota.allowed) {
        return res.status(429).json({
          error: quota.reason || "Daily AI chat limit reached.",
        });
      }

      const historySnap = await ref.collection("messages").orderBy("createdAt", "desc").limit(14).get();
      const history = historySnap.docs
        .map((d) => d.data())
        .reverse()
        .map((m) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: m.role === "assistant" ? m.content : `${m.senderName}: ${m.content}`,
        }));

      const goalsText = (data.sharedGoals || [])
        .map((g) => `- [${g.done ? "x" : " "}] ${g.title}`)
        .join("\n") || "None yet.";
      const resourcesText = (data.sharedResources || [])
        .slice(0, 8)
        .map((r) => `- ${r.title}${r.note ? `: ${r.note}` : ""}`)
        .join("\n") || "None yet.";

      const systemPrompt = `You are the shared AI learning assistant inside the collaborative Learning Allied workspace "${data.name}".
Topic: ${data.topic || "General Collaborative Learning"}
Description: ${data.description || "Friends learning together."}
Shared Learning Goals:
${goalsText}

Shared Resources:
${resourcesText}

Guidelines:
- Help the group learn, break down concepts, quiz each other, and make progress on their shared goals.
- Never reference or assume private user data outside this shared workspace.
- Keep responses clear, structured, and actionable.`;

      const aiRes = await aiComplete({
        messages: [{ role: "system", content: systemPrompt }, ...history],
        maxTokens: 1200,
        temperature: 0.4,
      });

      const aiText = typeof aiRes === "string" ? aiRes : aiRes?.content || "I couldn't generate a response right now.";
      const aiMsgId = newId("cmsg");
      await ref.collection("messages").doc(aiMsgId).set({
        id: aiMsgId,
        workspaceId,
        senderId: "ai_tutor",
        senderName: "Learning Allied AI",
        role: "assistant",
        content: clip(aiText, 4000),
        createdAt: serverTs(),
      });
      await ref.update({ updatedAt: serverTs() });
      const aiSnap = await ref.collection("messages").doc(aiMsgId).get();
      aiMessage = serializeWorkspaceMessage(aiSnap);
    }

    const userSnap = await ref.collection("messages").doc(userMsgId).get();
    return res.status(201).json({
      message: serializeWorkspaceMessage(userSnap),
      aiMessage,
    });
  }

  return res.status(400).json({ error: "Unknown collab action." });
}

module.exports = {
  handleCollabGet,
  handleCollabPost,
};
