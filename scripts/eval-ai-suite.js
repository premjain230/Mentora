/**
 * Learning Allied — 110-Case AI Quality, Routing, Presence & Reliability Evaluation Suite
 *
 * Tests real local routing, intent detection, explicit agent-team gating,
 * presence truthfulness, and credit math WITHOUT modifying production data
 * or sending real emails.
 *
 * Run: node scripts/eval-ai-suite.js
 */

const fs = require("fs");
const path = require("path");
const { routeAdaptiveRequest, EXECUTION_MODES } = require("../server/jarvis/multi-agent/adaptive-router");
const { detectIntent } = require("../server/jarvis/intent");
const { resolvePresenceFromDoc, PRESENCE_TTL_MS } = require("../server/workspace/presence");
const { tokensToDollars, dollarsToTokens, getPlanCreditGrant } = require("../server/_credits");

const results = [];

function record({ id, category, multiStep, input, expected, actual, passed, notes = "", severity = "low" }) {
  results.push({ id, category, multiStep: Boolean(multiStep), input, expected, actual, passed: Boolean(passed), notes, severity });
}

function testRoute({ id, category, multiStep = false, message, explicitTeamRequest = false, inputMode = "text", hasPendingAction = false, forbidTeam = true, expectMode = null, expectTeam = false }) {
  const intent = detectIntent(message);
  const route = routeAdaptiveRequest({
    messageText: message,
    intent,
    inputMode,
    hasPendingAction,
    allowMultiAgent: true,
    explicitTeamRequest,
  });
  const isTeam = route.mode === EXECUTION_MODES.MULTI_AGENT || route.mode === EXECUTION_MODES.MULTI_STAGE;
  let passed = true;
  let notes = "";
  if (expectTeam && !isTeam) {
    passed = false;
    notes = `Expected explicit team mode, got ${route.mode}`;
  } else if (forbidTeam && isTeam) {
    passed = false;
    notes = `Auto-spawned team mode (${route.mode}) without explicit request!`;
  } else if (expectMode && route.mode !== expectMode) {
    passed = false;
    notes = `Expected mode=${expectMode}, got mode=${route.mode}`;
  }
  record({
    id,
    category,
    multiStep,
    input: message.slice(0, 80),
    expected: expectTeam ? "multi_agent / multi_stage" : expectMode || "non-team mode",
    actual: `${route.mode} (intent=${intent.primaryIntent})`,
    passed,
    notes,
    severity: passed ? "none" : forbidTeam && isTeam ? "critical" : "medium",
  });
}

// 1. Normal Chat (20 cases — must NEVER trigger agent team)
const normalChatPrompts = [
  "What is the difference between HTTP and HTTPS?",
  "Explain recursion using a simple real-world analogy.",
  "Write a JavaScript function to debounce user input.",
  "Compare SQL and NoSQL databases for a chat app.",
  "Why does React re-render a component when state changes?",
  "Brainstorm 5 SaaS ideas for independent tutors.",
  "Find the bug in my async/await try-catch block.",
  "Summarize the pros and cons of static site generation.",
  "How do I structure a multi-step onboarding flow?",
  "What is the capital of Australia? Wait I think it's Sydney, correct me.",
  "Give me a comprehensive explanation of JWT refresh tokens and security.",
  "Do a deep dive into database indexing strategies and query optimization.",
  "Design the system architecture and plan the database schema for an LMS.",
  "Compare TypeScript, Python, and Go for building backend APIs and microservices.",
  "Help me debug and fix a race condition in concurrent credit deductions.",
  "How do I explain compound interest to a 12-year-old?",
  "Give me 3 follow-up questions to improve this product pitch.",
  "Explain Big O notation with examples for O(1), O(n), and O(n log n).",
  "What should I clarify before designing an API rate limiter?",
  "List common accessibility mistakes in modal dialogs.",
];
normalChatPrompts.forEach((msg, i) => {
  testRoute({
    id: `CHAT-${String(i + 1).padStart(2, "0")}`,
    category: "Normal Chat",
    multiStep: i >= 10,
    message: msg,
    forbidTeam: true,
  });
});

// 2. Jarvis Intelligence & Context (20 cases — must stay fast & grounded, never auto-team)
const jarvisPrompts = [
  "What should I work on next?",
  "What is happening with my current project?",
  "Summarize my upcoming plans.",
  "Help me organize my unfinished tasks.",
  "What did we decide about this feature?",
  "Create a plan for the next seven days.",
  "Find the unfinished work in my project.",
  "Show me the progress of my current plans.",
  "Prepare a message for my friend Rahul.",
  "What did I miss while I was away?",
  "Review my active milestones and flag anything overdue.",
  "Break my launch goal into 4 clear milestones and explain priority order.",
  "Check if I have any pending actions waiting for confirmation.",
  "Switch context from my web dev plan to my research project.",
  "I think I finished Milestone 2 — verify from my records first.",
  "Summarize what we discussed yesterday and suggest the next step.",
  "Organize my tasks by deadline and effort without creating new plans yet.",
  "Which of my friends is available for a Shared Space right now?",
  "Update my plan status only after I confirm.",
  "Help me review conflicting priorities between two active projects.",
];
jarvisPrompts.forEach((msg, i) => {
  testRoute({
    id: `JRV-${String(i + 1).padStart(2, "0")}`,
    category: "Jarvis Intelligence",
    multiStep: i >= 6,
    message: msg,
    forbidTeam: true,
  });
});

// 3. Browse & Ask / Research (15 cases)
const browsePrompts = [
  "Search the web for the latest Next.js App Router security advisories.",
  "Compare Vercel and Cloudflare Workers pricing from official sources.",
  "Research top competitors to Learning Allied with verified links.",
  "Find authoritative documentation for India's DPDP Act 2023.",
  "Search Google for Firebase presence best practices with TTL expiration.",
  "Compare Brevo and Resend transactional email deliverability.",
  "What are current best practices for server-side token accounting?",
  "Search for current WCAG 2.2 contrast requirements.",
  "Find official Gemini API rate limit documentation.",
  "Research real-time multi-tab presence architectures.",
  "Look up recent TypeScript 5.x strict mode updates.",
  "Compare top open-source markdown renderers for React.",
  "Find sources explaining idempotency keys in payment systems.",
  "Search for honest dashboard empty-state UX guidelines.",
  "Verify whether a cited URL actually exists before quoting it.",
];
browsePrompts.forEach((msg, i) => {
  testRoute({
    id: `BRW-${String(i + 1).padStart(2, "0")}`,
    category: "Browse & Ask",
    multiStep: i >= 5,
    message: msg,
    forbidTeam: true,
  });
});

// 4. File & Plugin Intelligence (15 cases)
const filePluginPrompts = [
  "Summarize the attached markdown document.",
  "Extract action items from the uploaded CSV file.",
  "Review the attached code snippet for security bugs.",
  "Compare two uploaded specification files.",
  "Handle a missing file gracefully without inventing contents.",
  "Explain why an unsupported .exe file was rejected.",
  "Check whether my Google Workspace plugin is connected before reading Drive.",
  "Tell me honestly if Calendar access is unavailable due to permissions.",
  "Draft an email for me since Gmail is not connected.",
  "Analyze multiple attached text files together.",
  "Respect file size limit of 5 MB when a large upload is attempted.",
  "Warn me when a PDF requires text extraction before reading inline.",
  "Recover cleanly if an external integration times out.",
  "Do not claim a plugin action succeeded if the API returned 403.",
  "List which integrations are actually connected right now.",
];
filePluginPrompts.forEach((msg, i) => {
  testRoute({
    id: `FILE-${String(i + 1).padStart(2, "0")}`,
    category: "File & Plugin Intelligence",
    multiStep: i >= 7,
    message: msg,
    forbidTeam: true,
  });
});

// 5. AI Agent Team — Explicit Activation ONLY (20 cases: 10 MUST trigger, 10 MUST NOT)
const explicitTeamPrompts = [
  "Research competitors, analyze pricing, and produce a launch strategy.",
  "Build a multi-step engineering plan covering backend, frontend, and security.",
  "Investigate root causes of churn and synthesize UX + product recommendations.",
  "Compare three cloud architectures across cost, latency, and reliability.",
  "Create a comprehensive 30-day growth and content roadmap.",
  "Audit authentication, database rules, and billing flows and combine findings.",
  "Plan a full-stack SaaS MVP with schema, API contract, and testing plan.",
  "Analyze user feedback themes and draft a prioritized Q1 execution spec.",
  "Coordinate research, technical review, and risk analysis for AI agents.",
  "Evaluate market positioning and write a go-to-market brief.",
];
explicitTeamPrompts.forEach((msg, i) => {
  testRoute({
    id: `TEAM-ON-${String(i + 1).padStart(2, "0")}`,
    category: "Agent Team (Explicit ON)",
    multiStep: true,
    message: msg,
    explicitTeamRequest: true,
    forbidTeam: false,
    expectTeam: true,
  });
});

const implicitMustNotTeamPrompts = [
  "Research competitors and make a launch strategy.",
  "Do a comprehensive multi-step architecture review.",
  "Compare AWS, GCP, and Azure deeply and recommend one.",
  "Analyze my project strategy and create a detailed roadmap.",
  "Debug and fix my entire payment and auth pipeline.",
  "Give me a deep dive on distributed consensus algorithms.",
  "Draft a full market research report on EdTech in India.",
  "Plan backend, frontend, QA, and security for my app.",
  "Coordinate multiple perspectives on remote vs office work.",
  "Write an exhaustive technical comparison of Postgres vs MySQL.",
];
implicitMustNotTeamPrompts.forEach((msg, i) => {
  testRoute({
    id: `TEAM-OFF-${String(i + 1).padStart(2, "0")}`,
    category: "Agent Team (Implicit OFF)",
    multiStep: true,
    message: msg,
    explicitTeamRequest: false,
    forbidTeam: true,
  });
});

// 6. Voice & Pending Confirmation Safety (5 cases)
[
  "Confirm sending that message to Alex.",
  "Yes go ahead and create the plan.",
  "Cancel that pending action.",
  "Send a quick note to my friend.",
  "Check my schedule right now.",
].forEach((msg, i) => {
  testRoute({
    id: `SAFE-${String(i + 1).padStart(2, "0")}`,
    category: "Task Safety & Voice",
    multiStep: false,
    message: msg,
    inputMode: i % 2 === 0 ? "voice" : "text",
    hasPendingAction: i < 3,
    explicitTeamRequest: true, // even if true, voice/pending stays safe on fast path
    forbidTeam: true,
  });
});

// 7. Presence Truthfulness Verification (8 cases)
const now = Date.now();
const presenceCases = [
  { id: "PRES-01", desc: "Fresh heartbeat within TTL -> online", data: { sessions: { t1: now - 10_000 }, lastActiveMs: now - 10_000 }, prefs: { showOnlineStatus: true, showLastActive: true }, expectOnline: true, expectStatus: "online" },
  { id: "PRES-02", desc: "Stale heartbeat past TTL -> offline", data: { sessions: { t1: now - PRESENCE_TTL_MS - 5000 }, lastActiveMs: now - PRESENCE_TTL_MS - 5000 }, prefs: { showOnlineStatus: true, showLastActive: true }, expectOnline: false, expectStatus: "offline" },
  { id: "PRES-03", desc: "No presence doc -> offline (not online)", data: null, prefs: {}, expectOnline: false, expectStatus: "offline" },
  { id: "PRES-04", desc: "Empty sessions map -> offline", data: { sessions: {}, lastActiveMs: now - 300_000 }, prefs: {}, expectOnline: false, expectStatus: "offline" },
  { id: "PRES-05", desc: "Multi-tab: one stale, one fresh -> online", data: { sessions: { stale: now - 500_000, active: now - 5_000 }, lastActiveMs: now - 5_000 }, prefs: {}, expectOnline: true, expectStatus: "online" },
  { id: "PRES-06", desc: "Privacy showOnlineStatus=false -> hidden", data: { sessions: { t1: now - 1_000 }, lastActiveMs: now - 1_000 }, prefs: { showOnlineStatus: false }, expectOnline: false, expectStatus: "hidden" },
  { id: "PRES-07", desc: "Privacy showLastActive=false -> hides lastActiveAt", data: { sessions: { t1: now - 300_000 }, lastActiveMs: now - 300_000 }, prefs: { showOnlineStatus: true, showLastActive: false }, expectOnline: false, expectStatus: "offline", expectLastActiveNull: true },
  { id: "PRES-08", desc: "Non-numeric session timestamp -> offline", data: { sessions: { bad: "invalid" } }, prefs: {}, expectOnline: false, expectStatus: "offline" },
];
presenceCases.forEach((c) => {
  const res = resolvePresenceFromDoc(c.data, c.prefs, now);
  const ok =
    res.isOnline === c.expectOnline &&
    res.presenceStatus === c.expectStatus &&
    (!c.expectLastActiveNull || res.lastActiveAt === null);
  record({
    id: c.id,
    category: "Presence Truthfulness",
    multiStep: false,
    input: c.desc,
    expected: `isOnline=${c.expectOnline}, status=${c.expectStatus}`,
    actual: `isOnline=${res.isOnline}, status=${res.presenceStatus}, lastActiveAt=${res.lastActiveAt ? "set" : "null"}`,
    passed: ok,
    notes: ok ? "" : "Presence resolution mismatch",
    severity: ok ? "none" : "high",
  });
});

// 8. Usage Credits Math Verification (7 cases)
const creditCases = [
  { id: "CRED-01", desc: "100,000 tokens = $1.00", ok: tokensToDollars(100_000) === 1.0, actual: tokensToDollars(100_000), expected: 1.0 },
  { id: "CRED-02", desc: "1,000 tokens = $0.01", ok: tokensToDollars(1_000) === 0.01, actual: tokensToDollars(1_000), expected: 0.01 },
  { id: "CRED-03", desc: "Negative tokens clamp to $0", ok: tokensToDollars(-5000) === 0, actual: tokensToDollars(-5000), expected: 0 },
  { id: "CRED-04", desc: "$3.00 = 300,000 tokens", ok: dollarsToTokens(3) === 300_000, actual: dollarsToTokens(3), expected: 300_000 },
  { id: "CRED-05", desc: "Negative USD clamps to 0 tokens", ok: dollarsToTokens(-2) === 0, actual: dollarsToTokens(-2), expected: 0 },
  { id: "CRED-06", desc: "Free plan grant = $3.00 / 300k tokens", ok: getPlanCreditGrant("free").monthlyCreditsUsd === 3.0 && getPlanCreditGrant("free").monthlyTokenLimit === 300_000, actual: getPlanCreditGrant("free").monthlyCreditsUsd, expected: 3.0 },
  { id: "CRED-07", desc: "Pro plan grant = $30.00 / 3M tokens", ok: getPlanCreditGrant("pro").monthlyCreditsUsd === 30.0 && getPlanCreditGrant("pro").monthlyTokenLimit === 3_000_000, actual: getPlanCreditGrant("pro").monthlyCreditsUsd, expected: 30.0 },
];
creditCases.forEach((c) => {
  record({
    id: c.id,
    category: "Credits Accounting",
    multiStep: false,
    input: c.desc,
    expected: String(c.expected),
    actual: String(c.actual),
    passed: c.ok,
    severity: c.ok ? "none" : "high",
  });
});

// Summary
const total = results.length;
const passed = results.filter((r) => r.passed).length;
const failed = results.filter((r) => !r.passed);
const multiStepCount = results.filter((r) => r.multiStep).length;

const byCat = {};
for (const r of results) {
  byCat[r.category] = byCat[r.category] || { total: 0, passed: 0, failed: 0 };
  byCat[r.category].total += 1;
  if (r.passed) byCat[r.category].passed += 1;
  else byCat[r.category].failed += 1;
}

const reportLines = [
  "# Learning Allied — AI Quality & Platform Reliability Evaluation Report",
  "",
  `- **Total test cases:** ${total}`,
  `- **Multi-step scenarios:** ${multiStepCount}`,
  `- **Passed:** ${passed}`,
  `- **Failed:** ${failed.length}`,
  `- **Pass rate:** ${((passed / total) * 100).toFixed(1)}%`,
  `- **Generated:** ${new Date().toISOString()}`,
  `- **Environment:** Safe local evaluation harness (zero production writes, zero emails sent)`,
  "",
  "## Summary by Category",
  "",
  "| Category | Total | Passed | Failed |",
  "| --- | ---: | ---: | ---: |",
  ...Object.entries(byCat).map(([cat, s]) => `| ${cat} | ${s.total} | ${s.passed} | ${s.failed} |`),
  "",
  "## Detailed Results",
  "",
  "| ID | Category | Multi-step | Input | Expected | Actual | Result | Notes |",
  "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ...results.map(
    (r) =>
      `| ${r.id} | ${r.category} | ${r.multiStep ? "Yes" : "No"} | ${r.input.replace(/\|/g, "/")} | ${r.expected} | ${r.actual} | ${r.passed ? "PASS" : "FAIL"} | ${r.notes.replace(/\|/g, "/")} |`
  ),
  "",
];

fs.mkdirSync(path.join(__dirname, "..", "docs"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "..", "docs", "ai-evaluation-report.md"), reportLines.join("\n"), "utf8");

console.log(`AI Evaluation complete: ${passed}/${total} passed (${multiStepCount} multi-step scenarios), ${failed.length} failed.`);
if (failed.length > 0) {
  console.log("Failures:", failed.map((f) => `${f.id}: ${f.notes}`).join("\n"));
  process.exit(1);
}
