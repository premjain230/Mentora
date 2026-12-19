/**
 * JARVIS Agent-to-Agent Communication Bus
 *
 * Structured, bounded messaging registry attached to a SharedWorkspace.
 * Enforces:
 *   - Valid message types (INFORMATION, QUESTION, REQUEST, RESULT, WARNING,
 *     DISAGREEMENT, VERIFICATION, REVISION)
 *   - Total task message limit
 *   - Per-pair message limit (prevents ping-pong loops)
 *   - Duplicate message prevention via content fingerprint
 */

const crypto = require("crypto");
const { MESSAGE_TYPES, MESSAGE_STATUSES, DEFAULT_LIMITS } = require("./constants");
const { newId, clip, clipInline } = require("../../workspace/common");

const VALID_TYPES = new Set(Object.values(MESSAGE_TYPES));

function messageFingerprint({ senderAgent, receiverAgent, messageType, content }) {
  return crypto
    .createHash("sha256")
    .update(`${senderAgent}|${receiverAgent}|${messageType}|${String(content || "").trim().toLowerCase()}`)
    .digest("hex")
    .slice(0, 16);
}

class AgentMessageBus {
  constructor(workspace, { maxMessages = DEFAULT_LIMITS.maxMessagesPerTask, maxPerPair = DEFAULT_LIMITS.maxMessagesBetweenPair } = {}) {
    this.workspace = workspace;
    this.maxMessages = maxMessages;
    this.maxPerPair = maxPerPair;
    this.seenFingerprints = new Set();
    this.pairCounts = new Map();
  }

  send({
    senderAgent,
    receiverAgent,
    messageType = MESSAGE_TYPES.INFORMATION,
    content,
    evidenceRefs = [],
  }) {
    const cleanType = VALID_TYPES.has(messageType) ? messageType : MESSAGE_TYPES.INFORMATION;
    const cleanSender = clipInline(senderAgent || "jarvis", 64);
    const cleanReceiver = clipInline(receiverAgent || "jarvis", 64);
    const cleanContent = clip(content || "", 2400);

    if (!cleanContent) {
      return { delivered: false, status: MESSAGE_STATUSES.REJECTED, reason: "Message content is empty." };
    }

    if (this.workspace.messages.length >= this.maxMessages) {
      return {
        delivered: false,
        status: MESSAGE_STATUSES.REJECTED,
        reason: `Task message limit reached (${this.maxMessages}).`,
      };
    }

    const pairKey = [cleanSender, cleanReceiver].sort().join("::");
    const pairCount = this.pairCounts.get(pairKey) || 0;
    if (pairCount >= this.maxPerPair) {
      return {
        delivered: false,
        status: MESSAGE_STATUSES.REJECTED,
        reason: `Conversation limit reached between "${cleanSender}" and "${cleanReceiver}" (${this.maxPerPair}).`,
      };
    }

    const fp = messageFingerprint({
      senderAgent: cleanSender,
      receiverAgent: cleanReceiver,
      messageType: cleanType,
      content: cleanContent,
    });
    if (this.seenFingerprints.has(fp)) {
      return {
        delivered: false,
        status: MESSAGE_STATUSES.DEDUPLICATED,
        reason: "Duplicate message suppressed.",
      };
    }

    this.seenFingerprints.add(fp);
    this.pairCounts.set(pairKey, pairCount + 1);

    const msg = {
      id: newId("amsg"),
      taskId: this.workspace.taskId,
      senderAgent: cleanSender,
      receiverAgent: cleanReceiver,
      messageType: cleanType,
      content: cleanContent,
      evidenceRefs: Array.isArray(evidenceRefs) ? evidenceRefs.slice(0, 10) : [],
      timestamp: new Date().toISOString(),
      status: MESSAGE_STATUSES.DELIVERED,
    };
    this.workspace.messages.push(msg);
    this.workspace.updatedAt = msg.timestamp;
    return { delivered: true, status: MESSAGE_STATUSES.DELIVERED, message: msg };
  }

  list({ receiverAgent = null, messageType = null } = {}) {
    return this.workspace.messages.filter((m) => {
      if (receiverAgent && m.receiverAgent !== receiverAgent && m.receiverAgent !== "all") return false;
      if (messageType && m.messageType !== messageType) return false;
      return true;
    });
  }
}

module.exports = {
  AgentMessageBus,
  messageFingerprint,
};
