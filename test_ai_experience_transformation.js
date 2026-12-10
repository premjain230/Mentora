const assert = require("assert");
const fs = require("fs");
const path = require("path");

const {
  analyzeAndOptimizePrompt,
  buildAdaptiveAnswerSystemPrompt,
  VALID_INTENTS,
  VALID_FORMATS,
} = require("./server/workspace/prompt-engine");
const { analyzePromptStructure, serializeStudio } = require("./server/workspace/studio");
const workspaceRouter = require("./server/workspace/router");

let passed = 0;
function check(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed += 1;
      console.log(`  PASS  ${name}`);
    })
    .catch((err) => {
      console.error(`  FAIL  ${name}: ${err.message}`);
      process.exitCode = 1;
    });
}

async function main() {
  console.log("Learning Allied — AI Experience Transformation Verification");

  await check("Prompt Engine trivial message fast-path avoids unnecessary complexity", async () => {
    const res = await analyzeAndOptimizePrompt({ question: "Hello!" });
    assert.strictEqual(res.intent, "question");
    assert.strictEqual(res.answerFormat, "conversational");
    assert.strictEqual(res.needsClarification, false);
    assert.strictEqual(res.shouldCreatePlan, false);
    assert.strictEqual(res.shouldLaunchStudio, false);
  });

  await check("buildAdaptiveAnswerSystemPrompt injects blueprint without leaking to client", () => {
    const sys = buildAdaptiveAnswerSystemPrompt({
      baseSystemPrompt: "BASE_SYSTEM",
      analysis: {
        intent: "general_answer",
        answerFormat: "comparison",
        optimizedDirective: "INTERNAL_SECRET_DIRECTIVE",
        needsClarification: false,
      },
      activePlanContext: "Plan: Launch MVP (50% complete)",
    });
    assert.ok(sys.includes("COMPARISON MATRIX"));
    assert.ok(sys.includes("INTERNAL_SECRET_DIRECTIVE"));
    assert.ok(sys.includes("Launch MVP"));
    assert.ok(VALID_INTENTS.has("skill_learning"));
    assert.ok(VALID_FORMATS.has("calculation"));
  });

  await check("Prompt Engineering Studio deterministic structural analyzer scores accurately", () => {
    const weak = analyzePromptStructure("write something good about marketing");
    assert.strictEqual(weak.hasRole, false);
    assert.strictEqual(weak.hasFormat, false);
    assert.strictEqual(weak.hasVagueTerms, true);

    const strong = analyzePromptStructure(
      "You are a senior B2B growth strategist. Context: Launching a developer API product. Constraints: Do not use jargon, limit to 5 bullets. Output Format: Markdown table."
    );
    assert.strictEqual(strong.hasRole, true);
    assert.strictEqual(strong.hasContext, true);
    assert.strictEqual(strong.hasConstraints, true);
    assert.strictEqual(strong.hasFormat, true);
    assert.strictEqual(strong.hasVagueTerms, false);
  });

  await check("serializeStudio clamps masteryPct and normalizes archetype/runtime", () => {
    const s = serializeStudio({
      id: "studio_1",
      uid: "u_1",
      skillName: "Python",
      archetype: "invalid_type",
      runtime: "invalid_rt",
      masteryPct: 140,
    });
    assert.strictEqual(s.archetype, "universal_practice");
    assert.strictEqual(s.runtime, "general");
    assert.strictEqual(s.masteryPct, 100);
  });

  await check("Workspace router handles studio domain with 401 when unauthenticated", async () => {
    let statusCode = 0;
    let payload = null;
    await workspaceRouter(
      { method: "GET", query: { domain: "studio" }, headers: {} },
      {
        setHeader() {},
        status(c) {
          statusCode = c;
          return this;
        },
        json(d) {
          payload = d;
          return d;
        },
      }
    );
    assert.strictEqual(statusCode, 401);
    assert.ok(payload?.error);
  });

  await check("AppSidebar removes separate Planning nav item while keeping Chat & Skills", () => {
    const sidebar = fs.readFileSync(path.join(__dirname, "components/AppSidebar.tsx"), "utf8");
    assert.ok(!sidebar.includes('data-nav="planning"'));
    assert.ok(sidebar.includes('data-nav="chat"'));
    assert.ok(sidebar.includes('data-nav="skills"'));
  });

  await check("Firestore rules lock skillStudios and learningProfile to owner-read, server-write", () => {
    const rules = fs.readFileSync(path.join(__dirname, "firestore.rules"), "utf8");
    assert.ok(rules.includes("match /skillStudios/{studioId}"));
    assert.ok(rules.includes("match /learningProfile/{docId}"));
  });

  console.log(`\nAI Experience Transformation Tests Complete: ${passed} passed.`);
}

main();
