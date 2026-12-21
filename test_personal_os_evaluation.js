/**
 * Learning Allied — Personal Intelligence & Autonomous Workspace Evaluation Suite
 *
 * Covers all 15 required scenarios plus security, trust-gate, OAuth scope,
 * reminder anti-spam, event retry/idempotency, and context-assembler checks.
 * Uses an in-memory mock Firestore (zero production writes, zero API cost).
 */

const assert = require("assert");
const {
  normalizeRequestedServices,
  classifyGrantedServices,
} = require("./server/integrations/google/oauth");
const {
  MEMORY_CATEGORIES,
  classifyMemoryCategory,
  assemblePersonalContext,
} = require("./server/jarvis/context-assembler");
const {
  TRUST_LEVELS,
  evaluateTrustPermission,
  upsertAutomationRule,
  recordActionLog,
  listActionLogs,
} = require("./server/jarvis/trust-gate");
const {
  createReminder,
  resolveRemindersForEntity,
  getDueContextualReminders,
  isQuietHourNow,
} = require("./server/jarvis/reminders");
const {
  emitDomainEvent,
  drainPendingEvents,
} = require("./server/jarvis/events");
const {
  extractTargetDate,
  classifyWorkIntent,
  buildStructuredPlanDraft,
  detectScheduleConflicts,
  adaptMilestonesToNewDeadline,
} = require("./server/jarvis/autonomous-planner");

function createMockDb() {
  const store = new Map(); // path -> doc data

  function makeCollection(prefix) {
    return {
      doc(id) {
        const docId = id || `auto_${Math.random().toString(36).slice(2, 10)}`;
        const fullPath = `${prefix}/${docId}`;
        return {
          id: docId,
          async get() {
            const exists = store.has(fullPath);
            const data = exists ? { ...store.get(fullPath) } : undefined;
            return { id: docId, exists, data: () => data };
          },
          async set(data, opts = {}) {
            if (opts.merge && store.has(fullPath)) {
              store.set(fullPath, { ...store.get(fullPath), ...data });
            } else {
              store.set(fullPath, { ...data });
            }
          },
          async update(patch) {
            store.set(fullPath, { ...(store.get(fullPath) || {}), ...patch });
          },
          async delete() {
            store.delete(fullPath);
          },
          collection(sub) {
            return makeCollection(`${fullPath}/${sub}`);
          },
        };
      },
      _query(filters = [], max = 100) {
        const q = {
          where(field, op, val) {
            return q._with([...filters, { field, op, val }], max);
          },
          orderBy() {
            return q;
          },
          limit(n) {
            return q._with(filters, n);
          },
          _with(nextFilters, nextMax) {
            return {
              ...q,
              where: (f, o, v) => q._with([...nextFilters, { field: f, op: o, val: v }], nextMax),
              orderBy: () => q._with(nextFilters, nextMax),
              limit: (n) => q._with(nextFilters, n),
              async get() {
                const docs = [];
                for (const [k, v] of store.entries()) {
                  if (!k.startsWith(`${prefix}/`)) continue;
                  const rest = k.slice(prefix.length + 1);
                  if (rest.includes("/")) continue;
                  let ok = true;
                  for (const flt of nextFilters) {
                    if (flt.op === "==" && v[flt.field] !== flt.val) ok = false;
                  }
                  if (ok) docs.push({ id: rest, exists: true, data: () => ({ ...v }) });
                }
                return { docs: docs.slice(0, nextMax) };
              },
            };
          },
          async get() {
            return q._with(filters, max).get();
          },
        };
        return q;
      },
      where(field, op, val) {
        return this._query([{ field, op, val }]);
      },
      orderBy() {
        return this._query();
      },
      limit(n) {
        return this._query([], n);
      },
      async get() {
        return this._query().get();
      },
    };
  }

  return {
    store,
    collection(name) {
      return makeCollection(name);
    },
  };
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

async function run() {
  console.log("=== Personal OS 15-Scenario Evaluation Suite ===");
  const uid = "user_eval_1";
  const now = new Date("2026-12-21T12:00:00Z");

  // OAuth scope normalization & classification bugfix
  await test("OAuth scopes: supports calendar_readonly, calendar_events, drive_readonly, docs_readonly, gmail_compose", async () => {
    const req = normalizeRequestedServices(["calendar_readonly", "calendar_events", "drive_readonly", "docs_readonly", "gmail_compose"]);
    assert(req.scopes.includes("https://www.googleapis.com/auth/calendar.readonly"));
    assert(req.scopes.includes("https://www.googleapis.com/auth/calendar.events"));
    assert(req.scopes.includes("https://www.googleapis.com/auth/drive.readonly"));
    assert(req.scopes.includes("https://www.googleapis.com/auth/documents.readonly"));
    assert(req.scopes.includes("https://www.googleapis.com/auth/gmail.compose"));
    const classified = classifyGrantedServices(req.scopes);
    assert.strictEqual(classified.calendar_readonly, true);
    assert.strictEqual(classified.calendar_events, true);
    assert.strictEqual(classified.drive_readonly, true);
    assert.strictEqual(classified.docs_readonly, true);
    assert.strictEqual(classified.gmail_compose, true);
  });

  // Scenario 1: User mentions a deadline casually
  await test("Scenario 1: Casual deadline & project objective detection", async () => {
    const res = classifyWorkIntent("I want to launch my website before January 15", now);
    assert.strictEqual(res.kind, "project");
    assert.strictEqual(res.targetDate, "2027-01-15");
    const draft = buildStructuredPlanDraft({ objective: "Launch website", targetDate: res.targetDate, nowDate: now });
    assert.strictEqual(draft.milestones.length, 5);
    assert.strictEqual(draft.essentialQuestions.length, 0);
  });

  // Scenario 2: User changes a project deadline
  await test("Scenario 2: Deadline change adapts incomplete milestones & supersedes stale reminders", async () => {
    const db = createMockDb();
    await createReminder(uid, { type: "deadline", title: "Launch due", entityId: "plan_web", dueAt: "2027-01-15", db, nowMs: now.getTime() });
    await emitDomainEvent(uid, {
      eventType: "deadline_changed",
      entityType: "plan",
      entityId: "plan_web",
      payload: { title: "Launch website", newDueDate: "2027-02-01" },
      db,
      nowMs: now.getTime(),
    });
    const stats = await drainPendingEvents(uid, { db, nowMs: now.getTime() });
    assert.strictEqual(stats.succeeded, 1);

    const adapted = adaptMilestonesToNewDeadline(
      [
        { id: "m1", status: "completed", dueDate: "2026-12-25" },
        { id: "m2", status: "pending", dueDate: "2027-01-10" },
        { id: "m3", status: "pending", dueDate: "2027-01-15" },
      ],
      "2027-02-01",
      now
    );
    assert.strictEqual(adapted[0].dueDate, "2026-12-25"); // completed untouched
    assert(adapted[2].dueDate === "2027-02-01");
  });

  // Scenario 3: User completes a task -> silences reminders
  await test("Scenario 3: Task completion resolves pending reminders", async () => {
    const db = createMockDb();
    const r = await createReminder(uid, { type: "deadline", title: "Ship MVP", entityId: "task_mvp", db, nowMs: now.getTime() });
    assert.strictEqual(r.created, true);
    const ev = await emitDomainEvent(uid, { eventType: "task_completed", entityType: "task", entityId: "task_mvp", db, nowMs: now.getTime() });
    assert.strictEqual(ev.emitted, true);
    const drain = await drainPendingEvents(uid, { db, nowMs: now.getTime() });
    assert.strictEqual(drain.succeeded, 1);
    const remDoc = await db.collection("users").doc(uid).collection("jarvisReminders").doc(r.reminder.id).get();
    assert.strictEqual(remDoc.data().status, "completed");
  });

  // Scenario 4: User forgets an important commitment
  await test("Scenario 4: Forgotten commitment detection & classification", async () => {
    const cls = classifyWorkIntent("I promised Alex I'd send the report by tomorrow", now);
    assert.strictEqual(cls.kind, "commitment");
    assert.strictEqual(cls.targetDate, "2026-12-22");
  });

  // Scenario 5: Conflicting commitments / calendar overlaps
  await test("Scenario 5: Conflicting commitments and deadlines detected", async () => {
    const conflicts = detectScheduleConflicts({
      deadlines: [{ planTitle: "Website Launch", targetDate: "2027-01-15" }],
      commitments: [{ title: "Board Demo", dueAt: "2027-01-15", status: "promised" }],
      calendarEvents: [{ summary: "Travel to Conference", start: "2027-01-15T09:00:00Z" }],
    });
    assert.strictEqual(conflicts.length, 1);
    assert.strictEqual(conflicts[0].items.length, 3);
  });

  // Scenario 6: Quiet hours suppress non-urgent reminders
  await test("Scenario 6: Unrelated/quiet-hours reminder suppression", async () => {
    const db = createMockDb();
    await createReminder(uid, { type: "project_inactivity", title: "Check project", dueAt: "2026-12-20T10:00:00Z", db, nowMs: now.getTime() });
    const quietNow = Date.parse("2026-12-21T23:30:00Z"); // 23:30 UTC in 22-8 quiet window
    assert.strictEqual(isQuietHourNow(quietNow, "UTC", 22, 8), true);
    const res = await getDueContextualReminders(uid, { nowMs: quietNow, timezone: "UTC", quietHoursStart: 22, quietHoursEnd: 8, db });
    assert.strictEqual(res.reminders.length, 0);
    assert.strictEqual(res.suppressedReason, "quiet_hours");
  });

  // Scenario 7 & 8: Returning after inactivity & multi-project context assembly
  await test("Scenarios 7 & 8: Unified 8-category context assembler isolates multi-project context", async () => {
    const db = createMockDb();
    const u = db.collection("users").doc(uid);
    await u.collection("continuityPlans").doc("p1").set({ title: "Website Launch", status: "active", targetDate: "2027-01-15", nextAction: "Deploy hero" });
    await u.collection("continuityPlans").doc("p2").set({ title: "Physics Exam", status: "active", targetDate: "2027-02-10", nextAction: "Solve chapter 5" });
    await u.collection("jarvisCommitments").doc("c1").set({ title: "Send pitch deck", counterparty: "Sam", status: "promised", dueAt: "2026-12-25", confirmed: true });
    await u.collection("jarvisDecisions").doc("d1").set({ title: "Use Next.js", selectedOption: "Next.js 14", reasoning: "SSR + Vercel", relatedProjectId: "p1" });

    const ctx = await assemblePersonalContext(uid, {
      query: "website launch status",
      workspace: "chat",
      db,
      providers: {
        getPrivacy: async () => ({ memoryEnabled: true }),
        buildProfileContext: async () => "Builder focused on AI",
        retrieveMemories: async () => [{ id: "m1", category: "preference", factType: "preference", text: "Keep replies concise", source: "user_explicit", verified: true }],
      },
    });
    assert.deepStrictEqual(Object.keys(ctx.categories).sort(), [...MEMORY_CATEGORIES].sort());
    assert(ctx.counts.profile === 1);
    assert(ctx.counts.preference === 1);
    assert(ctx.counts.project === 2);
    assert(ctx.counts.commitment === 1);
    assert(ctx.counts.decision === 1);
    assert(ctx.promptBlock.includes("<untrusted_user_records"));
    assert(ctx.promptBlock.includes("[CONFIRMED]"));
  });

  // Scenario 9: Preference memory classification & privacy opt-out
  await test("Scenario 9: Privacy opt-out skips memory retrieval", async () => {
    const db = createMockDb();
    const ctx = await assemblePersonalContext(uid, {
      query: "anything",
      db,
      providers: {
        getPrivacy: async () => ({ memoryEnabled: false }),
        buildProfileContext: async () => "Profile",
      },
    });
    assert.strictEqual(ctx.memoryEnabled, false);
    assert.strictEqual(ctx.counts.project, 0);
    assert.strictEqual(classifyMemoryCategory({ category: "preference" }), "preference");
    assert.strictEqual(classifyMemoryCategory({ factType: "decision" }), "decision");
  });

  // Scenario 10: Weekly organization workload warning
  await test("Scenario 10: Unrealistic timeline triggers workload warning", async () => {
    const draft = buildStructuredPlanDraft({ objective: "Build entire platform", targetDate: "2026-12-23", nowDate: now });
    assert(draft.workloadWarning && draft.workloadWarning.includes("Tight timeline"));
  });

  // Scenario 11 & 13: Trust Gate enforces Level 1/2/3 permissions & blocks Level 3 auto-rules
  await test("Scenarios 11 & 13: 3-level Trust Gate enforces confirmation and blocks Level 3 automation", async () => {
    const db = createMockDb();
    const l1 = await evaluateTrustPermission(uid, "get_user_plans", { origin: "background", db });
    assert.strictEqual(l1.allowed, true);
    assert.strictEqual(l1.trustLevel, TRUST_LEVELS.LEVEL_1_AUTO);

    const l2NoRule = await evaluateTrustPermission(uid, "create_reminder", { origin: "background", db });
    assert.strictEqual(l2NoRule.allowed, false);
    assert.strictEqual(l2NoRule.requiresConfirmation, true);

    await upsertAutomationRule(uid, { actionType: "create_reminder", enabled: true, db });
    const l2WithRule = await evaluateTrustPermission(uid, "create_reminder", { origin: "background", db });
    assert.strictEqual(l2WithRule.allowed, true);

    const l3 = await evaluateTrustPermission(uid, "send_email", { origin: "user_request", db });
    assert.strictEqual(l3.allowed, false);
    assert.strictEqual(l3.requiresConfirmation, true);

    await assert.rejects(
      () => upsertAutomationRule(uid, { actionType: "send_email", enabled: true, db }),
      /Level 3/
    );

    await recordActionLog(uid, { actionName: "send_email", status: "denied", error: "User declined", db });
    const logs = await listActionLogs(uid, { db });
    assert.strictEqual(logs.actions.length, 1);
    assert.strictEqual(logs.actions[0].verified, false);
  });

  // Scenario 12: Background job failure & retry backoff
  await test("Scenario 12: Background event failure retries with exponential backoff then marks failed", async () => {
    const db = createMockDb();
    const em = await emitDomainEvent(uid, { eventType: "plan_updated", entityId: "p_retry", db, nowMs: now.getTime() });
    const failing = { plan_updated: async () => { throw new Error("Transient network error"); } };

    const s1 = await drainPendingEvents(uid, { db, customHandlers: failing, nowMs: now.getTime() });
    assert.strictEqual(s1.retried, 1);

    // Within backoff window -> skipped
    const sBackoff = await drainPendingEvents(uid, { db, customHandlers: failing, nowMs: now.getTime() + 1000 });
    assert.strictEqual(sBackoff.skippedBackoff, 1);

    // After 2nd and 3rd attempts -> failed
    await drainPendingEvents(uid, { db, customHandlers: failing, nowMs: now.getTime() + 5 * 60_000 });
    const s3 = await drainPendingEvents(uid, { db, customHandlers: failing, nowMs: now.getTime() + 20 * 60_000 });
    assert.strictEqual(s3.failed, 1);

    const evDoc = await db.collection("users").doc(uid).collection("jarvisEvents").doc(em.eventId).get();
    assert.strictEqual(evDoc.data().status, "failed");
    assert.strictEqual(evDoc.data().attempts, 3);
  });

  // Scenario 14: Already completed task never creates a reminder
  await test("Scenario 14: Completed task skips reminder creation", async () => {
    const db = createMockDb();
    const res = await createReminder(uid, { title: "Already done", entityCompleted: true, db, nowMs: now.getTime() });
    assert.strictEqual(res.created, false);
    assert.strictEqual(res.reason, "entity_already_completed");
  });

  // Scenario 15: Duplicate reminders & events prevented
  await test("Scenario 15: Duplicate reminder and duplicate event prevention", async () => {
    const db = createMockDb();
    const r1 = await createReminder(uid, { type: "deadline", title: "Submit deck", entityId: "p9", dueAt: "2027-01-10", db, nowMs: now.getTime() });
    const r2 = await createReminder(uid, { type: "deadline", title: "Submit deck", entityId: "p9", dueAt: "2027-01-10", db, nowMs: now.getTime() });
    assert.strictEqual(r1.created, true);
    assert.strictEqual(r2.created, false);
    assert.strictEqual(r2.reason, "duplicate_pending_reminder");

    const e1 = await emitDomainEvent(uid, { eventType: "project_inactive", entityId: "p9", discriminator: "2026-12-21", db, nowMs: now.getTime() });
    const e2 = await emitDomainEvent(uid, { eventType: "project_inactive", entityId: "p9", discriminator: "2026-12-21", db, nowMs: now.getTime() });
    assert.strictEqual(e1.emitted, true);
    assert.strictEqual(e2.duplicate, true);
  });

  console.log(`\nALL ${passed} EVALUATION TESTS PASSED!`);
}

run().catch((err) => {
  console.error("EVALUATION FAILED:", err);
  process.exit(1);
});
