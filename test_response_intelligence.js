"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  PRODUCTS,
  planResponse,
  buildSharedResponseSystemGuide,
  buildMultiAgentSynthesisPrompt,
  evaluateResponseQuality,
  stabilizeStreamingMarkdown,
} = require("./server/response-intelligence");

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
  console.log("\nShared AI Response Intelligence Engine — Test Suite\n");

  await test("1. Simple conversational queries stay concise with no forced headings or tables", () => {
    const plan = planResponse({ message: "Hey Jarvis!", product: PRODUCTS.JARVIS });
    assert.strictEqual(plan.format, "conversational");
    assert.strictEqual(plan.depth, "concise");
    assert.strictEqual(plan.allowHeadings, false);
    assert.strictEqual(plan.allowTables, false);
  });

  await test("2. Adaptive format detection covers comparison, coding, strategy, research, roadmap", () => {
    assert.strictEqual(planResponse({ message: "Compare Next.js vs Remix for SaaS" }).format, "comparison");
    assert.strictEqual(planResponse({ message: "Fix this bug in my TypeScript function" }).format, "coding");
    assert.strictEqual(planResponse({ message: "Build a go-to-market strategy for Learning Allied" }).format, "business");
    assert.strictEqual(planResponse({ message: "Latest trends in EdTech", hasSources: true }).format, "research");
    assert.strictEqual(planResponse({ message: "Give me a 90-day roadmap for JEE prep" }).format, "roadmap");
  });

  await test("3. Product voices differ cleanly while sharing identical quality standards", () => {
    const jGuide = buildSharedResponseSystemGuide({ product: PRODUCTS.JARVIS });
    const cGuide = buildSharedResponseSystemGuide({ product: PRODUCTS.CHAT });
    assert.ok(jGuide.includes("PRODUCT VOICE (JARVIS)"));
    assert.ok(cGuide.includes("PRODUCT VOICE (LEARNING ALLIED CHAT)"));
    assert.ok(jGuide.includes("RESPONSE QUALITY STANDARDS:"));
    assert.ok(cGuide.includes("RESPONSE QUALITY STANDARDS:"));
  });

  await test("4. Multi-agent synthesis prompt excludes raw dumps and includes uncertainty", () => {
    const out = buildMultiAgentSynthesisPrompt({
      goal: "Research international expansion",
      specialistOutputs: "Research: 3 markets\nStrategy: start with UK",
      verification: { approved: false, summary: "Missing pricing data." },
      uncertainties: ["Local regulatory approval timeline unknown."],
    });
    assert.ok(out.system.includes("DO NOT DUMP") || out.system.includes("never dump raw agent logs"));
    assert.ok(out.user.includes("Missing pricing data."));
    assert.ok(out.user.includes("Local regulatory approval timeline unknown."));
  });

  await test("5. Response quality evaluator detects filler, unclosed fences, and unverified mutations", () => {
    const bad = evaluateResponseQuality({
      response: "Sure! I have created your plan.\n```js\nconst x = 1;",
      plan: planResponse({ message: "hi" }),
      executedTools: [],
    });
    assert.strictEqual(bad.pass, false);
    assert.ok(bad.flags.includes("filler_opening"));
    assert.ok(bad.flags.includes("unclosed_code_fence"));
    assert.ok(bad.flags.includes("unverified_action_claim"));
    assert.strictEqual(bad.verifiedByCritic, false);

    const good = evaluateResponseQuality({
      response: "Here is the comparison.\n\n| Option | Pros |\n| --- | --- |\n| A | Fast |",
      plan: planResponse({ message: "Compare A vs B" }),
      isMultiAgent: true,
      verification: { approved: true, summary: "Verified" },
    });
    assert.strictEqual(good.pass, true);
    assert.strictEqual(good.verifiedByCritic, true);
  });

  await test("6. Streaming Markdown stabilizer closes unclosed code fences cleanly", () => {
    const partial = "Example:\n```python\ndef hello():\n  print('hi')";
    const fixed = stabilizeStreamingMarkdown(partial);
    assert.strictEqual((fixed.match(/```/g) || []).length, 2);
    const complete = "Example:\n```python\nx = 1\n```";
    assert.strictEqual(stabilizeStreamingMarkdown(complete), complete);
  });

  await test("7. Both Jarvis and Normal Chat integrate the shared engine", () => {
    const jarvisSrc = fs.readFileSync(path.join(__dirname, "server/jarvis/orchestrator.js"), "utf8");
    const maSrc = fs.readFileSync(path.join(__dirname, "server/jarvis/multi-agent/orchestrator.js"), "utf8");
    const chatSrc = fs.readFileSync(path.join(__dirname, "server/workspace/prompt-engine.js"), "utf8");
    const mdSrc = fs.readFileSync(path.join(__dirname, "components/workspace/MarkdownView.tsx"), "utf8");
    assert.ok(jarvisSrc.includes("response-intelligence"));
    assert.ok(maSrc.includes("buildMultiAgentSynthesisPrompt"));
    assert.ok(chatSrc.includes("response-intelligence"));
    assert.ok(mdSrc.includes("stabilized"));
  });

  console.log(`\nResponse Intelligence Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
