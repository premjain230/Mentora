/**
 * Tests for server-authoritative course progress, skipped-chapter transparency,
 * deterministic server-issued certificates, and Library storage quota enforcement.
 *
 * Run: node test_course_progress_and_certs.js
 */

const assert = require("assert");
const fs = require("fs");
const { getCourseMeta, listCourseMeta, computeCourseStanding } = require("./server/course/catalog-meta");
const { makeCertId } = require("./server/workspace/course-progress");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}: ${err.message}`);
    failed++;
  }
}

console.log("\nLearning Allied — Course Progress, Certificates & Storage Tests");

test("Catalog defines all 7 Software Development paths", () => {
  const ids = listCourseMeta().map((c) => c.id);
  for (const required of ["python", "artificial-intelligence", "html", "css", "javascript", "react", "java"]) {
    assert(ids.includes(required), `Missing course: ${required}`);
  }
});

test("Skipped chapters are NEVER counted as completed or mastered", () => {
  const meta = getCourseMeta("react");
  const standing = computeCourseStanding(meta, {
    completedChapterIds: [],
    skippedChapterIds: [...meta.chapterIds],
  });
  assert.strictEqual(standing.completedCount, 0);
  assert.strictEqual(standing.skippedCount, meta.chapterIds.length);
  assert.strictEqual(standing.masteryPct, 0);
  assert.strictEqual(standing.certificateEligible, false, "All-skipped course must NOT be certificate eligible");
});

test("Course completion requires every chapter accounted for + >=1 completed on platform", () => {
  const meta = getCourseMeta("react");
  const partial = computeCourseStanding(meta, {
    completedChapterIds: ["react-components-props"],
    skippedChapterIds: [],
  });
  assert.strictEqual(partial.status, "in_progress");
  assert.strictEqual(partial.certificateEligible, false);

  const fullMixed = computeCourseStanding(meta, {
    completedChapterIds: ["react-state-hooks", "react-capstone-app"],
    skippedChapterIds: ["react-components-props"],
  });
  assert.strictEqual(fullMixed.status, "completed");
  assert.strictEqual(fullMixed.certificateEligible, true);
  assert.strictEqual(fullMixed.completedCount, 2);
  assert.strictEqual(fullMixed.skippedCount, 1);
  assert.strictEqual(fullMixed.masteryPct, Math.round((2 / 3) * 100));
});

test("Unknown or forged chapter IDs are ignored server-side", () => {
  const meta = getCourseMeta("java");
  const standing = computeCourseStanding(meta, {
    completedChapterIds: ["forged-chapter", "java-types-oop", "java-types-oop"],
    skippedChapterIds: ["java-types-oop", "another-fake"],
  });
  assert.deepStrictEqual(standing.completedChapterIds, ["java-types-oop"]);
  assert.deepStrictEqual(standing.skippedChapterIds, [], "Completed chapter cannot also appear as skipped");
});

test("Certificate IDs are deterministic, unique per user/course, and match verify regex", () => {
  const idA1 = makeCertId("user_alpha", "python");
  const idA2 = makeCertId("user_alpha", "python");
  const idB = makeCertId("user_beta", "python");
  assert.strictEqual(idA1, idA2);
  assert.notStrictEqual(idA1, idB);
  assert(/^LA-[A-Z0-9]{2,6}-[A-F0-9]{12}$/.test(idA1), `Invalid certId format: ${idA1}`);
});

test("Library backend enforces 10 MB Free / 50 MB Pro inside Firestore transaction", () => {
  const src = fs.readFileSync("./server/workspace/library.js", "utf8");
  assert(src.includes("QUOTA_FREE_BYTES = 10 * 1024 * 1024"), "Free quota must be 10 MB");
  assert(src.includes("QUOTA_PRO_BYTES = 50 * 1024 * 1024"), "Pro quota must be 50 MB");
  assert(src.includes("db.runTransaction("), "Quota check must run inside a transaction");
});

test("Usage page removes misleading 'Tools consolidated in one balance' comparison claims", () => {
  const src = fs.readFileSync("./app/(dashboard)/usage/page.tsx", "utf8");
  assert(!src.includes("Tools consolidated in one balance"), "Must remove outdated comparison heading");
  assert(!src.includes("$20/mo") && !src.includes("$29/mo") && !src.includes("$18/mo") && !src.includes("$15/mo"), "Must remove replacement-price claims");
});

test("Subscription & UpgradeModal contain zero 'unlimited' Pro claims", () => {
  const sub = fs.readFileSync("./components/pages/subscription/SubscriptionMarkup.tsx", "utf8");
  const modal = fs.readFileSync("./components/UpgradeModal.tsx", "utf8");
  assert(!/unlimited\s+(ai|chats|analyses|study|access|conversations)/i.test(sub), "SubscriptionMarkup still claims unlimited");
  assert(!/unlimited\s+(ai|chats|analyses|study|access|conversations)/i.test(modal), "UpgradeModal still claims unlimited");
  assert(!sub.includes("∞ Unlimited"), "SubscriptionMarkup still shows ∞ Unlimited");
});

test("No Java execution fakes or dangerous child_process execution exist in course code", () => {
  const meta = fs.readFileSync("./server/course/catalog-meta.js", "utf8");
  const cat = fs.readFileSync("./lib/course/catalog.ts", "utf8");
  assert(!meta.includes("child_process") && !cat.includes("child_process"), "Must never spawn shell/JVM on app server");
  assert(cat.includes('runtime: "java-preview"'), "Java must honestly remain java-preview without isolated JVM service");
});

console.log(`\nCourse/Cert/Quota Tests: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
