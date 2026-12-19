"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  EXECUTION_MODES,
  routeAdaptiveRequest,
  buildExecutionSummary,
} = require("./server/jarvis/multi-agent/adaptive-router");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err.stack || err.message}`);
    failed++;
  }
}

async function run() {
  console.log("\nJARVIS Adaptive Intelligence — Test Suite\n");

  await test("1. Simple greeting routes to conversational mode", () => {
    const res = routeAdaptiveRequest({
      messageText: "Hey Jarvis!",
      intent: { primaryIntent: "general_question", intents: ["general_question"], requiredModules: [] },
    });
    assert.strictEqual(res.mode, EXECUTION_MODES.CONVERSATIONAL);
    assert.strictEqual(res.selection, null);
  });

  await test("2. Workspace action (create_plan / send message) stays on tool_assisted mode", () => {
    const res = routeAdaptiveRequest({
      messageText: "Send a message to Rahul saying I will be late",
      intent: { primaryIntent: "message_sending", intents: ["message_sending"], requiredModules: ["friends", "messages"] },
    });
    assert.strictEqual(res.mode, EXECUTION_MODES.TOOL_ASSISTED);
    assert.strictEqual(res.selection, null);
  });

  await test("3. Focused research query routes to research mode without full team", () => {
    const res = routeAdaptiveRequest({
      messageText: "search web for CBSE exam date",
      intent: { primaryIntent: "research_operations", intents: ["web_search", "research_operations"], requiredModules: ["research"] },
    });
    assert.strictEqual(res.mode, EXECUTION_MODES.RESEARCH);
  });

  await test("4. Complex market strategy query activates multi_stage team automatically", () => {
    const res = routeAdaptiveRequest({
      messageText: "Research international opportunities for Learning Allied and create a market expansion strategy with data metrics",
      intent: { primaryIntent: "research_operations", intents: ["research_operations"], requiredModules: ["research"] },
    });
    assert.strictEqual(res.mode, EXECUTION_MODES.MULTI_STAGE);
    assert.ok(res.selection && res.selection.selectedPermanentIds.length >= 4);
    assert.ok(!res.selection.selectedPermanentIds.includes("coding"));
  });

  await test("5. Voice turn stays on fast path (no blocking multi-agent)", () => {
    const res = routeAdaptiveRequest({
      messageText: "Research international opportunities for Learning Allied and build a strategy",
      intent: { primaryIntent: "research_operations", intents: ["research_operations"], requiredModules: ["research"] },
      inputMode: "voice",
    });
    assert.strictEqual(res.mode, EXECUTION_MODES.TOOL_ASSISTED);
  });

  await test("6. buildExecutionSummary accurately reflects real task state", () => {
    const summary = buildExecutionSummary(
      {
        id: "mtask_123",
        status: "COMPLETED",
        complexity: "complex",
        progressPct: 100,
        durationMs: 4200,
        subtasks: [
          {
            agentId: "research",
            agentName: "Research Agent",
            objective: "Gather facts",
            stage: 1,
            status: "COMPLETED",
            output: { summary: "Found 3 markets", latencyMs: 1200 },
          },
          {
            agentId: "critic",
            agentName: "Critic & Verification Agent",
            objective: "Verify claims",
            stage: 4,
            status: "COMPLETED",
            output: { summary: "Verified", latencyMs: 900 },
          },
        ],
        findings: [
          { agentId: "research", title: "Market Overview", summary: "Found 3 markets" },
          { agentId: "critic", title: "Critic", summary: "OK" },
        ],
        verification: { approved: true, score: 0.9, summary: "All claims backed." },
        unresolvedUncertainty: [],
      },
      EXECUTION_MODES.MULTI_STAGE
    );
    assert.strictEqual(summary.agentCount, 2);
    assert.strictEqual(summary.completedCount, 2);
    assert.strictEqual(summary.findings.length, 1, "Critic excluded from user-facing findings list");
    assert.strictEqual(summary.verification.approved, true);
  });

  await test("7. Inline panel & orchestrator wiring exist without new pages", () => {
    const viewSrc = fs.readFileSync(path.join(__dirname, "components/jarvis/JarvisWorkspaceView.tsx"), "utf8");
    const orchSrc = fs.readFileSync(path.join(__dirname, "server/jarvis/orchestrator.js"), "utf8");
    assert.ok(viewSrc.includes("JarvisInlineTeamPanel"), "Inline panel must be rendered in JarvisWorkspaceView");
    assert.ok(viewSrc.includes("adaptive_team_activated"), "Live SSE stage must update inline panel");
    assert.ok(orchSrc.includes("routeAdaptiveRequest"), "Central orchestrator must use adaptive router");
    assert.ok(orchSrc.includes("Prior team findings:"), "Follow-up continuity must carry prior team findings");
  });

  console.log(`\nAdaptive Intelligence Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
