"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const {
  normalizeReminderSettings,
  serializePlan,
  buildDeterministicSummary,
} = require("./server/workspace/continuity");

const {
  SEVEN_DAYS_MS,
  createUnsubscribeToken,
  verifyUnsubscribeToken,
  createTrackingLink,
  verifyTrackingParams,
  getLocalHourInTimezone,
  isInQuietHours,
  evaluatePlanEligibility,
  buildPlanReminderEmail,
} = require("./server/workspace/continuity-reminders");

const {
  EMAIL_TEMPLATES,
  assignEmailExperimentVariants,
  renderContinuityEmail,
} = require("./server/workspace/continuity-emails");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.stack || err.message}`);
    failed++;
  }
}

console.log("============================================================");
console.log("Learning Allied — Personal Continuity Engine Test Suite");
console.log("============================================================");

console.log("\n[Suite 1] Plan Serialization, Progress & Continuity Summary");

test("serializePlan computes progress from milestones", () => {
  const plan = serializePlan({
    id: "cplan_1",
    data: () => ({
      uid: "u1",
      title: "Learn Rust",
      desiredOutcome: "Build a CLI tool",
      category: "development",
      status: "active",
      milestoneCount: 4,
      completedMilestoneCount: 3,
      nextAction: "Implement argument parser",
      lastCompletedMilestoneTitle: "Setup Cargo project",
    }),
  });
  assert.strictEqual(plan.progressPct, 75);
  assert.strictEqual(plan.lastCompletedMilestoneTitle, "Setup Cargo project");
  assert.strictEqual(plan.nextAction, "Implement argument parser");
});

test("buildDeterministicSummary separates confirmed facts from AI suggestions without hallucinating", () => {
  const summary = buildDeterministicSummary({
    plan: {
      title: "Organic Chemistry Review",
      desiredOutcome: "Score 90%+ on mock test",
      description: "",
      nextAction: "Review stereochemistry notes",
      nextActionCompleted: false,
    },
    milestones: [
      { title: "Alkanes & Alkenes", status: "completed" },
      { title: "Stereochemistry", status: "pending" },
    ],
    decisions: [{ title: "Focus on reaction mechanisms first" }],
    references: [{ sourceType: "research", title: "Mechanism Notes" }],
  });

  assert.ok(summary.text.includes("Organic Chemistry Review"));
  assert.ok(summary.confirmedFacts.some((f) => f.includes("Score 90%+")));
  assert.ok(summary.confirmedFacts.some((f) => f.includes("1 of 2 milestones")));
  assert.ok(summary.confirmedFacts.some((f) => f.includes("Focus on reaction mechanisms")));
  assert.strictEqual(Array.isArray(summary.aiSuggestions), true);
  assert.strictEqual(summary.editedByUser, false);
});

console.log("\n[Suite 2] Reminder Preferences, Timezones & Quiet Hours");

test("normalizeReminderSettings defaults to opt-out (enabled: false) and 48h threshold", () => {
  const rs = normalizeReminderSettings({});
  assert.strictEqual(rs.enabled, false);
  assert.strictEqual(rs.inactivityThresholdHours, 48);
  assert.strictEqual(rs.frequency, "48h");
  assert.strictEqual(rs.timezone, "UTC");
  assert.strictEqual(rs.includeTitleInEmail, true);
});

test("normalizeReminderSettings validates timezone and falls back safely", () => {
  const valid = normalizeReminderSettings({ timezone: "Asia/Kolkata", enabled: true });
  assert.strictEqual(valid.timezone, "Asia/Kolkata");
  assert.strictEqual(valid.enabled, true);

  const invalid = normalizeReminderSettings({ timezone: "Mars/Olympus_Mons" });
  assert.strictEqual(invalid.timezone, "UTC");
});

test("isInQuietHours handles overnight wrap (22:00 - 08:00) and daytime windows", () => {
  assert.strictEqual(isInQuietHours(23, 22, 8), true);
  assert.strictEqual(isInQuietHours(3, 22, 8), true);
  assert.strictEqual(isInQuietHours(8, 22, 8), false);
  assert.strictEqual(isInQuietHours(14, 22, 8), false);
  assert.strictEqual(isInQuietHours(13, 12, 15), true);
});

test("getLocalHourInTimezone converts UTC timestamp to local hour", () => {
  // 2026-06-01T09:00:00Z -> Asia/Kolkata (+05:30) is 14:30 -> hour 14
  const h = getLocalHourInTimezone(new Date("2026-06-01T09:00:00Z"), "Asia/Kolkata");
  assert.strictEqual(h, 14);
});

console.log("\n[Suite 3] 48h Inactivity, Cooldowns, Frequency Caps & Connected Work");

const basePlan = {
  id: "cplan_abc",
  title: "Ship Learning Allied Feature",
  status: "active",
  nextAction: "Write integration tests",
  nextActionCompleted: false,
  milestoneCount: 3,
  completedMilestoneCount: 1,
  progressPct: 33,
  lastActivitySummary: "Added API routes",
  reminderSettings: {
    enabled: true,
    inactivityThresholdHours: 48,
    frequency: "48h",
    preferredHourLocal: 9,
    quietHoursStart: 22,
    quietHoursEnd: 8,
    timezone: "UTC",
    snoozedUntil: null,
    includeTitleInEmail: true,
  },
};

const middayUtc = new Date("2026-06-10T12:00:00Z").getTime();

test("blocks reminder if email is unverified", () => {
  const res = evaluatePlanEligibility(basePlan, {
    nowMs: middayUtc,
    effectiveLastActivityMs: middayUtc - 60 * 3600 * 1000,
    userEmailVerified: false,
  });
  assert.strictEqual(res.eligible, false);
  assert.strictEqual(res.reason, "email_unverified");
});

test("blocks reminder below 48-hour threshold (e.g., 30h)", () => {
  const res = evaluatePlanEligibility(basePlan, {
    nowMs: middayUtc,
    effectiveLastActivityMs: middayUtc - 30 * 3600 * 1000,
    userEmailVerified: true,
  });
  assert.strictEqual(res.eligible, false);
  assert.strictEqual(res.reason, "below_inactivity_threshold");
});

test("allows reminder at >= 48 hours of inactivity when all conditions pass", () => {
  const res = evaluatePlanEligibility(basePlan, {
    nowMs: middayUtc,
    effectiveLastActivityMs: middayUtc - 49 * 3600 * 1000,
    userEmailVerified: true,
  });
  assert.strictEqual(res.eligible, true);
});

test("blocks reminder for paused, completed, archived, or snoozed plans", () => {
  for (const st of ["paused", "completed", "archived"]) {
    const r = evaluatePlanEligibility(
      { ...basePlan, status: st },
      {
        nowMs: middayUtc,
        effectiveLastActivityMs: middayUtc - 72 * 3600 * 1000,
        userEmailVerified: true,
      }
    );
    assert.strictEqual(r.eligible, false);
  }

  const snoozed = evaluatePlanEligibility(
    {
      ...basePlan,
      reminderSettings: {
        ...basePlan.reminderSettings,
        snoozedUntil: new Date(middayUtc + 24 * 3600 * 1000).toISOString(),
      },
    },
    {
      nowMs: middayUtc,
      effectiveLastActivityMs: middayUtc - 72 * 3600 * 1000,
      userEmailVerified: true,
    }
  );
  assert.strictEqual(snoozed.eligible, false);
  assert.strictEqual(snoozed.reason, "snoozed");
});

test("enforces max 1 reminder per plan per 7 days", () => {
  const res = evaluatePlanEligibility(basePlan, {
    nowMs: middayUtc,
    effectiveLastActivityMs: middayUtc - 72 * 3600 * 1000,
    userEmailVerified: true,
    recentUserLogs: [
      {
        planId: "cplan_abc",
        planIds: ["cplan_abc"],
        status: "sent",
        sentAtMs: middayUtc - 3 * 24 * 3600 * 1000,
      },
    ],
  });
  assert.strictEqual(res.eligible, false);
  assert.strictEqual(res.reason, "plan_weekly_cooldown");
});

test("enforces max 2 reminder emails per user per 7 days", () => {
  const res = evaluatePlanEligibility(basePlan, {
    nowMs: middayUtc,
    effectiveLastActivityMs: middayUtc - 72 * 3600 * 1000,
    userEmailVerified: true,
    recentUserLogs: [
      {
        planId: "other_1",
        planIds: ["other_1"],
        status: "sent",
        sentAtMs: middayUtc - 2 * 24 * 3600 * 1000,
      },
      {
        planId: "other_2",
        planIds: ["other_2"],
        status: "sent",
        sentAtMs: middayUtc - 5 * 24 * 3600 * 1000,
      },
    ],
  });
  assert.strictEqual(res.eligible, false);
  assert.strictEqual(res.reason, "user_weekly_cap_reached");
});

test("respects quiet hours in user timezone", () => {
  // 2026-06-10T23:00:00Z is 23:00 UTC -> inside 22..8 quiet hours
  const lateUtc = new Date("2026-06-10T23:00:00Z").getTime();
  const res = evaluatePlanEligibility(basePlan, {
    nowMs: lateUtc,
    effectiveLastActivityMs: lateUtc - 72 * 3600 * 1000,
    userEmailVerified: true,
  });
  assert.strictEqual(res.eligible, false);
  assert.strictEqual(res.reason, "quiet_hours");
});

console.log("\n[Suite 4] Signed Unsubscribe Tokens & Email Content");

test("signed unsubscribe token verifies cleanly and rejects tampering", () => {
  const token = createUnsubscribeToken({ uid: "user_123", planId: "cplan_abc" });
  const verified = verifyUnsubscribeToken(token);
  assert.deepStrictEqual(verified, { uid: "user_123", planId: "cplan_abc" });

  const tampered = token.slice(0, -3) + "xyz";
  assert.strictEqual(verifyUnsubscribeToken(tampered), null);
});

test("buildPlanReminderEmail combines multiple plans into a digest and respects privacy toggle", () => {
  const email = buildPlanReminderEmail({
    recipientName: "Alex",
    plans: [
      basePlan,
      {
        ...basePlan,
        id: "cplan_xyz",
        title: "Secret Project",
        reminderSettings: { ...basePlan.reminderSettings, includeTitleInEmail: false },
      },
    ],
    unsubscribeUrl: "https://www.learningallied.world/api/continuity/unsubscribe?token=abc",
    manageUrl: "https://www.learningallied.world/plan?manageReminders=1",
  });

  assert.strictEqual(email.subject, "Your weekly continuity snapshot from Learning Allied.");
  assert.ok(email.htmlContent.includes("Ship Learning Allied Feature"));
  assert.ok(!email.htmlContent.includes("Secret Project"));
  assert.ok(email.htmlContent.includes("Your active plan"));
  assert.ok(email.htmlContent.includes("Unsubscribe"));
});

console.log("\n[Suite 5] Security Rules & Route Wiring");

test("firestore.rules enforces owner isolation for continuityPlans and subcollections", () => {
  const rules = fs.readFileSync(path.join(__dirname, "firestore.rules"), "utf8");
  assert.ok(rules.includes("match /continuityPlans/{planId}"));
  assert.ok(rules.includes("match /milestones/{milestoneId}"));
  assert.ok(rules.includes("match /decisions/{decisionId}"));
  assert.ok(rules.includes("match /activities/{activityId}"));
  assert.ok(rules.includes("match /references/{refId}"));
  assert.ok(rules.includes("match /continuityReminderLogs/{logId}"));
  assert.ok(rules.includes("match /continuityAnalytics/{eventId}"));
});

console.log("\n[Suite 6] Editorial Email System, 7 Templates, A/B Variants & Click Tracking");

test("all 7 continuity email templates render responsive HTML, preheader, and text fallback", () => {
  assert.strictEqual(EMAIL_TEMPLATES.length, 7);
  for (const tpl of EMAIL_TEMPLATES) {
    const rendered = renderContinuityEmail({
      templateType: tpl,
      recipientName: "Alex",
      plan: {
        ...basePlan,
        targetDate: "2026-06-12",
        lastCompletedMilestoneTitle: "Setup workspace",
      },
      plans: [basePlan],
      references: [{ sourceType: "research", title: "Literature Review" }],
      decisions: [{ title: "Use PostgreSQL", rationale: "Relational queries" }],
      milestoneTitle: "Setup workspace",
    });
    assert.ok(rendered.subject && rendered.subject.length > 5, `${tpl} missing subject`);
    assert.ok(rendered.preheader && rendered.preheader.length > 5, `${tpl} missing preheader`);
    assert.ok(rendered.htmlContent.includes("<!DOCTYPE html>"), `${tpl} missing doctype`);
    assert.ok(rendered.htmlContent.includes("prefers-color-scheme: dark"), `${tpl} missing dark mode query`);
    assert.ok(rendered.htmlContent.includes("max-width: 600px"), `${tpl} missing mobile media query`);
    assert.ok(rendered.htmlContent.includes("Manage preferences"), `${tpl} missing preference link`);
    assert.ok(rendered.htmlContent.includes("Unsubscribe"), `${tpl} missing unsubscribe link`);
    assert.ok(rendered.textContent.includes("Continue:"), `${tpl} missing text fallback link`);
  }
});

test("discreet privacy mode hides plan title in subject, preheader, and body", () => {
  const rendered = renderContinuityEmail({
    templateType: "plan_inactivity_reminder",
    recipientName: "Alex",
    plan: {
      ...basePlan,
      title: "Confidential Medical Prep",
      nextAction: "Private step",
      reminderSettings: { ...basePlan.reminderSettings, includeTitleInEmail: false },
    },
  });
  assert.ok(!rendered.subject.includes("Confidential Medical Prep"));
  assert.ok(!rendered.preheader.includes("Confidential Medical Prep"));
  assert.ok(!rendered.htmlContent.includes("Confidential Medical Prep"));
  assert.ok(!rendered.htmlContent.includes("Private step"));
});

test("assignEmailExperimentVariants produces deterministic A/B buckets", () => {
  const a = assignEmailExperimentVariants({ uid: "user_alpha", bucket: 42 });
  const b = assignEmailExperimentVariants({ uid: "user_alpha", bucket: 42 });
  assert.deepStrictEqual(a, b);
  assert.ok(["curiosity_progress", "direct_action"].includes(a.subjectStyle));
  assert.ok(["contextual", "concise"].includes(a.messageLength));
  assert.ok(["continue_plan", "resume_next_action"].includes(a.ctaStyle));
});

test("signed click-tracking link verifies cleanly and rejects tampering", () => {
  const url = createTrackingLink({ logId: "crl_123", uid: "uid_999", planId: "cplan_abc" });
  const parsed = new URL(url);
  assert.strictEqual(parsed.pathname, "/api/continuity/r");
  const ok = verifyTrackingParams({
    logId: parsed.searchParams.get("lid"),
    uid: parsed.searchParams.get("uid"),
    planId: parsed.searchParams.get("pid"),
    sig: parsed.searchParams.get("sig"),
  });
  assert.strictEqual(ok, true);

  const bad = verifyTrackingParams({
    logId: parsed.searchParams.get("lid"),
    uid: parsed.searchParams.get("uid"),
    planId: "other_plan",
    sig: parsed.searchParams.get("sig"),
  });
  assert.strictEqual(bad, false);
});

test("blocks reminder if recipient is suppressed due to bounce or spam complaint", () => {
  const res = evaluatePlanEligibility(basePlan, {
    nowMs: middayUtc,
    effectiveLastActivityMs: middayUtc - 72 * 3600 * 1000,
    userEmailVerified: true,
    userSuppressed: true,
  });
  assert.strictEqual(res.eligible, false);
  assert.strictEqual(res.reason, "email_suppressed_bounce_or_spam");
});

console.log("\n[Suite 7] Design System & Mobile Topbar Safeguards");

test("workspace.css includes Personal Continuity (.pc-*) responsive design primitives", () => {
  const css = fs.readFileSync(path.join(__dirname, "css", "workspace.css"), "utf8");
  for (const cls of [
    ".pc-overview-strip",
    ".pc-seg-tabs",
    ".pc-card",
    ".pc-resume",
    ".pc-next-focus",
    ".pc-milestone-row",
    ".pc-timeline",
    ".pc-switch",
  ]) {
    assert.ok(css.includes(cls), `Missing CSS class ${cls}`);
  }
});

test("PlanHubView and PlanDetailView topbar buttons use .ws-btn-label for mobile safety", () => {
  const hub = fs.readFileSync(path.join(__dirname, "components", "workspace", "PlanHubView.tsx"), "utf8");
  const detail = fs.readFileSync(path.join(__dirname, "components", "workspace", "PlanDetailView.tsx"), "utf8");
  assert.ok(hub.includes("ws-btn-label"));
  assert.ok(detail.includes("ws-btn-label"));
});

console.log("\n============================================================");
console.log(`Results: ${passed} passed, ${failed} failed`);
console.log("============================================================");
if (failed > 0) process.exit(1);
