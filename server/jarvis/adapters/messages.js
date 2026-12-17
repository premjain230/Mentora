/**
 * JARVIS Personal Context Engine — Messaging Adapter
 *
 * Strictly enforces accepted-friend relationships, block checks, and
 * sender identity. Uses idempotency keys to prevent duplicate sends.
 */

const {
  userRoot,
  firestore,
  adminSdk,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  newId,
} = require("../../workspace/common");
const {
  pairId,
  areFriends,
  isBlockedBetween,
  projectUserSummary,
} = require("../../workspace/social");
const {
  serializeConversation,
  serializeChatMessage,
  ensureConversationAccess,
} = require("../../workspace/messages");
const { enqueueNotificationEvent } = require("../../workspace/notification-queue");

async function getMessageThreads(uid, { limit = 20 } = {}) {
  const db = firestore();
  const snap = await db
    .collection("friendConversations")
    .where("participants", "array-contains", uid)
    .limit(50)
    .get();

  const partnerUids = Array.from(
    new Set(
      snap.docs
        .map((d) => (d.data().participants || []).find((p) => p !== uid))
        .filter(Boolean)
    )
  );

  const partnerMap = new Map();
  if (partnerUids.length > 0) {
    const [userSnaps, friendshipSnaps, myBlockedSnap, revBlockSnaps] = await Promise.all([
      db.getAll(...partnerUids.map((pid) => userRoot(pid))),
      db.getAll(...partnerUids.map((pid) => db.collection("friendships").doc(pairId(uid, pid)))),
      userRoot(uid).collection("blocked").limit(200).get(),
      db.getAll(...partnerUids.map((pid) => userRoot(pid).collection("blocked").doc(uid))),
    ]);

    const myBlocked = new Set(myBlockedSnap.docs.map((d) => d.id));
    const revBlocked = new Set(
      revBlockSnaps.filter((s) => s.exists).map((s) => s.ref.parent.parent.id)
    );
    const friendOk = new Set(friendshipSnaps.filter((s) => s.exists).map((s) => s.id));

    for (const uSnap of userSnaps) {
      const pid = uSnap.id;
      if (uSnap.exists && friendOk.has(pairId(uid, pid)) && !myBlocked.has(pid) && !revBlocked.has(pid)) {
        partnerMap.set(pid, projectUserSummary(pid, uSnap.data()));
      }
    }
  }

  const threads = snap.docs
    .map((d) => {
      const other = (d.data().participants || []).find((p) => p !== uid);
      const partner = other ? partnerMap.get(other) : null;
      if (!partner) return null;
      return {
        ...serializeConversation(d, uid, partner),
        href: `/messages?c=${encodeURIComponent(d.id)}`,
      };
    })
    .filter(Boolean)
    .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")))
    .slice(0, limit);

  return { threads, total: threads.length };
}

async function getMessageThread(uid, { conversationId, friendUid, limit = 25 } = {}) {
  let targetConvId = clipInline(conversationId || "", 140);
  if (!targetConvId && isSafeId(friendUid) && friendUid !== uid) {
    if (!(await areFriends(uid, friendUid)) || (await isBlockedBetween(uid, friendUid))) {
      throw Object.assign(new Error("Messaging is only available between accepted friends."), {
        statusCode: 403,
      });
    }
    targetConvId = pairId(uid, friendUid);
  }
  if (!isSafeId(targetConvId)) {
    throw Object.assign(new Error("Valid conversationId or friendUid is required."), { statusCode: 400 });
  }

  const db = firestore();
  const ref = db.collection("friendConversations").doc(targetConvId);
  const snap = await ref.get();
  if (!snap.exists) {
    // Check if friendUid was supplied and is an eligible friend with no messages yet
    if (isSafeId(friendUid) && (await areFriends(uid, friendUid)) && !(await isBlockedBetween(uid, friendUid))) {
      return { conversationId: targetConvId, messages: [], href: `/messages?c=${encodeURIComponent(targetConvId)}` };
    }
    throw Object.assign(new Error("Conversation not found."), { statusCode: 404 });
  }

  const { otherUid } = await ensureConversationAccess(uid, targetConvId);
  const safeLimit = Math.min(60, Math.max(1, Number(limit) || 25));
  const msgSnap = await ref
    .collection("messages")
    .orderBy("createdAt", "desc")
    .limit(safeLimit)
    .get();

  const partnerSnap = await userRoot(otherUid).get().catch(() => null);
  const partner = partnerSnap?.exists ? projectUserSummary(otherUid, partnerSnap.data()) : null;

  return {
    conversationId: targetConvId,
    partner,
    messages: msgSnap.docs.map(serializeChatMessage).reverse(),
    href: `/messages?c=${encodeURIComponent(targetConvId)}`,
  };
}

async function sendFriendMessage(uid, { friendUid, conversationId, text, idempotencyKey } = {}) {
  const cleanText = clip(text || "", 2000);
  if (!cleanText) {
    throw Object.assign(new Error("Message text cannot be empty."), { statusCode: 400 });
  }

  let targetFriendUid = clipInline(friendUid || "", 120);
  let targetConvId = clipInline(conversationId || "", 140);

  if (!targetConvId && isSafeId(targetFriendUid)) {
    targetConvId = pairId(uid, targetFriendUid);
  }

  if (!isSafeId(targetConvId)) {
    throw Object.assign(new Error("Valid friendUid or conversationId is required."), { statusCode: 400 });
  }

  // Idempotency deduplication check before writing
  const cleanKey = clipInline(idempotencyKey || "", 120);
  const idemRef = cleanKey
    ? userRoot(uid).collection("jarvisIdempotency").doc(`msg_${cleanKey}`)
    : null;
  if (idemRef) {
    const existing = await idemRef.get().catch(() => null);
    if (existing?.exists) {
      const prev = existing.data();
      return {
        verified: true,
        deduplicated: true,
        conversationId: prev.conversationId,
        recipientUid: prev.recipientUid,
        message: prev.message,
        href: `/messages?c=${encodeURIComponent(prev.conversationId)}`,
      };
    }
  }

  const db = firestore();
  const convRef = db.collection("friendConversations").doc(targetConvId);
  let convSnap = await convRef.get();

  if (!convSnap.exists) {
    if (!isSafeId(targetFriendUid) || targetFriendUid === uid) {
      throw Object.assign(new Error("Valid friendUid is required to start a conversation."), { statusCode: 400 });
    }
    if (!(await areFriends(uid, targetFriendUid)) || (await isBlockedBetween(uid, targetFriendUid))) {
      throw Object.assign(new Error("You can only message accepted friends."), { statusCode: 403 });
    }
    await convRef.set({
      id: targetConvId,
      participants: [uid, targetFriendUid].sort(),
      lastMessageText: "",
      lastMessageType: "text",
      lastMessageSenderId: null,
      lastMessageAt: null,
      unreadCounts: { [uid]: 0, [targetFriendUid]: 0 },
      createdAt: serverTs(),
      updatedAt: serverTs(),
    });
    convSnap = await convRef.get();
  }

  const access = await ensureConversationAccess(uid, targetConvId);
  targetFriendUid = access.otherUid;

  const msgId = newId("fmsg");
  const msgRef = convRef.collection("messages").doc(msgId);
  const FieldValue = adminSdk().firestore.FieldValue;

  await Promise.all([
    msgRef.set({
      id: msgId,
      conversationId: targetConvId,
      senderId: uid,
      type: "text",
      text: cleanText,
      payload: null,
      readBy: [uid],
      sentViaJarvis: true,
      createdAt: serverTs(),
    }),
    convRef.update({
      lastMessageText: clipInline(cleanText, 180),
      lastMessageType: "text",
      lastMessageSenderId: uid,
      lastMessageAt: serverTs(),
      updatedAt: serverTs(),
      [`unreadCounts.${targetFriendUid}`]: FieldValue.increment(1),
    }),
  ]);

  const savedSnap = await msgRef.get();
  if (!savedSnap.exists) {
    throw new Error("Message could not be verified after sending.");
  }

  const serialized = serializeChatMessage(savedSnap);
  if (idemRef) {
    await idemRef
      .set({
        conversationId: targetConvId,
        recipientUid: targetFriendUid,
        message: serialized,
        createdAt: serverTs(),
      })
      .catch(() => {});
  }

  const [meSnap, recipientSnap] = await Promise.all([
    userRoot(uid).get().catch(() => null),
    userRoot(targetFriendUid).get().catch(() => null),
  ]);
  const fromName = meSnap?.data()?.displayName || meSnap?.data()?.name || "Your friend";
  const recipientName =
    recipientSnap?.data()?.displayName || recipientSnap?.data()?.name || "Friend";

  void enqueueNotificationEvent(targetFriendUid, {
    category: "direct_message",
    senderUid: uid,
    senderName: fromName,
    summary: `${fromName} sent you a message on Learning Allied`,
    href: `/messages?c=${encodeURIComponent(targetConvId)}`,
    dedupeKey: `dm_${msgId}`,
    count: 1,
  }).catch(() => {});

  return {
    verified: true,
    conversationId: targetConvId,
    recipientUid: targetFriendUid,
    recipientName,
    message: serialized,
    href: `/messages?c=${encodeURIComponent(targetConvId)}`,
  };
}

module.exports = {
  getMessageThreads,
  getMessageThread,
  sendFriendMessage,
};
