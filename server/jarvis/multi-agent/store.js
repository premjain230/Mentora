/**
 * JARVIS Multi-Agent Persistence Store
 *
 * Owner-isolated persistence layer for multi-agent tasks, subtasks, messages,
 * approvals, audit logs, and performance stats.
 *
 * Hardening:
 *   - Atomic idempotency via deterministic key + transaction (no duplicate tasks)
 *   - Structured error logging instead of silent swallowing
 *   - Critical audit/approval write failures propagate cleanly
 */

const crypto = require("crypto");
const { userRoot, firestore, serverTs, toIso, isSafeId } = require("../../workspace/common");

function idempotencyDocId(idempotencyKey) {
  return `idem_${crypto.createHash("sha256").update(String(idempotencyKey)).digest("hex").slice(0, 24)}`;
}

function createInMemoryAgentStore() {
  const tasks = new Map(); // `${uid}::${taskId}` -> task
  const idempotency = new Map(); // `${uid}::${idemKey}` -> taskId
  const auditLogs = [];
  const performance = new Map(); // `${uid}::${agentId}` -> stats
  const approvals = new Map(); // `${uid}::${approvalId}` -> approval

  return {
    mode: "memory",
    async saveTask(uid, task) {
      const cloned = JSON.parse(JSON.stringify(task));
      tasks.set(`${uid}::${task.id}`, cloned);
      return cloned;
    },
    async createTaskIfAbsent(uid, idempotencyKey, task) {
      if (idempotencyKey) {
        const key = `${uid}::${idempotencyKey}`;
        const existingId = idempotency.get(key);
        if (existingId && tasks.has(`${uid}::${existingId}`)) {
          return { created: false, task: JSON.parse(JSON.stringify(tasks.get(`${uid}::${existingId}`))) };
        }
        idempotency.set(key, task.id);
      }
      const cloned = JSON.parse(JSON.stringify(task));
      tasks.set(`${uid}::${task.id}`, cloned);
      return { created: true, task: cloned };
    },
    async getTask(uid, taskId) {
      const t = tasks.get(`${uid}::${taskId}`);
      return t ? JSON.parse(JSON.stringify(t)) : null;
    },
    async listTasks(uid, { limit = 30 } = {}) {
      const out = [];
      for (const [key, val] of tasks.entries()) {
        if (key.startsWith(`${uid}::`)) out.push(JSON.parse(JSON.stringify(val)));
      }
      out.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      return out.slice(0, limit);
    },
    async findTaskByIdempotencyKey(uid, idempotencyKey) {
      if (!idempotencyKey) return null;
      const existingId = idempotency.get(`${uid}::${idempotencyKey}`);
      if (existingId && tasks.has(`${uid}::${existingId}`)) {
        return JSON.parse(JSON.stringify(tasks.get(`${uid}::${existingId}`)));
      }
      return null;
    },
    async countActiveTasks(uid) {
      let count = 0;
      for (const [key, val] of tasks.entries()) {
        if (key.startsWith(`${uid}::`) && ["PENDING", "ASSIGNED", "RUNNING", "WAITING"].includes(val.status)) {
          count++;
        }
      }
      return count;
    },
    async saveAuditLog(entry) {
      auditLogs.push({ ...entry });
    },
    async savePerformance(uid, stats) {
      performance.set(`${uid}::${stats.agentId}`, { ...stats });
    },
    async listPerformance(uid) {
      const out = [];
      for (const [key, val] of performance.entries()) {
        if (key.startsWith(`${uid}::`)) out.push({ ...val });
      }
      return out;
    },
    async saveApproval(uid, approval) {
      approvals.set(`${uid}::${approval.id}`, { ...approval });
      return approval;
    },
    async getApproval(uid, approvalId) {
      return approvals.get(`${uid}::${approvalId}`) || null;
    },
  };
}

function createFirestoreAgentStore() {
  return {
    mode: "firestore",
    async saveTask(uid, task) {
      if (!uid || !isSafeId(task?.id)) return task;
      const ref = userRoot(uid).collection("agentTasks").doc(task.id);
      const payload = {
        ...JSON.parse(JSON.stringify(task)),
        uid,
        updatedAt: serverTs(),
      };
      await ref.set(payload, { merge: true });
      return task;
    },
    async createTaskIfAbsent(uid, idempotencyKey, task) {
      if (!uid || !isSafeId(task?.id)) {
        throw new Error("Invalid uid or task.id.");
      }
      if (!idempotencyKey) {
        await this.saveTask(uid, task);
        return { created: true, task };
      }
      const db = firestore();
      const lockRef = userRoot(uid).collection("jarvisIdempotency").doc(idempotencyDocId(idempotencyKey));
      const taskRef = userRoot(uid).collection("agentTasks").doc(task.id);
      return db.runTransaction(async (tx) => {
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists && lockSnap.data()?.taskId) {
          const existingSnap = await tx.get(userRoot(uid).collection("agentTasks").doc(lockSnap.data().taskId));
          if (existingSnap.exists) {
            const d = existingSnap.data() || {};
            return {
              created: false,
              task: {
                ...d,
                id: d.id || existingSnap.id,
                createdAt: toIso(d.createdAt) || d.createdAt,
                updatedAt: toIso(d.updatedAt) || d.updatedAt,
              },
            };
          }
        }
        tx.set(lockRef, { taskId: task.id, uid, createdAt: serverTs() });
        tx.set(taskRef, { ...JSON.parse(JSON.stringify(task)), uid, updatedAt: serverTs() });
        return { created: true, task };
      });
    },
    async getTask(uid, taskId) {
      if (!uid || !isSafeId(taskId)) return null;
      const snap = await userRoot(uid).collection("agentTasks").doc(taskId).get();
      if (!snap || !snap.exists) return null;
      const d = snap.data() || {};
      return {
        ...d,
        id: d.id || snap.id,
        createdAt: toIso(d.createdAt) || d.createdAt,
        updatedAt: toIso(d.updatedAt) || d.updatedAt,
      };
    },
    async listTasks(uid, { limit = 30 } = {}) {
      if (!uid) return [];
      const snap = await userRoot(uid)
        .collection("agentTasks")
        .orderBy("createdAt", "desc")
        .limit(limit)
        .get();
      return snap.docs.map((doc) => {
        const d = doc.data() || {};
        return {
          ...d,
          id: d.id || doc.id,
          createdAt: toIso(d.createdAt) || d.createdAt,
          updatedAt: toIso(d.updatedAt) || d.updatedAt,
        };
      });
    },
    async findTaskByIdempotencyKey(uid, idempotencyKey) {
      if (!uid || !idempotencyKey) return null;
      const lockSnap = await userRoot(uid)
        .collection("jarvisIdempotency")
        .doc(idempotencyDocId(idempotencyKey))
        .get();
      if (lockSnap.exists && lockSnap.data()?.taskId) {
        return this.getTask(uid, lockSnap.data().taskId);
      }
      return null;
    },
    async countActiveTasks(uid) {
      if (!uid) return 0;
      const snap = await userRoot(uid)
        .collection("agentTasks")
        .where("status", "in", ["PENDING", "ASSIGNED", "RUNNING", "WAITING"])
        .limit(10)
        .get();
      return snap.size || 0;
    },
    async saveAuditLog(entry) {
      if (!entry?.uid || !entry?.id) return;
      try {
        await userRoot(entry.uid)
          .collection("agentAuditLogs")
          .doc(entry.id)
          .set({ ...entry, createdAt: serverTs() });
      } catch (err) {
        console.error("[jarvis:multi-agent:audit] write failed:", err?.message || err);
        throw err;
      }
    },
    async savePerformance(uid, stats) {
      if (!uid || !stats?.agentId) return;
      try {
        await userRoot(uid)
          .collection("agentPerformance")
          .doc(stats.agentId)
          .set({ ...stats, uid, updatedAt: serverTs() }, { merge: true });
      } catch (err) {
        console.warn("[jarvis:multi-agent:perf] write failed:", err?.message || err);
      }
    },
    async listPerformance(uid) {
      if (!uid) return [];
      const snap = await userRoot(uid).collection("agentPerformance").get();
      return snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() || {}) }));
    },
    async saveApproval(uid, approval) {
      if (!uid || !approval?.id) return approval;
      try {
        await userRoot(uid)
          .collection("agentApprovals")
          .doc(approval.id)
          .set({ ...approval, uid, updatedAt: serverTs() }, { merge: true });
        return approval;
      } catch (err) {
        console.error("[jarvis:multi-agent:approval] write failed:", err?.message || err);
        throw err;
      }
    },
    async getApproval(uid, approvalId) {
      if (!uid || !isSafeId(approvalId)) return null;
      const snap = await userRoot(uid).collection("agentApprovals").doc(approvalId).get();
      return snap?.exists ? { id: snap.id, ...(snap.data() || {}) } : null;
    },
  };
}

let defaultStoreSingleton = null;
function getDefaultAgentStore() {
  if (!defaultStoreSingleton) {
    defaultStoreSingleton = createFirestoreAgentStore();
  }
  return defaultStoreSingleton;
}

module.exports = {
  createInMemoryAgentStore,
  createFirestoreAgentStore,
  getDefaultAgentStore,
  idempotencyDocId,
};
