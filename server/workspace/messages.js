/**
 * Learning Allied — Friend Chat System Backend
 *
 * Server-authoritative messaging between accepted friends with support for:
 * - Real-time Firestore conversation & message streams (read-only on client)
 * - Structured Live Practice score cards (verified from completed crucibleSessions)
 * - Sanitized AI Chat sharing (sender-controlled message selection, zero private leaks)
 * - Learning Achievement cards
 * - Read receipts, unread counts, and throttled new-message emails
 */

const {
  userRoot,
  firestore,
  adminSdk,
  serverTs,
  isSafeId,
  clip,
  clipInline,
  toIso,
  newId,
} = require("./common");
const {
  pairId,
  areFriends,
  isBlockedBetween,
  projectUserSummary,
  getVerifiedCrucibleStats,
} = require("./social");
const { getUserStreakState } = require("./streaks");
const { enqueueNotificationEvent } = require("./notification-queue");

const VALID_MESSAGE_TYPES = new Set([
  "text",
  "live_practice_score",
  "ai_chat",
  "achievement",
]);

function serializeConversation(docSnap, viewerUid, partnerSummary) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  const unreadCounts = d.unreadCounts && typeof d.unreadCounts === "object" ? d.unreadCounts : {};
  return {
    id: d.id || docSnap.id,
    participants: Array.isArray(d.participants) ? d.participants : [],
    partner: partnerSummary || null,
    lastMessageText: d.lastMessageText || "",
    lastMessageType: d.lastMessageType || "text",
    lastMessageSenderId: d.lastMessageSenderId || null,
    lastMessageAt: toIso(d.lastMessageAt),
    unreadCount: Number(unreadCounts[viewerUid]) || 0,
    updatedAt: toIso(d.updatedAt),
  };
}

function serializeChatMessage(docSnap) {
  const d = docSnap.data ? docSnap.data() : docSnap;
  return {
    id: d.id || docSnap.id,
    conversationId: d.conversationId,
    senderId: d.senderId,
    type: VALID_MESSAGE_TYPES.has(d.type) ? d.type : "text",
    text: d.text || "",
    payload: d.payload || null,
    readBy: Array.isArray(d.readBy) ? d.readBy : [],
    createdAt: toIso(d.createdAt),
  };
}

async function ensureConversationAccess(uid, conversationId) {
  if (!isSafeId(conversationId)) {
    throw Object.assign(new Error("Invalid conversation ID."), { statusCode: 400 });
  }
  const ref = firestore().collection("friendConversations").doc(conversationId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw Object.assign(new Error("Conversation not found."), { statusCode: 404 });
  }
  const data = snap.data();
  const participants = Array.isArray(data.participants) ? data.participants : [];
  if (!participants.includes(uid)) {
    throw Object.assign(new Error("Not authorized to access this conversation."), { statusCode: 403 });
  }
  const otherUid = participants.find((p) => p !== uid);
  if (!otherUid || !(await areFriends(uid, otherUid)) || (await isBlockedBetween(uid, otherUid))) {
    throw Object.assign(new Error("Messaging is only available between accepted friends."), { statusCode: 403 });
  }
  return { ref, data, otherUid };
}

async function handleMessagesGet(req, res, decoded) {
  const uid = decoded.uid;
  const action = clipInline(req.query?.action || "conversations", 40);
  const db = firestore();

  if (action === "conversations") {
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

      const myBlockedSet = new Set(myBlockedSnap.docs.map((d) => d.id));
      const revBlockedSet = new Set(revBlockSnaps.filter((s) => s.exists).map((s) => s.ref.parent.parent.id));
      const friendOkSet = new Set(friendshipSnaps.filter((s) => s.exists).map((s) => s.id));

      for (const uSnap of userSnaps) {
        const pid = uSnap.id;
        if (
          uSnap.exists &&
          friendOkSet.has(pairId(uid, pid)) &&
          !myBlockedSet.has(pid) &&
          !revBlockedSet.has(pid)
        ) {
          partnerMap.set(pid, projectUserSummary(pid, uSnap.data()));
        }
      }
    }

    const conversations = snap.docs
      .map((d) => {
        const other = (d.data().participants || []).find((p) => p !== uid);
        const partner = other ? partnerMap.get(other) : null;
        if (!partner) return null;
        return serializeConversation(d, uid, partner);
      })
      .filter(Boolean)
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));

    return res.status(200).json({ conversations });
  }

  if (action === "messages") {
    const conversationId = clipInline(req.query?.conversationId, 140);
    const limitCount = Math.min(80, Math.max(10, Number(req.query?.limit) || 50));
    const { ref } = await ensureConversationAccess(uid, conversationId);

    const msgSnap = await ref
      .collection("messages")
      .orderBy("createdAt", "desc")
      .limit(limitCount)
      .get();

    const messages = msgSnap.docs.map(serializeChatMessage).reverse();
    return res.status(200).json({ messages });
  }

  if (action === "shareable_items") {
    const [crucibleSnap, chatsSnap, userSnap, streakState] = await Promise.all([
      userRoot(uid)
        .collection("crucibleSessions")
        .where("status", "==", "completed")
        .orderBy("updatedAt", "desc")
        .limit(15)
        .get()
        .catch(() => ({ docs: [] })),
      userRoot(uid)
        .collection("workspaceChats")
        .orderBy("updatedAt", "desc")
        .limit(15)
        .get()
        .catch(() => ({ docs: [] })),
      userRoot(uid).get().catch(() => null),
      getUserStreakState(uid, undefined, { skipLostEmail: true }).catch(() => null),
    ]);

    const livePracticeResults = crucibleSnap.docs
      .map((d) => {
        const s = d.data();
        if (!s.feedback) return null;
        return {
          sessionId: d.id,
          category: s.category || "job_interview",
          categoryLabel: s.categoryLabel || "Live Practice",
          objective: s.objective || "",
          difficulty: s.difficulty || "realistic",
          overallScore: s.feedback.overallScore,
          overallAssessment: s.feedback.overallAssessment,
          communicationClarity: s.feedback.communicationClarity,
          reasoningQuality: s.feedback.reasoningQuality,
          subjectKnowledge: s.feedback.subjectKnowledge,
          confidenceIndicators: s.feedback.confidenceIndicators,
          strongResponses: s.feedback.strongResponses || [],
          areasForImprovement: s.feedback.areasForImprovement || [],
          completedAt: toIso(s.updatedAt || s.createdAt),
        };
      })
      .filter(Boolean);

    const aiChats = chatsSnap.docs
      .map((d) => {
        const c = d.data();
        if (c.archived) return null;
        return {
          chatId: d.id,
          title: c.title || "AI Chat",
          mode: c.mode || "general",
          messageCount: Number(c.messageCount) || 0,
          updatedAt: toIso(c.updatedAt),
        };
      })
      .filter(Boolean);

    const userData = userSnap?.exists ? userSnap.data() : {};
    const crucibleStats = await getVerifiedCrucibleStats(uid, userData);
    const achievements = [];
    if (crucibleStats?.highestScore !== null) {
      achievements.push({
        id: "best_live_practice",
        title: `Personal Best: ${crucibleStats.highestScore}/100`,
        subtitle: crucibleStats.bestCategoryLabel || "Live Practice",
        metric: `${crucibleStats.highestScore}/100`,
      });
    }
    if ((streakState?.currentStreak || 0) >= 1) {
      achievements.push({
        id: "active_streak",
        title: `${streakState.currentStreak}-Day Learning Streak`,
        subtitle: `Longest: ${streakState.longestStreak} days`,
        metric: `${streakState.currentStreak}d`,
      });
    }

    return res.status(200).json({
      livePracticeResults,
      aiChats,
      achievements,
    });
  }

  if (action === "chat_preview") {
    const chatId = clipInline(req.query?.chatId, 120);
    if (!isSafeId(chatId)) return res.status(400).json({ error: "Invalid chat ID." });

    const chatRef = userRoot(uid).collection("workspaceChats").doc(chatId);
    const chatSnap = await chatRef.get();
    if (!chatSnap.exists) return res.status(404).json({ error: "Chat not found." });

    const msgSnap = await chatRef.collection("messages").orderBy("createdAt", "asc").limit(40).get();
    const messages = msgSnap.docs.map((d) => {
      const m = d.data();
      return {
        id: d.id,
        role: m.role === "user" ? "user" : "assistant",
        content: clip(m.content || "", 1500),
        createdAt: toIso(m.createdAt),
      };
    });

    return res.status(200).json({
      chat: {
        id: chatSnap.id,
        title: chatSnap.data().title || "AI Chat",
        mode: chatSnap.data().mode || "general",
      },
      messages,
    });
  }

  return res.status(400).json({ error: "Unknown messages action." });
}

async function handleMessagesPost(req, res, decoded, body) {
  const uid = decoded.uid;
  const action = clipInline(body?.action, 40);
  const db = firestore();

  if (action === "open_conversation") {
    const friendUid = clipInline(body?.friendUid, 120);
    if (!isSafeId(friendUid) || friendUid === uid) {
      return res.status(400).json({ error: "Invalid friend ID." });
    }
    if (!(await areFriends(uid, friendUid)) || (await isBlockedBetween(uid, friendUid))) {
      return res.status(403).json({ error: "You can only message accepted friends." });
    }

    const convId = pairId(uid, friendUid);
    const convRef = db.collection("friendConversations").doc(convId);
    const snap = await convRef.get();
    if (!snap.exists) {
      await convRef.set({
        id: convId,
        participants: [uid, friendUid].sort(),
        lastMessageText: "",
        lastMessageType: "text",
        lastMessageSenderId: null,
        lastMessageAt: null,
        unreadCounts: { [uid]: 0, [friendUid]: 0 },
        createdAt: serverTs(),
        updatedAt: serverTs(),
      });
    }

    const [freshSnap, partnerSnap] = await Promise.all([convRef.get(), userRoot(friendUid).get()]);
    const partner = partnerSnap.exists ? projectUserSummary(friendUid, partnerSnap.data()) : null;
    return res.status(200).json({
      conversation: serializeConversation(freshSnap, uid, partner),
    });
  }

  if (action === "send_message") {
    const conversationId = clipInline(body?.conversationId, 140);
    const type = VALID_MESSAGE_TYPES.has(body?.type) ? body.type : "text";
    const { ref: convRef, otherUid } = await ensureConversationAccess(uid, conversationId);

    let text = clip(body?.text || "", 2000);
    let payload = null;
    let previewSummary = text;

    if (type === "text") {
      if (!text) return res.status(400).json({ error: "Message text cannot be empty." });
    } else if (type === "live_practice_score") {
      const sessionId = clipInline(body?.sessionId, 120);
      if (!isSafeId(sessionId)) return res.status(400).json({ error: "Invalid Live Practice session." });
      const sSnap = await userRoot(uid).collection("crucibleSessions").doc(sessionId).get();
      if (!sSnap.exists || sSnap.data()?.status !== "completed" || !sSnap.data()?.feedback) {
        return res.status(404).json({ error: "Completed Live Practice session not found." });
      }
      const s = sSnap.data();
      const fb = s.feedback;
      payload = {
        sessionId,
        categoryLabel: s.categoryLabel || "Live Practice",
        objective: clipInline(s.objective || "", 180),
        difficulty: s.difficulty || "realistic",
        overallScore: fb.overallScore,
        overallAssessment: clip(fb.overallAssessment || "", 600),
        communicationClarity: fb.communicationClarity || null,
        reasoningQuality: fb.reasoningQuality || null,
        subjectKnowledge: fb.subjectKnowledge || null,
        confidenceIndicators: fb.confidenceIndicators || null,
        strongResponses: Array.isArray(fb.strongResponses) ? fb.strongResponses.slice(0, 3) : [],
        areasForImprovement: Array.isArray(fb.areasForImprovement) ? fb.areasForImprovement.slice(0, 3) : [],
        completedAt: toIso(s.updatedAt || s.createdAt),
      };
      if (!text) {
        text = `Shared a Live Practice result: ${payload.categoryLabel} (${payload.overallScore}/100)`;
      }
      previewSummary = `Shared Live Practice score: ${payload.overallScore}/100 (${payload.categoryLabel})`;
    } else if (type === "ai_chat") {
      const chatId = clipInline(body?.chatId, 120);
      const selectedIds = Array.isArray(body?.selectedMessageIds) ? body.selectedMessageIds.slice(0, 20) : [];
      if (!isSafeId(chatId)) return res.status(400).json({ error: "Invalid AI chat ID." });

      const chatRef = userRoot(uid).collection("workspaceChats").doc(chatId);
      const chatSnap = await chatRef.get();
      if (!chatSnap.exists) return res.status(404).json({ error: "AI chat not found." });

      const msgSnap = await chatRef.collection("messages").orderBy("createdAt", "asc").limit(40).get();
      const allowedSet = selectedIds.length ? new Set(selectedIds) : null;
      const sanitizedMessages = msgSnap.docs
        .filter((d) => !allowedSet || allowedSet.has(d.id))
        .slice(0, 12)
        .map((d) => {
          const m = d.data();
          return {
            role: m.role === "user" ? "user" : "assistant",
            content: clip(m.content || "", 1200),
          };
        });

      if (!sanitizedMessages.length) {
        return res.status(400).json({ error: "Select at least one message to share." });
      }

      payload = {
        chatTitle: clipInline(chatSnap.data().title || "AI Conversation", 120),
        mode: chatSnap.data().mode || "general",
        note: clipInline(body?.note || "", 240),
        messages: sanitizedMessages,
      };
      if (!text) {
        text = `Shared an AI conversation: ${payload.chatTitle}`;
      }
      previewSummary = `Shared AI chat: ${payload.chatTitle}`;
    } else if (type === "achievement") {
      const achievementTitle = clipInline(body?.title || "", 120);
      const achievementSubtitle = clipInline(body?.subtitle || "", 160);
      const metric = clipInline(body?.metric || "", 40);
      if (!achievementTitle) return res.status(400).json({ error: "Achievement title is required." });
      payload = { title: achievementTitle, subtitle: achievementSubtitle, metric };
      if (!text) text = `Shared achievement: ${achievementTitle}`;
      previewSummary = `Shared achievement: ${achievementTitle}`;
    }

    const msgId = newId("fmsg");
    const msgRef = convRef.collection("messages").doc(msgId);
    const FieldValue = adminSdk().firestore.FieldValue;

    await Promise.all([
      msgRef.set({
        id: msgId,
        conversationId,
        senderId: uid,
        type,
        text,
        payload,
        readBy: [uid],
        createdAt: serverTs(),
      }),
      convRef.update({
        lastMessageText: clipInline(previewSummary, 180),
        lastMessageType: type,
        lastMessageSenderId: uid,
        lastMessageAt: serverTs(),
        updatedAt: serverTs(),
        [`unreadCounts.${otherUid}`]: FieldValue.increment(1),
      }),
    ]);

    const meSnap = await userRoot(uid).get().catch(() => null);
    const fromName = meSnap?.data()?.displayName || meSnap?.data()?.name || "Your friend";

    void enqueueNotificationEvent(otherUid, {
      category: "direct_message",
      senderUid: uid,
      senderName: fromName,
      summary: `${fromName} sent you a message on Learning Allied`,
      href: `/messages?c=${encodeURIComponent(conversationId)}`,
      dedupeKey: `dm_${msgId}`,
      count: 1,
    }).catch(() => {});

    const saved = await msgRef.get();
    return res.status(201).json({ message: serializeChatMessage(saved) });
  }

  if (action === "mark_read") {
    const conversationId = clipInline(body?.conversationId, 140);
    const { ref: convRef } = await ensureConversationAccess(uid, conversationId);
    const FieldValue = adminSdk().firestore.FieldValue;

    await convRef.update({ [`unreadCounts.${uid}`]: 0 });

    const recentSnap = await convRef.collection("messages").orderBy("createdAt", "desc").limit(25).get();
    const batch = db.batch();
    let updates = 0;
    for (const d of recentSnap.docs) {
      const data = d.data();
      if (data.senderId !== uid && (!Array.isArray(data.readBy) || !data.readBy.includes(uid))) {
        batch.update(d.ref, { readBy: FieldValue.arrayUnion(uid) });
        updates += 1;
      }
    }
    if (updates > 0) await batch.commit();
    return res.status(200).json({ marked: updates });
  }

  return res.status(400).json({ error: "Unknown messages action." });
}

module.exports = {
  handleMessagesGet,
  handleMessagesPost,
};
