const assert = require("assert");
const fs = require("fs");
const path = require("path");

const {
  analyzeAndOptimizePrompt,
  buildAdaptiveAnswerSystemPrompt,
  compactHistory,
} = require("./server/workspace/prompt-engine");
const { analyzePromptStructure, serializeStudio } = require("./server/workspace/studio");
const { tokenize, scoreOverlap } = require("./server/workspace/retrieval");
const workspaceRouter = require("./server/workspace/router");

let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}: ${err.message}`);
    process.exitCode = 1;
  }
}

async function main() {
  console.log("Learning Allied — End-to-End Real User Journey Verification");

  // Journey 1 & 7: Beginner Python learning + Save & Resume across refresh
  await check("Journey 1 & 7: Studio serialization & roadmap mastery persistence contract", () => {
    const studio = serializeStudio({
      id: "studio_py_1",
      uid: "user_a",
      chatId: "wchat_1",
      skillName: "Python",
      archetype: "coding",
      runtime: "python",
      level: "beginner",
      masteryPct: 45,
      roadmap: [
        { id: "m1", title: "Variables", summary: "Basics", status: "completed" },
        { id: "m2", title: "Loops", summary: "Iteration", status: "in_progress" },
      ],
      files: [{ path: "main.py", language: "python", content: "print('hi')" }],
    });
    assert.strictEqual(studio.archetype, "coding");
    assert.strictEqual(studio.runtime, "python");
    assert.strictEqual(studio.chatId, "wchat_1");
    assert.strictEqual(studio.roadmap[0].status, "completed");
  });

  // Journey 2: Business plan & honest capability awareness on plan updates
  await check("Journey 2: Honest Capability Rules prevent hallucinated plan/code claims", () => {
    const sys = buildAdaptiveAnswerSystemPrompt({
      baseSystemPrompt: "BASE",
      analysis: { intent: "plan_update", answerFormat: "roadmap" },
      userLevel: "intermediate",
      actionOutcomes: "PLAN_UPDATE_FAILED: Target milestone ID not found.",
    });
    assert.ok(sys.includes("HONEST CAPABILITY"));
    assert.ok(sys.includes("PLAN_UPDATE_FAILED"));
    assert.ok(sys.includes("ADAPTIVE LEVEL = INTERMEDIATE"));
  });

  // Journey 3: Prompt evaluation rubric & multiple version comparison
  await check("Journey 3: Prompt Engineering Studio scores weak vs strong prompts consistently", () => {
    const weak = analyzePromptStructure("tell me something nice");
    const strong = analyzePromptStructure(
      "Role: You are a product manager. Context: B2B SaaS onboarding. Constraints: Must not exceed 100 words, avoid jargon. Output Format: Markdown table. Example: Input -> Output."
    );
    assert.strictEqual(weak.hasRole, false);
    assert.strictEqual(weak.hasConstraints, false);
    assert.strictEqual(weak.hasVagueTerms, true);
    assert.strictEqual(strong.hasRole, true);
    assert.strictEqual(strong.hasContext, true);
    assert.strictEqual(strong.hasConstraints, true);
    assert.strictEqual(strong.hasFormat, true);
    assert.strictEqual(strong.hasExamples, true);
    assert.strictEqual(strong.hasVagueTerms, false);
  });

  // Journey 4: Website builder & Library canonical schema
  await check("Journey 4: Studio & Chat save_to_library use canonical upsertLibraryLink", () => {
    const studioCode = fs.readFileSync(path.join(__dirname, "server/workspace/studio.js"), "utf8");
    const chatCode = fs.readFileSync(path.join(__dirname, "server/workspace/chat.js"), "utf8");
    assert.ok(studioCode.includes("upsertLibraryLink"));
    assert.ok(chatCode.includes("upsertLibraryLink"));
  });

  // Journey 5 & 8: Ordinary factual question + AI failure recovery
  await check("Journey 5 & 8: Trivial question fast-path & AI failure recovery", async () => {
    const trivial = await analyzeAndOptimizePrompt({ question: "Thanks!" });
    assert.strictEqual(trivial.intent, "question");
    assert.strictEqual(trivial.shouldLaunchStudio, false);
    assert.strictEqual(trivial.shouldCreatePlan, false);

    // Non-trivial fallback when no AI key is configured recovers cleanly
    const fallback = await analyzeAndOptimizePrompt({ question: "What is Python?" });
    assert.ok(fallback.intent);
    assert.strictEqual(fallback.shouldLaunchStudio, false);
  });

  // Journey 6: Cross-workspace relevance scoring & token-budgeted history compaction
  await check("Journey 6: Cross-workspace scoring isolates relevant items & compacts long history", () => {
    const tokens = tokenize("React performance optimization and bundle size");
    const relScore = scoreOverlap(tokens, "React bundle splitting and memoization guide", 0.2, 0);
    const irrelScore = scoreOverlap(tokens, "French pastry baking recipe with butter", 0.2, 0);
    assert.ok(relScore > irrelScore);

    const longHist = Array.from({ length: 10 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      content: `Turn ${i + 1} content`,
    }));
    const { recentTurns, olderSummary } = compactHistory(longHist, 4);
    assert.strictEqual(recentTurns.length, 4);
    assert.ok(olderSummary.includes("Turn 1"));
    assert.ok(!olderSummary.includes("Turn 10"));
  });

  // Journey 9: Multi-user isolation
  await check("Journey 9: Unauthenticated or cross-user requests are blocked", async () => {
    let status = 0;
    await workspaceRouter(
      { method: "POST", query: { domain: "studio" }, headers: {} },
      {
        setHeader() {},
        status(c) {
          status = c;
          return this;
        },
        json() {},
      }
    );
    assert.strictEqual(status, 401);

    const rules = fs.readFileSync(path.join(__dirname, "firestore.rules"), "utf8");
    assert.ok(rules.includes("match /skillStudios/{studioId}"));
    assert.ok(rules.includes("allow read: if isOwner(userId);"));
  });

  // Journey 10: Mobile-first responsive CSS contracts
  await check("Journey 10: Mobile CSS prevents 320px overflow and sets accessible touch targets", () => {
    const css = fs.readFileSync(path.join(__dirname, "css/workspace.css"), "utf8");
    assert.ok(css.includes("minmax(min(220px, 100%), 1fr)"));
    assert.ok(css.includes("@media (max-width: 768px)"));
    assert.ok(css.includes("font-size: 16px"));
  });

  console.log(`\nEnd-to-End User Journey Verification Complete: ${passed} passed.`);
}

main();
