/**
 * Learning Allied — Social Learning Ecosystem, Streak & Security Verification
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const {
  computeStreaksFromDayKeys,
  getLocalDateKey,
  addDaysToKey,
  sanitizeTimeZone,
  QUALIFYING_TYPES,
} = require("./server/workspace/streaks");
const {
  normalizeUsername,
  isValidUsername,
  pairId,
  defaultPrivacy,
} = require("./server/workspace/social");
const { SENDER_EMAIL, SENDER_NAME } = require("./server/workspace/email");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  ✗ ${name}: ${err.message}`);
    failed += 1;
  }
}

console.log("\n============================================================");
console.log("Learning Allied — Social Ecosystem & Authenticity Tests");
console.log("============================================================\n");

console.log("[Suite 1] Real Timezone-Aware Streak Engine");
test("sanitizeTimeZone accepts valid IANA zones and falls back to UTC", () => {
  assert.strictEqual(sanitizeTimeZone("Asia/Kolkata"), "Asia/Kolkata");
  assert.strictEqual(sanitizeTimeZone("America/New_York"), "America/New_York");
  assert.strictEqual(sanitizeTimeZone("Invalid/Zone"), "UTC");
  assert.strictEqual(sanitizeTimeZone(""), "UTC");
});

test("getLocalDateKey formats YYYY-MM-DD in target timezone", () => {
  // 2026-12-14T20:00:00Z is Dec 15 in Asia/Kolkata (+05:30) and Dec 14 in America/New_York (-05:00)
  const utcEvening = new Date("2026-12-14T20:00:00Z");
  assert.strictEqual(getLocalDateKey(utcEvening, "Asia/Kolkata"), "2026-12-15");
  assert.strictEqual(getLocalDateKey(utcEvening, "America/New_York"), "2026-12-14");
});

test("addDaysToKey performs pure calendar day arithmetic", () => {
  assert.strictEqual(addDaysToKey("2026-03-01", -1), "2026-02-28");
  assert.strictEqual(addDaysToKey("2026-12-31", 1), "2027-01-01");
});

test("computeStreaksFromDayKeys deduplicates same-day entries and calculates current + longest", () => {
  const res = computeStreaksFromDayKeys(
    ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-13", "2026-12-14", "2026-12-14"],
    "2026-12-14"
  );
  assert.strictEqual(res.currentStreak, 2);
  assert.strictEqual(res.longestStreak, 4);
  assert.strictEqual(res.todayCompleted, true);
  assert.strictEqual(res.lastQualifyingDate, "2026-12-14");
});

test("computeStreaksFromDayKeys keeps streak alive if yesterday was completed", () => {
  const res = computeStreaksFromDayKeys(["2026-12-12", "2026-12-13"], "2026-12-14");
  assert.strictEqual(res.currentStreak, 2);
  assert.strictEqual(res.todayCompleted, false);
});

test("computeStreaksFromDayKeys resets currentStreak to 0 and reports previousBrokenStreak when missed", () => {
  const res = computeStreaksFromDayKeys(["2026-12-10", "2026-12-11", "2026-12-12"], "2026-12-14");
  assert.strictEqual(res.currentStreak, 0);
  assert.strictEqual(res.previousBrokenStreak, 3);
  assert.strictEqual(res.longestStreak, 3);
});

test("QUALIFYING_TYPES excludes passive page views", () => {
  assert.strictEqual(QUALIFYING_TYPES.has("crucible_complete"), true);
  assert.strictEqual(QUALIFYING_TYPES.has("skill_lesson"), true);
  assert.strictEqual(QUALIFYING_TYPES.has("page_view"), false);
});

console.log("\n[Suite 2] Username Validation, Privacy & Social Helpers");
test("normalizeUsername strips @ and lowercases", () => {
  assert.strictEqual(normalizeUsername("  @Prem_Jain "), "prem_jain");
});

test("isValidUsername enforces 3-24 chars and blocks reserved names", () => {
  assert.strictEqual(isValidUsername("prem_jain"), true);
  assert.strictEqual(isValidUsername("ab"), false);
  assert.strictEqual(isValidUsername("admin"), false);
  assert.strictEqual(isValidUsername("support"), false);
  assert.strictEqual(isValidUsername("bad-char!"), false);
});

test("pairId is deterministic regardless of argument order", () => {
  assert.strictEqual(pairId("userB", "userA"), "userA_userB");
  assert.strictEqual(pairId("userA", "userB"), "userA_userB");
});

test("defaultPrivacy provides safe defaults", () => {
  const p = defaultPrivacy(null);
  assert.strictEqual(p.profileVisibility, "public");
  assert.strictEqual(p.allowFriendRequests, true);
  assert.strictEqual(p.showHighestScore, true);
});

console.log("\n[Suite 3] Email Sender Identity & Firestore Security Rules");
test("Email sender identity matches team@learningallied.world", () => {
  assert.strictEqual(SENDER_EMAIL, "team@learningallied.world");
  assert.strictEqual(SENDER_NAME, "Learning Allied Team");
});

test("firestore.rules protects server-authoritative profile & social collections", () => {
  const rules = fs.readFileSync(path.join(__dirname, "firestore.rules"), "utf8");
  assert.ok(rules.includes("'crucibleStats'"), "crucibleStats must be protected from client writes");
  assert.ok(rules.includes("'streak'"), "streak must be protected from client writes");
  assert.ok(rules.includes("'username'"), "username must be protected from client writes");
  assert.ok(rules.includes("match /friendConversations/{convId}"), "friendConversations rule must exist");
  assert.ok(rules.includes("request.auth.uid in resource.data.participants"), "conversations must restrict to participants");
  assert.ok(rules.includes("match /collabWorkspaces/{wsId}"), "collabWorkspaces rule must exist");
  assert.ok(rules.includes("request.auth.uid in resource.data.memberIds"), "collabWorkspaces must restrict to memberIds");
  assert.ok(rules.includes("match /emailLogs/{logId}"), "emailLogs must deny client access");
  assert.ok(rules.includes("match /usernames/{uname}"), "usernames must deny direct client writes");
});

console.log("\n============================================================");
console.log(`Test Results: ${passed} passed, ${failed} failed`);
console.log("============================================================\n");
if (failed > 0) process.exit(1);

const {
  canViewerSeeDashboard,
  defaultMemberPrivacy,
  normalizePermissions,
} = require("./server/workspace/collab");

console.log("[Suite 4] Shared Space Privacy, Permissions & Rules");
test("canViewerSeeDashboard enforces everyone, selected, private, and block rules", () => {
  const everyone = defaultMemberPrivacy({ dashboardVisibility: "everyone" });
  const selected = defaultMemberPrivacy({ dashboardVisibility: "selected", selectedViewerUids: ["alice"] });
  const priv = defaultMemberPrivacy({ dashboardVisibility: "private" });
  const disabled = defaultMemberPrivacy({ dashboardVisibility: "everyone", allowViewDashboard: false });

  assert.strictEqual(canViewerSeeDashboard("bob", "prem", everyone), true);
  assert.strictEqual(canViewerSeeDashboard("bob", "prem", everyone, true), false);
  assert.strictEqual(canViewerSeeDashboard("alice", "prem", selected), true);
  assert.strictEqual(canViewerSeeDashboard("bob", "prem", selected), false);
  assert.strictEqual(canViewerSeeDashboard("alice", "prem", priv), false);
  assert.strictEqual(canViewerSeeDashboard("prem", "prem", priv), true);
  assert.strictEqual(canViewerSeeDashboard("alice", "prem", disabled), false);
});

test("normalizePermissions prevents non-owners from receiving owner overrides unless explicitly granted", () => {
  const memberPerms = normalizePermissions({}, "member");
  assert.strictEqual(memberPerms.manageSettings, false);
  assert.strictEqual(memberPerms.inviteMembers, false);
  assert.strictEqual(memberPerms.viewProjects, true);

  const ownerPerms = normalizePermissions({ manageSettings: false }, "owner");
  assert.strictEqual(ownerPerms.manageSettings, true);
});

test("firestore.rules restricts Shared Space subcollections and isolates per-member privacy docs", () => {
  const rules = fs.readFileSync(path.join(__dirname, "firestore.rules"), "utf8");
  assert.ok(rules.includes("match /privacy/{memberUid}"), "privacy subcollection rule must exist");
  assert.ok(rules.includes("allow read: if isOwner(memberUid);"), "only owner can read their own privacy doc");
  assert.ok(rules.includes("match /aiChats/{chatId}"), "aiChats subcollection rule must exist");
  assert.ok(rules.includes("match /projects/{projectId}"), "projects subcollection rule must exist");
  assert.ok(rules.includes("match /research/{resId}"), "research subcollection rule must exist");
  assert.ok(rules.includes("match /plans/{planId}"), "plans subcollection rule must exist");
  assert.ok(rules.includes("match /library/{itemId}"), "library subcollection rule must exist");
  assert.ok(rules.includes("match /activity/{actId}"), "activity subcollection rule must exist");
});
