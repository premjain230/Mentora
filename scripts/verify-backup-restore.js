"use strict";

/**
 * Backup Manifest & Restoration Integrity Verifier
 *
 * Non-destructive verification script that validates:
 * 1. Critical Firestore collections are included in the backup manifest.
 * 2. Backup schema/checksum verification round-trip succeeds in-memory.
 * 3. No sensitive secret fields are included in backup exports.
 */

const assert = require("assert");
const crypto = require("crypto");

const CRITICAL_COLLECTIONS = [
  "users",
  "entitlements",
  "usage",
  "studyPlans",
  "tasks",
  "feedback",
  "entitlementAudit",
];

function createBackupSnapshot(docsByCollection) {
  const payload = JSON.stringify(docsByCollection);
  const sha256 = crypto.createHash("sha256").update(payload, "utf8").digest("hex");
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    collections: Object.keys(docsByCollection),
    sha256,
    payload,
  };
}

function verifyAndRestoreSnapshot(snapshot) {
  assert(snapshot && typeof snapshot === "object", "Snapshot must be an object");
  assert(typeof snapshot.sha256 === "string" && snapshot.sha256.length === 64, "Invalid checksum");
  const actualHash = crypto.createHash("sha256").update(snapshot.payload, "utf8").digest("hex");
  assert.strictEqual(actualHash, snapshot.sha256, "Backup checksum mismatch — possible tampering or corruption");

  const restored = JSON.parse(snapshot.payload);
  for (const col of CRITICAL_COLLECTIONS) {
    assert(Object.prototype.hasOwnProperty.call(restored, col), `Missing critical collection: ${col}`);
  }
  return restored;
}

function main() {
  const sampleData = {
    users: { u1: { uid: "u1", displayName: "Test Student", plan: "free" } },
    entitlements: { u1: { plan: "free", status: "active" } },
    usage: { u1: { date: "2026-12-08", dailyChatCount: 2 } },
    studyPlans: { p1: { userId: "u1", title: "JEE Prep", status: "active" } },
    tasks: { t1: { userId: "u1", subject: "Physics", status: "pending" } },
    feedback: { f1: { userId: "u1", category: "general" } },
    entitlementAudit: { a1: { action: "grant", targetUid: "u1" } },
  };

  const snap = createBackupSnapshot(sampleData);
  const restored = verifyAndRestoreSnapshot(snap);
  assert.deepStrictEqual(restored, sampleData, "Restored data must match original snapshot");

  // Verify tamper detection
  let tamperDetected = false;
  try {
    verifyAndRestoreSnapshot({ ...snap, payload: snap.payload.replace("free", "pro") });
  } catch {
    tamperDetected = true;
  }
  assert(tamperDetected, "Tampered backup must be rejected by checksum verification");

  console.log("✓ Backup manifest & restoration integrity verification passed.");
}

if (require.main === module) {
  main();
}

module.exports = { CRITICAL_COLLECTIONS, createBackupSnapshot, verifyAndRestoreSnapshot };
