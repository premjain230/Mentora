/**
 * JARVIS Multi-Agent Self-Improvement Engine (Strictly Tenant-Isolated)
 *
 * Tracks measurable performance metrics per (uid, agentId) and generates safe,
 * reviewable, reversible configuration improvement proposals scoped to uid.
 *
 * Safety rules:
 *   - ZERO cross-user global mutable state: every metric & proposal is keyed by uid.
 *   - Agents NEVER silently rewrite their own core system instructions,
 *     permissions, security policies, or production code.
 */

const { newId } = require("../../workspace/common");

const MAX_TENANTS_IN_MEMORY = 200;

class SelfImprovementEngine {
  constructor({ store = null } = {}) {
    this.store = store;
    this.tenantMetrics = new Map(); // uid -> Map(agentId -> stats)
    this.tenantProposals = new Map(); // uid -> proposal[]
  }

  _requireUid(uid) {
    if (!uid || typeof uid !== "string") {
      throw new Error("SelfImprovementEngine requires a valid uid.");
    }
    return uid;
  }

  _pruneIfNeeded() {
    if (this.tenantMetrics.size > MAX_TENANTS_IN_MEMORY) {
      const oldestKey = this.tenantMetrics.keys().next().value;
      if (oldestKey !== undefined) {
        this.tenantMetrics.delete(oldestKey);
        this.tenantProposals.delete(oldestKey);
      }
    }
  }

  _getUserMap(uid) {
    const cleanUid = this._requireUid(uid);
    if (!this.tenantMetrics.has(cleanUid)) {
      this._pruneIfNeeded();
      this.tenantMetrics.set(cleanUid, new Map());
    }
    return this.tenantMetrics.get(cleanUid);
  }

  _getBucket(uid, agentId) {
    const userMap = this._getUserMap(uid);
    if (!userMap.has(agentId)) {
      userMap.set(agentId, {
        uid,
        agentId,
        totalRuns: 0,
        successRuns: 0,
        failedRuns: 0,
        rejectedByCritic: 0,
        totalRevisions: 0,
        totalDurationMs: 0,
        totalTokens: 0,
        providerFallbacks: 0,
        helpfulFeedback: 0,
        unhelpfulFeedback: 0,
        updatedAt: new Date().toISOString(),
      });
    }
    return userMap.get(agentId);
  }

  recordRun({
    uid,
    agentId,
    success = true,
    rejected = false,
    revisions = 0,
    durationMs = 0,
    tokens = 0,
    fallbackUsed = false,
  }) {
    if (!uid || !agentId) return null;
    const b = this._getBucket(uid, agentId);
    b.totalRuns += 1;
    if (success) b.successRuns += 1;
    else b.failedRuns += 1;
    if (rejected) b.rejectedByCritic += 1;
    b.totalRevisions += Number(revisions) || 0;
    b.totalDurationMs += Number(durationMs) || 0;
    b.totalTokens += Number(tokens) || 0;
    if (fallbackUsed) b.providerFallbacks += 1;
    b.updatedAt = new Date().toISOString();
    return this.getAgentStats(uid, agentId);
  }

  recordUserFeedback({ uid, agentIds = [], rating }) {
    if (!uid) return;
    for (const id of agentIds) {
      const b = this._getBucket(uid, id);
      if (rating === "helpful") b.helpfulFeedback += 1;
      if (rating === "not_helpful") b.unhelpfulFeedback += 1;
      b.updatedAt = new Date().toISOString();
    }
  }

  getAgentStats(uid, agentId) {
    if (!uid || !agentId) return null;
    const userMap = this.tenantMetrics.get(uid);
    const b = userMap?.get(agentId);
    if (!b) return null;
    const total = b.totalRuns || 0;
    return {
      ...b,
      successRate: total > 0 ? Number((b.successRuns / total).toFixed(2)) : null,
      rejectionRate: total > 0 ? Number((b.rejectedByCritic / total).toFixed(2)) : null,
      avgRevisions: total > 0 ? Number((b.totalRevisions / total).toFixed(2)) : null,
      avgDurationMs: total > 0 ? Math.round(b.totalDurationMs / total) : null,
    };
  }

  getAllStats(uid) {
    if (!uid) return [];
    const userMap = this.tenantMetrics.get(uid);
    if (!userMap) return [];
    return [...userMap.keys()].map((id) => this.getAgentStats(uid, id)).filter(Boolean);
  }

  /**
   * Generates safe, non-destructive improvement recommendations scoped strictly
   * to the given uid. Requires explicit human approval to apply.
   */
  generateProposals(uid) {
    if (!uid) return [];
    if (!this.tenantProposals.has(uid)) {
      this.tenantProposals.set(uid, []);
    }
    const bucket = this.tenantProposals.get(uid);
    const created = [];
    for (const stat of this.getAllStats(uid)) {
      if (stat.totalRuns < 3) continue;

      if (stat.rejectionRate >= 0.4) {
        const proposal = {
          id: newId("prop"),
          uid,
          agentId: stat.agentId,
          status: "pending_review",
          category: "instruction_clarity",
          metricEvidence: { totalRuns: stat.totalRuns, rejectionRate: stat.rejectionRate },
          recommendation: `Agent "${stat.agentId}" has a ${(stat.rejectionRate * 100).toFixed(
            0
          )}% Critic rejection rate. Consider adding stricter evidence-citation checklist examples to its task template.`,
          reversible: true,
          autoApplied: false,
          createdAt: new Date().toISOString(),
        };
        bucket.push(proposal);
        created.push(proposal);
      }

      if (stat.successRate < 0.7) {
        const proposal = {
          id: newId("prop"),
          uid,
          agentId: stat.agentId,
          status: "pending_review",
          category: "reliability",
          metricEvidence: { totalRuns: stat.totalRuns, successRate: stat.successRate },
          recommendation: `Agent "${stat.agentId}" success rate is ${(stat.successRate * 100).toFixed(
            0
          )}%. Review timeout/model-tier settings or increase fallback tolerance.`,
          reversible: true,
          autoApplied: false,
          createdAt: new Date().toISOString(),
        };
        bucket.push(proposal);
        created.push(proposal);
      }
    }
    if (bucket.length > 50) {
      bucket.splice(0, bucket.length - 50);
    }
    return created;
  }

  listProposals(uid) {
    if (!uid) return [];
    const list = this.tenantProposals.get(uid);
    return list ? list.map((p) => ({ ...p })) : [];
  }
}

module.exports = {
  SelfImprovementEngine,
};
