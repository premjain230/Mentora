/**
 * JARVIS Personal Context Engine — Conversations Adapter
 *
 * Searches and summarizes the authenticated user's own AI conversations
 * (workspaceChats and jarvisSessions). Strictly owner-scoped.
 */

const { userRoot, isSafeId, clip, clipInline } = require("../../workspace/common");
const { serializeChat, serializeMessage } = require("../../workspace/chat");

async function searchConversations(uid, queryText = "", { limit = 12, includeJarvis = true } = {}) {
  const root = userRoot(uid);
  const q = clipInline(queryText || "", 160).toLowerCase();
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);

  const [chatsSnap, jarvisSnap] = await Promise.all([
    root.collection("workspaceChats").orderBy("updatedAt", "desc").limit(35).get().catch(() => ({ docs: [] })),
    includeJarvis
      ? root.collection("jarvisSessions").orderBy("updatedAt", "desc").limit(20).get().catch(() => ({ docs: [] }))
      : Promise.resolve({ docs: [] }),
  ]);

  const chats = (chatsSnap.docs || [])
    .map(serializeChat)
    .filter((c) => !c.archived)
    .map((c) => ({
      id: c.id,
      source: "workspaceChats",
      title: c.title,
      mode: c.mode,
      messageCount: c.messageCount,
      updatedAt: c.updatedAt,
      href: `/chat?chatId=${encodeURIComponent(c.id)}`,
    }));

  const jarvisSessions = (jarvisSnap.docs || []).map((d) => {
    const data = d.data() || {};
    return {
      id: d.id,
      source: "jarvisSessions",
      title: data.title || "JARVIS Session",
      mode: data.interactionMode || "hybrid",
      messageCount: Number(data.messageCount) || 0,
      updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : null,
      href: `/jarvis?sessionId=${encodeURIComponent(d.id)}`,
    };
  });

  const combined = [...chats, ...jarvisSessions].sort((a, b) =>
    String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
  );

  if (!q) {
    return {
      conversations: combined.slice(0, limit),
      total: combined.length,
    };
  }

  const matched = [];
  for (const conv of combined) {
    const titleLower = (conv.title || "").toLowerCase();
    let score = 0;
    if (titleLower.includes(q)) score += 50;
    for (const t of tokens) {
      if (titleLower.includes(t)) score += 15;
    }

    // Check recent messages snippet when searching workspaceChats
    if (score === 0 && conv.source === "workspaceChats") {
      const msgSnap = await root
        .collection("workspaceChats")
        .doc(conv.id)
        .collection("messages")
        .orderBy("createdAt", "desc")
        .limit(8)
        .get()
        .catch(() => ({ docs: [] }));
      for (const mDoc of msgSnap.docs) {
        const text = String(mDoc.data()?.content || "").toLowerCase();
        if (text.includes(q) || tokens.some((t) => text.includes(t))) {
          score += 10;
          conv.matchedSnippet = clipInline(mDoc.data()?.content || "", 180);
          break;
        }
      }
    }

    if (score > 0) {
      matched.push({ ...conv, matchScore: score });
    }
  }

  matched.sort((a, b) => b.matchScore - a.matchScore);
  return {
    conversations: matched.slice(0, limit),
    total: matched.length,
  };
}

async function getConversationSummary(uid, chatId, { messageLimit = 20 } = {}) {
  if (!isSafeId(chatId)) {
    throw Object.assign(new Error("Invalid conversation ID."), { statusCode: 400 });
  }
  const root = userRoot(uid);
  const chatRef = root.collection("workspaceChats").doc(chatId);
  const chatSnap = await chatRef.get();

  if (chatSnap.exists) {
    const chat = serializeChat(chatSnap);
    const msgsSnap = await chatRef
      .collection("messages")
      .orderBy("createdAt", "desc")
      .limit(Math.min(40, messageLimit))
      .get();
    const messages = msgsSnap.docs.reverse().map(serializeMessage).map((m) => ({
      id: m.id,
      role: m.role,
      content: clip(m.content, 800),
      createdAt: m.createdAt,
    }));
    return {
      source: "workspaceChats",
      conversation: {
        id: chat.id,
        title: chat.title,
        mode: chat.mode,
        messageCount: chat.messageCount,
        updatedAt: chat.updatedAt,
        href: `/chat?chatId=${encodeURIComponent(chat.id)}`,
      },
      messages,
    };
  }

  const jRef = root.collection("jarvisSessions").doc(chatId);
  const jSnap = await jRef.get();
  if (jSnap.exists) {
    const msgsSnap = await jRef
      .collection("messages")
      .orderBy("createdAt", "desc")
      .limit(Math.min(40, messageLimit))
      .get();
    const d = jSnap.data() || {};
    return {
      source: "jarvisSessions",
      conversation: {
        id: jSnap.id,
        title: d.title || "JARVIS Session",
        mode: d.interactionMode || "hybrid",
        href: `/jarvis?sessionId=${encodeURIComponent(jSnap.id)}`,
      },
      messages: msgsSnap.docs.reverse().map((m) => {
        const md = m.data() || {};
        return {
          id: m.id,
          role: md.role,
          content: clip(md.text || "", 800),
          inputMode: md.inputMode || "text",
        };
      }),
    };
  }

  return null;
}

module.exports = {
  searchConversations,
  getConversationSummary,
};
