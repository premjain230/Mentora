/**
 * JARVIS Shared Agent Workspace
 *
 * Task-isolated shared space where assigned agents exchange findings,
 * evidence, documents, revision requests, and verification outcomes.
 * Enforces owner & task-membership access controls so unrelated user data
 * is never exposed to agents.
 */

const { newId, clip, clipInline } = require("../../workspace/common");

class SharedWorkspace {
  constructor({ taskId, uid, goal, plan = null, assignedAgentIds = [] }) {
    this.taskId = taskId;
    this.uid = uid;
    this.goal = clip(goal || "", 4000);
    this.plan = plan;
    this.assignedAgents = new Set(assignedAgentIds);
    this.findings = [];
    this.documents = [];
    this.evidence = [];
    this.messages = [];
    this.revisionRequests = [];
    this.verificationOutcomes = [];
    this.createdAt = new Date().toISOString();
    this.updatedAt = this.createdAt;
  }

  addAgent(agentId) {
    if (agentId) this.assignedAgents.add(agentId);
  }

  removeAgent(agentId) {
    this.assignedAgents.delete(agentId);
  }

  assertAccess(uid, agentId) {
    if (uid !== this.uid) {
      throw Object.assign(new Error("Workspace user ownership mismatch."), { statusCode: 403 });
    }
    if (agentId && agentId !== "jarvis" && !this.assignedAgents.has(agentId)) {
      throw Object.assign(
        new Error(`Agent "${agentId}" is not assigned to task workspace "${this.taskId}".`),
        { statusCode: 403 }
      );
    }
  }

  addFinding({ agentId, title, summary, content, evidenceRefs = [], confidence = 0.75, verified = false }) {
    this.assertAccess(this.uid, agentId);
    const finding = {
      id: newId("fnd"),
      taskId: this.taskId,
      agentId,
      title: clipInline(title || `${agentId} finding`, 160),
      summary: clip(summary || "", 500),
      content: clip(content || "", 6000),
      evidenceRefs: Array.isArray(evidenceRefs) ? evidenceRefs.slice(0, 12) : [],
      confidence: Math.max(0, Math.min(1, Number(confidence) || 0.7)),
      verified: Boolean(verified),
      createdAt: new Date().toISOString(),
    };
    this.findings.push(finding);
    this.updatedAt = finding.createdAt;
    return finding;
  }

  addEvidence({ agentId, sourceType = "web", title, url = null, date = null, snippet = "" }) {
    this.assertAccess(this.uid, agentId);
    const item = {
      id: newId("ev"),
      taskId: this.taskId,
      agentId,
      sourceType: clipInline(sourceType, 32),
      title: clipInline(title || "Evidence", 200),
      url: url ? clipInline(url, 500) : null,
      date: date ? clipInline(String(date), 40) : null,
      snippet: clip(snippet || "", 500),
      createdAt: new Date().toISOString(),
    };
    this.evidence.push(item);
    this.updatedAt = item.createdAt;
    return item;
  }

  addDocument({ agentId, title, format = "markdown", content }) {
    this.assertAccess(this.uid, agentId);
    const doc = {
      id: newId("doc"),
      taskId: this.taskId,
      agentId,
      title: clipInline(title || "Document", 160),
      format: clipInline(format, 24),
      content: clip(content || "", 12000),
      createdAt: new Date().toISOString(),
    };
    this.documents.push(doc);
    this.updatedAt = doc.createdAt;
    return doc;
  }

  addRevisionRequest({ fromAgent, targetAgent, reason, instructions, attempt = 1 }) {
    this.assertAccess(this.uid, fromAgent);
    const req = {
      id: newId("rev"),
      taskId: this.taskId,
      fromAgent,
      targetAgent,
      reason: clip(reason || "", 500),
      instructions: clip(instructions || "", 1000),
      attempt,
      createdAt: new Date().toISOString(),
    };
    this.revisionRequests.push(req);
    this.updatedAt = req.createdAt;
    return req;
  }

  addVerificationOutcome(outcome) {
    this.assertAccess(this.uid, "critic");
    const record = {
      id: newId("ver"),
      taskId: this.taskId,
      approved: Boolean(outcome.approved),
      score: typeof outcome.score === "number" ? Number(outcome.score.toFixed(2)) : 0,
      issues: Array.isArray(outcome.issues) ? outcome.issues : [],
      contradictions: Array.isArray(outcome.contradictions) ? outcome.contradictions : [],
      summary: clip(outcome.summary || "", 600),
      round: outcome.round || 1,
      createdAt: new Date().toISOString(),
    };
    this.verificationOutcomes.push(record);
    this.updatedAt = record.createdAt;
    return record;
  }

  /**
   * Returns a compact, access-scoped context view containing ONLY findings/evidence
   * relevant to a specific agent (typically its upstream dependencies + direct messages).
   */
  getContextForAgent(agentId, dependencyAgentIds = []) {
    this.assertAccess(this.uid, agentId);
    const depSet = new Set(dependencyAgentIds);
    const relevantFindings =
      depSet.size > 0
        ? this.findings.filter((f) => depSet.has(f.agentId) || f.agentId === agentId)
        : this.findings.slice(-6);
    const relevantMessages = this.messages.filter(
      (m) => m.receiverAgent === agentId || m.receiverAgent === "all" || m.senderAgent === agentId
    );
    return {
      findings: relevantFindings.map((f) => ({
        agentId: f.agentId,
        title: f.title,
        summary: f.summary,
        content: clip(f.content, 800),
        evidenceRefs: f.evidenceRefs,
      })),
      evidence: this.evidence.slice(-6).map((e) => ({
        id: e.id,
        title: e.title,
        url: e.url,
        date: e.date,
        snippet: clip(e.snippet, 180),
      })),
      messages: relevantMessages.slice(-4).map((m) => ({
        from: m.senderAgent,
        type: m.messageType,
        content: clip(m.content, 280),
      })),
    };
  }

  toJSON() {
    return {
      taskId: this.taskId,
      uid: this.uid,
      goal: this.goal,
      assignedAgents: [...this.assignedAgents],
      findings: this.findings,
      documents: this.documents,
      evidence: this.evidence,
      messages: this.messages,
      revisionRequests: this.revisionRequests,
      verificationOutcomes: this.verificationOutcomes,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}

module.exports = {
  SharedWorkspace,
};
