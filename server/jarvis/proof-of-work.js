/**
 * JARVIS Proof of Work — Trust & Verification Layer
 *
 * Records verifiable execution logs for meaningful JARVIS actions in
 * users/{uid}/jarvisProofOfWork/{id}. Never declares partial or failed work
 * as completed.
 */

const {
  userRoot,
  serverTs,
  clip,
  clipInline,
  toIso,
  newId,
} = require("../workspace/common");

const PROOF_STATUSES = new Set([
  "not_started",
  "in_progress",
  "awaiting_approval",
  "completed",
  "partially_completed",
  "failed",
  "requires_attention",
]);

function deriveStatusFromTools(executedTools = [], pendingAction = null) {
  if (pendingAction) return "awaiting_approval";
  if (!Array.isArray(executedTools) || executedTools.length === 0) return "completed";
  const failed = executedTools.filter((t) => t.status === "failed" || t.status === "denied");
  const succeeded = executedTools.filter((t) => t.status === "completed" || t.status === "executed");
  if (failed.length > 0 && succeeded.length > 0) return "partially_completed";
  if (failed.length > 0 && succeeded.length === 0) return "failed";
  return "completed";
}

/**
 * Verifies deliverable completeness (e.g., expected section count vs actual headings/sections).
 */
function verifyDeliverableCompleteness({ expectedSections = 0, actualText = "", executedTools = [], pendingAction = null } = {}) {
  const toolStatus = deriveStatusFromTools(executedTools, pendingAction);
  const warnings = [];

  if (expectedSections > 0) {
    const headings = String(actualText || "")
      .split(/\r?\n/)
      .filter((line) => /^#{1,4}\s+\S|^\d+\.\s+\S/.test(line.trim()));
    if (headings.length < expectedSections) {
      warnings.push(
        `Requested ${expectedSections} sections, but only ${headings.length} structured section${headings.length === 1 ? "" : "s"} were produced.`
      );
      return {
        status: headings.length === 0 ? "requires_attention" : "partially_completed",
        foundSections: headings.length,
        expectedSections,
        warnings,
      };
    }
  }

  return {
    status: toolStatus,
    foundSections: null,
    expectedSections: expectedSections || null,
    warnings,
  };
}

async function recordProofOfWork(
  uid,
  {
    sessionId = null,
    requestedTask,
    intendedOutcome = "",
    executedTools = [],
    pendingAction = null,
    resultingChanges = [],
    evidence = [],
    remainingWork = [],
    overrideStatus = null,
  } = {}
) {
  const attempted = executedTools.map((t) => t.toolName);
  const completed = executedTools
    .filter((t) => t.status === "completed" || t.status === "executed")
    .map((t) => t.toolName);
  const failed = executedTools
    .filter((t) => t.status === "failed" || t.status === "denied")
    .map((t) => ({ toolName: t.toolName, reason: t.error || t.status }));

  const derived = deriveStatusFromTools(executedTools, pendingAction);
  const status = PROOF_STATUSES.has(overrideStatus) ? overrideStatus : derived;

  const id = newId("jpow");
  const doc = {
    id,
    uid,
    sessionId: sessionId ? clipInline(sessionId, 120) : null,
    requestedTask: clip(requestedTask || "", 400),
    intendedOutcome: clip(intendedOutcome || "", 300),
    actionsAttempted: attempted,
    actionsCompleted: completed,
    actionsFailed: failed,
    resultingChanges: Array.isArray(resultingChanges) ? resultingChanges.slice(0, 10) : [],
    evidence: Array.isArray(evidence) ? evidence.slice(0, 10) : [],
    remainingWork: Array.isArray(remainingWork) ? remainingWork.slice(0, 10) : [],
    status,
    createdAt: serverTs(),
  };

  await userRoot(uid).collection("jarvisProofOfWork").doc(id).set(doc);
  return { ...doc, createdAt: new Date().toISOString() };
}

async function listProofOfWork(uid, { limit = 20 } = {}) {
  const snap = await userRoot(uid)
    .collection("jarvisProofOfWork")
    .orderBy("createdAt", "desc")
    .limit(limit)
    .get()
    .catch(() => ({ docs: [] }));

  return {
    records: snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
      createdAt: toIso(d.data()?.createdAt),
    })),
  };
}

module.exports = {
  PROOF_STATUSES,
  deriveStatusFromTools,
  verifyDeliverableCompleteness,
  recordProofOfWork,
  listProofOfWork,
};
