"use strict";

/**
 * JARVIS Multi-Agent Intelligence System — 15-Scenario Automated Test Suite
 *
 * Uses isolated in-memory store & deterministic completion stubs (zero live API cost)
 * to thoroughly test orchestration, parallel/sequential execution, agent comms,
 * debate, Critic rejection/revision, provider fallback, cancellation, temp agents,
 * memory isolation, permission rejection, budget exhaustion, and concurrency.
 */

const assert = require("assert");
const { TASK_STATES, MESSAGE_TYPES } = require("./server/jarvis/multi-agent/constants");
const { PERMANENT_AGENTS, listPermanentAgents } = require("./server/jarvis/multi-agent/agent-definitions");
const { ModelRouter } = require("./server/jarvis/multi-agent/model-router");
const { ToolRegistry } = require("./server/jarvis/multi-agent/tool-permissions");
const { MemoryBridge } = require("./server/jarvis/multi-agent/memory-bridge");
const { SharedWorkspace } = require("./server/jarvis/multi-agent/workspace");
const { AgentMessageBus } = require("./server/jarvis/multi-agent/comms");
const { selectAgentsForGoal, buildTaskPlan } = require("./server/jarvis/multi-agent/planner");
const { createInMemoryAgentStore } = require("./server/jarvis/multi-agent/store");
const { MultiAgentOrchestrator } = require("./server/jarvis/multi-agent/orchestrator");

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

function makeFakeOrchestrator(completeFn, extra = {}) {
  const store = createInMemoryAgentStore();
  const modelRouter = new ModelRouter({ completeFn });
  const memoryBridge = extra.memoryBridge || new MemoryBridge({
    sharedMemoryAdapter: {
      getRelevantMemoriesForJarvis: async () => ({
        memoryEnabled: true,
        memories: [
          { id: "m1", text: "Learning Allied targets global STEM learners.", verified: true, source: "user_explicit", confidence: 0.95 },
        ],
      }),
      saveJarvisMemory: async () => ({ skipped: false }),
    },
  });
  const toolRegistry = extra.toolRegistry || new ToolRegistry({ auditSink: (e) => store.saveAuditLog(e) });
  const orch = new MultiAgentOrchestrator({
    store,
    modelRouter,
    toolRegistry,
    memoryBridge,
    enableLiveTools: false,
  });
  return { orch, store, modelRouter, toolRegistry, memoryBridge };
}

function defaultApproveCritic(text = "All findings verified.") {
  return JSON.stringify({
    approved: true,
    score: 0.91,
    issues: [],
    contradictions: [],
    revisionInstructions: "",
    summary: text,
  });
}

async function run() {
  console.log("\nJARVIS Multi-Agent Intelligence System — 15-Scenario Test Suite\n");

  // 1. Simple question bypasses multi-agent team
  await test("1. Simple question does not spawn multiple agents", async () => {
    const sel = selectAgentsForGoal("Hi Jarvis!");
    assert.strictEqual(sel.requiresMultiAgent, false);
    assert.strictEqual(sel.selectedPermanentIds.length, 0);

    const { orch } = makeFakeOrchestrator(async () => ({
      content: "Hello! How can I help?",
      provider: "gemini",
      model: "gemini-3.8-flash",
      usage: { promptTokens: 20, completionTokens: 6, totalTokens: 26 },
    }));
    const task = await orch.runTask({ uid: "u1", goal: "Hello" });
    assert.strictEqual(task.mode, "direct");
    assert.strictEqual(task.status, TASK_STATES.COMPLETED);
    assert.strictEqual(task.selectedAgents.length, 0);
  });

  // 2. Research task selects relevant team (skips coding)
  await test("2. Research task selects appropriate multi-agent team without coding", async () => {
    const sel = selectAgentsForGoal("Research international opportunities for Learning Allied");
    assert.strictEqual(sel.requiresMultiAgent, true);
    assert.ok(sel.selectedPermanentIds.includes("research"));
    assert.ok(sel.selectedPermanentIds.includes("web_intelligence"));
    assert.ok(sel.selectedPermanentIds.includes("analysis"));
    assert.ok(sel.selectedPermanentIds.includes("strategy"));
    assert.ok(sel.selectedPermanentIds.includes("data_intelligence"));
    assert.ok(sel.selectedPermanentIds.includes("critic"));
    assert.ok(!sel.selectedPermanentIds.includes("coding"), "Coding agent should not be selected for market research");
  });

  // 3. Coding task selects Coding, Analysis & Critic
  await test("3. Coding task selects Coding, Analysis, and Critic agents", async () => {
    const sel = selectAgentsForGoal("Find and fix a bug in my JavaScript API function");
    assert.strictEqual(sel.requiresMultiAgent, true);
    assert.ok(sel.selectedPermanentIds.includes("coding"));
    assert.ok(sel.selectedPermanentIds.includes("analysis"));
    assert.ok(sel.selectedPermanentIds.includes("critic"));
  });

  // 4. Parallel execution verification
  await test("4. Independent Stage 1 subtasks genuinely run in parallel", async () => {
    let activeNow = 0;
    let maxConcurrent = 0;
    const { orch } = makeFakeOrchestrator(async ({ apiRoute, json }) => {
      if (apiRoute.includes(":research") || apiRoute.includes(":web_intelligence") || apiRoute.includes(":data_intelligence")) {
        activeNow++;
        maxConcurrent = Math.max(maxConcurrent, activeNow);
        await new Promise((r) => setTimeout(r, 60));
        activeNow--;
      }
      return {
        content: json ? defaultApproveCritic() : "Structured findings produced.",
        provider: "gemini",
        model: "gemini-3.8-flash",
        usage: { promptTokens: 40, completionTokens: 20, totalTokens: 60 },
      };
    });
    const task = await orch.runTask({
      uid: "u_par",
      goal: "Research international opportunities for Learning Allied",
    });
    assert.ok(maxConcurrent >= 2, `Expected concurrent Stage 1 execution >= 2, got ${maxConcurrent}`);
    assert.strictEqual(task.status, TASK_STATES.COMPLETED);
  });

  // 5. Sequential dependency execution
  await test("5. Stage 2 Analysis waits until Stage 1 Research & Web finish", async () => {
    const events = [];
    const { orch } = makeFakeOrchestrator(async ({ apiRoute, json }) => {
      const tag = apiRoute.split(":").pop();
      events.push(`start:${tag}`);
      if (tag === "research" || tag === "web_intelligence") {
        await new Promise((r) => setTimeout(r, 40));
      }
      events.push(`end:${tag}`);
      return {
        content: json ? defaultApproveCritic() : `Output from ${tag}`,
        provider: "gemini",
        model: "gemini-3.8-flash",
        usage: { promptTokens: 30, completionTokens: 15, totalTokens: 45 },
      };
    });
    await orch.runTask({
      uid: "u_seq",
      goal: "Research international market trends and analyse opportunities",
    });
    const researchEnd = events.indexOf("end:research");
    const analysisStart = events.indexOf("start:analysis");
    const criticStart = events.indexOf("start:critic");
    assert.ok(researchEnd >= 0 && analysisStart > researchEnd, "Analysis must start after Research ends");
    assert.ok(criticStart > analysisStart, "Critic must start after Analysis starts");
  });

  // 6. Disagreement & Controlled Debate
  await test("6. Two agents disagreeing triggers controlled debate evaluation", async () => {
    let debateCalled = false;
    const { orch } = makeFakeOrchestrator(async ({ apiRoute, json }) => {
      if (apiRoute.includes(":critic")) {
        return {
          content: JSON.stringify({
            approved: true,
            score: 0.78,
            issues: [],
            contradictions: [
              { agents: ["research", "web_intelligence"], topic: "Market readiness", details: "Research says ready now; Web says regulation blocks launch." },
            ],
            revisionInstructions: "",
            summary: "Contradiction flagged for debate.",
          }),
          provider: "gemini",
          model: "gemini-4-hydrogen",
          usage: { promptTokens: 50, completionTokens: 40, totalTokens: 90 },
        };
      }
      if (apiRoute.includes(":debate")) {
        debateCalled = true;
        return {
          content: JSON.stringify({
            resolved: false,
            preferredAgent: null,
            reasoning: "Insufficient local regulatory proof to dismiss either position.",
            uncertaintyNote: "Launch timing depends on country-specific compliance.",
          }),
          provider: "gemini",
          model: "gemini-4-hydrogen",
          usage: { promptTokens: 50, completionTokens: 35, totalTokens: 85 },
        };
      }
      return {
        content: json ? defaultApproveCritic() : "Finding.",
        provider: "gemini",
        model: "gemini-3.8-flash",
        usage: { promptTokens: 30, completionTokens: 15, totalTokens: 45 },
      };
    });
    const task = await orch.runTask({
      uid: "u_deb",
      goal: "Research international market trends and analyse opportunities",
    });
    assert.strictEqual(debateCalled, true, "Debate adjudicator should have been invoked");
    assert.ok(task.debates.length >= 1);
    assert.ok(task.unresolvedUncertainty.length >= 1, "Unresolved debate must communicate uncertainty");
    assert.strictEqual(task.status, TASK_STATES.NEEDS_REVIEW);
  });

  // 7. Critic rejects weak output and triggers targeted revision
  await test("7. Critic rejecting output triggers targeted revision loop", async () => {
    let criticRound = 0;
    let codingRuns = 0;
    const { orch } = makeFakeOrchestrator(async ({ apiRoute }) => {
      if (apiRoute.includes(":coding")) {
        codingRuns++;
        return {
          content: codingRuns === 1 ? "Buggy fix v1" : "Verified fix v2 with edge-case guard",
          provider: "gemini",
          model: "gemini-4-hydrogen",
          usage: { promptTokens: 40, completionTokens: 20, totalTokens: 60 },
        };
      }
      if (apiRoute.includes(":critic")) {
        criticRound++;
        return {
          content:
            criticRound === 1
              ? JSON.stringify({
                  approved: false,
                  score: 0.42,
                  issues: [{ targetAgent: "coding", severity: "high", problem: "Missing null check", evidenceNeeded: "Guard clause" }],
                  contradictions: [],
                  revisionInstructions: "Add null check for empty input.",
                  summary: "Rejected v1 due to missing null check.",
                })
              : defaultApproveCritic("Approved v2 after revision."),
          provider: "gemini",
          model: "gemini-4-hydrogen",
          usage: { promptTokens: 45, completionTokens: 35, totalTokens: 80 },
        };
      }
      return {
        content: "Analysis & synthesis complete.",
        provider: "gemini",
        model: "gemini-3.8-flash",
        usage: { promptTokens: 30, completionTokens: 15, totalTokens: 45 },
      };
    });
    const task = await orch.runTask({
      uid: "u_rev",
      goal: "Find and fix a bug in my JavaScript function",
    });
    assert.strictEqual(criticRound, 2, "Critic should re-verify after revision");
    assert.strictEqual(codingRuns, 2, "Coding agent should have run a revision attempt");
    assert.strictEqual(task.verification.approved, true);
    assert.strictEqual(task.status, TASK_STATES.COMPLETED);
  });

  // 8. Agent failure & retry handling
  await test("8. Agent failure retries and degrades gracefully without crashing", async () => {
    let webAttempts = 0;
    const { orch } = makeFakeOrchestrator(async ({ apiRoute, json }) => {
      if (apiRoute.includes(":web_intelligence")) {
        webAttempts++;
        throw new Error("Simulated transient network error");
      }
      return {
        content: json ? defaultApproveCritic() : "Completed other specialist work.",
        provider: "gemini",
        model: "gemini-3.8-flash",
        usage: { promptTokens: 25, completionTokens: 12, totalTokens: 37 },
      };
    });
    const task = await orch.runTask({
      uid: "u_fail",
      goal: "Research international market trends and analyse opportunities",
      maxRetries: 1,
    });
    assert.ok(webAttempts >= 2, "Failed agent should be retried");
    assert.ok(task.errors.length >= 1);
    assert.strictEqual(task.status, TASK_STATES.NEEDS_REVIEW);
  });

  // 9. Provider failure and automatic fallback (Gemini -> Groq)
  await test("9. Provider failure triggers automatic Gemini -> Groq fallback", async () => {
    const calledProviders = [];
    const router = new ModelRouter({
      completeFn: async ({ skipGemini }) => {
        if (!skipGemini) {
          calledProviders.push("gemini");
          throw Object.assign(new Error("Gemini 429 rate limited"), { statusCode: 429 });
        }
        calledProviders.push("groq");
        return {
          content: "Groq fallback response",
          provider: "groq",
          model: "openai/gpt-oss-120b",
          usage: { promptTokens: 20, completionTokens: 10, totalTokens: 30 },
        };
      },
    });
    const res = await router.route({
      messages: [{ role: "user", content: "Hello" }],
      maxRetries: 0,
    });
    assert.strictEqual(res.provider, "groq");
    assert.strictEqual(res.fallbackUsed, true);
    assert.ok(calledProviders.includes("gemini") && calledProviders.includes("groq"));
  });

  // 10. Task cancellation
  await test("10. Task cancellation aborts running work and marks task CANCELLED", async () => {
    const { orch } = makeFakeOrchestrator(async ({ apiRoute, json }) => {
      if (apiRoute.includes(":research")) {
        await new Promise((r) => setTimeout(r, 120));
      }
      return {
        content: json ? defaultApproveCritic() : "Work.",
        provider: "gemini",
        model: "gemini-3.8-flash",
        usage: { promptTokens: 20, completionTokens: 10, totalTokens: 30 },
      };
    });
    const promise = orch.runTask({
      uid: "u_cancel",
      goal: "Research international opportunities for Learning Allied",
    });
    await new Promise((r) => setTimeout(r, 25));
    const activeIds = [...orch.activeControllers.keys()];
    assert.ok(activeIds.length >= 1, "Expected active controller to cancel");
    await orch.cancelTask("u_cancel", activeIds[0]);
    const result = await promise;
    assert.strictEqual(result.status, TASK_STATES.CANCELLED);
  });

  // 11. Temporary agent recruitment
  await test("11. Recruitment Engine creates bounded temporary specialist agents", async () => {
    const sel = selectAgentsForGoal(
      "Research GDPR privacy compliance and pricing unit economics for international curriculum launch",
      { taskId: "mtask_test11", allowTemporary: true }
    );
    assert.ok(sel.recruitedTemporaryAgents.length >= 1 && sel.recruitedTemporaryAgents.length <= 2);
    for (const temp of sel.recruitedTemporaryAgents) {
      assert.strictEqual(temp.kind, "temporary");
      assert.strictEqual(temp.maxRuns, 2);
      assert.ok(Array.isArray(temp.allowedTools) && temp.allowedTools.length > 0);
    }
  });

  // 12. Memory retrieval & fact/suggestion separation + dedup
  await test("12. Memory bridge retrieves shared memory and separates unverified suggestions", async () => {
    const bridge = new MemoryBridge({
      sharedMemoryAdapter: {
        getRelevantMemoriesForJarvis: async () => ({
          memoryEnabled: true,
          memories: [
            { id: "1", text: "User prefers concise summaries.", verified: true, source: "user_explicit", confidence: 0.95 },
            { id: "2", text: "User prefers concise summaries.", verified: true, source: "dup", confidence: 0.9 },
          ],
        }),
      },
    });
    const shared = await bridge.retrieveSharedMemory("u_mem", "summaries");
    assert.strictEqual(shared.memories.length, 1, "Duplicate memories must be deduplicated");

    bridge.recordTaskMemory("t1", "u_mem", { kind: "fact", text: "Unverified claim", sourceAgent: "research", verified: false });
    const tm = bridge.getTaskMemory("t1", "u_mem");
    assert.strictEqual(tm.facts.length, 0, "Unverified agent output must NOT be stored as fact");
    assert.strictEqual(tm.suggestions.length, 1);
    const otherUserTm = bridge.getTaskMemory("t1", "u_other");
    assert.strictEqual(otherUserTm.suggestions.length, 0, "Cross-user task memory must remain isolated");
  });

  // 13. Permission rejection & approval gating
  await test("13. ToolRegistry rejects unauthorized tools and gates approval-required actions", async () => {
    const registry = new ToolRegistry();
    const denied = await registry.execute({
      agent: PERMANENT_AGENTS.writing,
      toolName: "analyze_code",
      args: { code: "const x = 1;" },
      uid: "u_perm",
      taskId: "t_perm",
    });
    assert.strictEqual(denied.ok, false);
    assert.strictEqual(denied.code, "PERMISSION_DENIED");

    const gated = await registry.execute({
      agent: { ...PERMANENT_AGENTS.writing, allowedTools: ["send_email"] },
      toolName: "send_email",
      args: { to: "a@b.com" },
      uid: "u_perm",
      taskId: "t_perm",
    });
    assert.strictEqual(gated.ok, false);
    assert.strictEqual(gated.code, "APPROVAL_REQUIRED");
    assert.strictEqual(gated.requiresApproval, true);
  });

  // 14. API budget exhaustion
  await test("14. ModelRouter stops execution when token budget is exhausted", async () => {
    const router = new ModelRouter({
      completeFn: async () => ({
        content: "ok",
        provider: "gemini",
        model: "gemini-3.8-flash",
        usage: { promptTokens: 500, completionTokens: 500, totalTokens: 1000 },
      }),
    });
    const budget = { maxTokens: 100, usedTokens: 100, maxCostUsd: 1, usedCostUsd: 0 };
    await assert.rejects(
      () => router.route({ messages: [{ role: "user", content: "test" }], budget }),
      (err) => err.code === "BUDGET_EXHAUSTED"
    );
  });

  // 15. Multiple concurrent tasks remain strictly isolated
  await test("15. Multiple concurrent tasks execute cleanly with isolated workspaces", async () => {
    const { orch } = makeFakeOrchestrator(async ({ messages, json }) => {
      const userText = messages[messages.length - 1]?.content || "";
      const tag = userText.includes("ALPHA_TASK") ? "ALPHA" : "BETA";
      return {
        content: json ? defaultApproveCritic(`Verified ${tag}`) : `Result for ${tag}`,
        provider: "gemini",
        model: "gemini-3.8-flash",
        usage: { promptTokens: 20, completionTokens: 10, totalTokens: 30 },
      };
    });
    const [t1, t2] = await Promise.all([
      orch.runTask({ uid: "u_conc1", goal: "Analyse ALPHA_TASK market strategy and data" }),
      orch.runTask({ uid: "u_conc2", goal: "Analyse BETA_TASK market strategy and data" }),
    ]);
    assert.notStrictEqual(t1.id, t2.id);
    assert.strictEqual(t1.status, TASK_STATES.COMPLETED);
    assert.strictEqual(t2.status, TASK_STATES.COMPLETED);
    assert.ok(t1.finalResponse.includes("ALPHA") && !t1.finalResponse.includes("BETA"));
    assert.ok(t2.finalResponse.includes("BETA") && !t2.finalResponse.includes("ALPHA"));

    // Verify all 8 permanent agents exist
    assert.strictEqual(listPermanentAgents().length, 8);
  });

  // Bonus: Workspace access scoping & comms loop/dedup guard
  await test("Bonus: Message bus deduplicates and enforces pair limits", async () => {
    const ws = new SharedWorkspace({ taskId: "tws", uid: "u1", goal: "test", assignedAgentIds: ["research", "analysis"] });
    const bus = new AgentMessageBus(ws, { maxPerPair: 2 });
    const m1 = bus.send({ senderAgent: "research", receiverAgent: "analysis", messageType: MESSAGE_TYPES.RESULT, content: "Same message" });
    const mDup = bus.send({ senderAgent: "research", receiverAgent: "analysis", messageType: MESSAGE_TYPES.RESULT, content: "Same message" });
    const m2 = bus.send({ senderAgent: "analysis", receiverAgent: "research", messageType: MESSAGE_TYPES.QUESTION, content: "Follow up" });
    const mOver = bus.send({ senderAgent: "research", receiverAgent: "analysis", messageType: MESSAGE_TYPES.INFORMATION, content: "Third message" });
    assert.strictEqual(m1.delivered, true);
    assert.strictEqual(mDup.delivered, false);
    assert.strictEqual(m2.delivered, true);
    assert.strictEqual(mOver.delivered, false);
    assert.throws(() => ws.assertAccess("u1", "coding"), /not assigned/);
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
