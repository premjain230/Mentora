// test_ai_research_entity_reasoning.js
// Comprehensive verification suite for Learning Allied AI:
// - Permanent organization knowledge & entity disambiguation
// - Search query generation, entity resolution & lookalike filtering
// - Unavailable/403 URL handling & anti-hallucination fencing
// - Intent classification, multi-turn context, reasoning/financial/tech guardrails
// - Gemini primary model & 404 recovery without unnecessary Groq fallback

const assert = require("assert");
const http = require("http");

async function runSuite() {
  console.log("============================================================");
  console.log("Learning Allied — AI Research, Entity & Reasoning Test Suite");
  console.log("============================================================\n");

  let passed = 0;
  async function test(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`  ✓ ${name}`);
    } catch (err) {
      console.error(`  ✗ ${name}`);
      throw err;
    }
  }

  const {
    ORGANIZATION_PROFILE,
    isOrganizationRelevant,
    getOrganizationContextForQuery,
  } = require("./server/_org-knowledge");
  const { cleanSearchQuery, clearSearchCache } = require("./server/_web-providers");
  const {
    decideSearchStrategy,
    extractEntityTarget,
    buildEntityAwareQueries,
    scoreEntityMatch,
    runWebResearch,
  } = require("./server/_web-research");
  const {
    analyzeAndOptimizePrompt,
    buildAdaptiveAnswerSystemPrompt,
  } = require("./server/workspace/prompt-engine");
  const { GENERAL_CHAT_SYSTEM_PROMPT } = require("./server/workspace/ai-service");
  const {
    GEMINI_DEFAULT_MODEL,
    GEMINI_FALLBACK_MODELS,
    aiComplete,
  } = require("./server/_ai");

  // ── 1. Organization Knowledge Source ──────────────────────────────────────
  console.log("[1] Testing Permanent Organization Knowledge Source...");
  await test("Organization profile contains verified founder, domains, and architecture", () => {
    assert.strictEqual(ORGANIZATION_PROFILE.name, "Learning Allied");
    assert.strictEqual(ORGANIZATION_PROFILE.founder, "Prem Jain");
    assert.ok(ORGANIZATION_PROFILE.officialDomains.includes("learningallied.world"));
    assert.ok(ORGANIZATION_PROFILE.officialDomains.includes("study.learningallied.world"));
    assert.ok(ORGANIZATION_PROFILE.architecture.web.includes("Next.js"));
    assert.ok(ORGANIZATION_PROFILE.architecture.mobile.includes("Flutter"));
  });

  await test("Organization context triggers for org/founder/domain/startup queries, not unrelated math", () => {
    assert.strictEqual(isOrganizationRelevant("who is founder of learningallied"), true);
    assert.strictEqual(isOrganizationRelevant("learningallied.world"), true);
    assert.strictEqual(isOrganizationRelevant("make a plan for my startup of study tool, for india"), true);
    assert.strictEqual(
      isOrganizationRelevant("we will target everyone", [
        { role: "user", content: "make a plan for my startup of study tool, for india" },
      ]),
      true
    );
    assert.strictEqual(isOrganizationRelevant("what is 2 + 2?"), false);
    assert.strictEqual(isOrganizationRelevant("help me learn photosynthesis"), false);

    const ctx = getOrganizationContextForQuery("who is founder of learningallied");
    assert.ok(ctx.includes("Prem Jain"));
    assert.ok(ctx.includes("learningallied.world"));
    assert.ok(ctx.includes("Learning Ally (learningally.org)"));
  });

  // ── 2. Search Query Generation & Varied Phrasings ─────────────────────────
  console.log("\n[2] Testing Search Query Cleaning & Entity-Aware Query Generation...");
  await test("cleanSearchQuery strips conversational internet-search prefixes", () => {
    assert.strictEqual(
      cleanSearchQuery("do internet search to find founder of learningallied"),
      "founder of learningallied"
    );
    assert.strictEqual(
      cleanSearchQuery("can u do an online search for who founded learningallied.world?"),
      "who founded learningallied.world?"
    );
    assert.strictEqual(
      cleanSearchQuery("please check online about learningallied.world"),
      "learningallied.world"
    );
  });

  await test("extractEntityTarget & buildEntityAwareQueries work across varied phrasings", () => {
    const t1 = extractEntityTarget("do internet search to find founder of learningallied");
    assert.strictEqual(t1.entityName, "learningallied");
    assert.strictEqual(t1.roleQuery, "founder");

    const q1 = buildEntityAwareQueries("do internet search to find founder of learningallied");
    assert.ok(q1.some((q) => q.includes('"learningallied" founder')));

    const t2 = extractEntityTarget("who founded learningallied.world?");
    assert.strictEqual(t2.domain, "learningallied.world");
    const q2 = buildEntityAwareQueries("who founded learningallied.world?");
    assert.ok(q2.some((q) => q.includes('"learningallied.world"')));
    assert.ok(q2.some((q) => q.includes("site:learningallied.world")));

    const t3 = extractEntityTarget("look up CEO of Stripe");
    assert.strictEqual(t3.entityName, "stripe");
    assert.strictEqual(t3.roleQuery, "ceo");
  });

  // ── 3. Entity Resolution & Lookalike Disambiguation ───────────────────────
  console.log("\n[3] Testing Entity Resolution & Lookalike Mismatch Detection...");
  await test("scoreEntityMatch distinguishes exact entity/domain from lookalikes", () => {
    const target = extractEntityTarget("founder of learningallied");
    const exact = scoreEntityMatch(
      {
        title: "About Learning Allied",
        url: "https://learningallied.world/about",
        snippet: "Learning Allied was founded by Prem Jain.",
      },
      target
    );
    assert.strictEqual(exact.entityMatch, "exact_entity");
    assert.ok(exact.relevanceDelta > 0);

    const lookalike1 = scoreEntityMatch(
      {
        title: "About Learning Ally",
        url: "https://learningally.org/About-Us",
        snippet: "Learning Ally was founded by Anne T. MacDonald.",
      },
      target
    );
    assert.strictEqual(lookalike1.entityMatch, "lookalike_mismatch");
    assert.ok(lookalike1.relevanceDelta < 0);

    const lookalike2 = scoreEntityMatch(
      {
        title: "Home | Learning Alliances",
        url: "https://www.learningalliances.com/",
        snippet: "Learning Alliances education services.",
      },
      target
    );
    assert.strictEqual(lookalike2.entityMatch, "lookalike_mismatch");
  });

  // ── 4. Conflicting Search Results, 403/Unavailable URLs & Search Failures ─
  console.log("\n[4] Testing Conflicting Results, 403 URLs & Search Failure Visibility...");
  await test("runWebResearch filters lookalikes when exact match exists and warns when only lookalikes exist", async () => {
    clearSearchCache();
    const realFetch = global.fetch;
    try {
      // Case A: Exact match + lookalike -> lookalike filtered out
      global.fetch = async (url) => {
        const u = String(url);
        if (u.includes("api.duckduckgo.com")) {
          return new Response(
            JSON.stringify({
              Heading: "Learning Allied",
              Abstract: "Learning Allied (learningallied.world) is an AI study platform founded by Prem Jain.",
              AbstractURL: "https://learningallied.world/about",
              RelatedTopics: [
                {
                  Text: "Learning Ally is a nonprofit founded by Anne T. MacDonald.",
                  FirstURL: "https://learningally.org/about",
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (u.includes("learningallied.world")) {
          return new Response(
            "<html><head><title>About Learning Allied</title></head><body><main>Learning Allied was founded by Prem Jain.</main></body></html>",
            { status: 200, headers: { "Content-Type": "text/html" } }
          );
        }
        return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
      };

      const resA = await runWebResearch({
        question: "do internet search to find founder of learningallied",
        strategy: "web_search",
        skipDnsLookup: true,
        readPages: true,
      });
      assert.ok(resA.sources.some((s) => s.url.includes("learningallied.world")));
      assert.ok(!resA.sources.some((s) => s.url.includes("learningally.org")), "Lookalike should be filtered out");
      assert.ok(resA.contextBlock.includes("status=FULL_PAGE_VERIFIED"));

      // Case B: 403 on learningallied.world + only lookalike search results -> explicit warnings
      clearSearchCache();
      global.fetch = async (url) => {
        const u = String(url);
        if (u.startsWith("https://learningallied.world")) {
          return new Response("Forbidden", { status: 403 });
        }
        if (u.includes("api.duckduckgo.com")) {
          return new Response(
            JSON.stringify({
              Heading: "Learning Ally",
              Abstract: "Learning Ally is a nonprofit.",
              AbstractURL: "https://learningally.org/about",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
      };

      const decision = decideSearchStrategy({ question: "learningallied.world" });
      assert.strictEqual(decision.strategy, "url_and_search");

      const resB = await runWebResearch({
        question: "learningallied.world",
        strategy: decision.strategy,
        urls: decision.urls,
        skipDnsLookup: true,
        readPages: true,
      });
      assert.ok(resB.failedUrls.some((f) => f.url.includes("learningallied.world")));
      assert.ok(resB.contextBlock.includes("UNAVAILABLE OR RESTRICTED URLS"));
      assert.ok(resB.contextBlock.includes("do NOT invent WHOIS, LinkedIn, or registry data"));
      assert.ok(resB.contextBlock.includes("ENTITY DISAMBIGUATION WARNING"));
    } finally {
      global.fetch = realFetch;
    }
  });

  // ── 5. Prompt Engine, Reasoning, Financial & Technical Guardrails ─────────
  console.log("\n[5] Testing Prompt Engine, Reasoning, Financial & Technical Guardrails...");
  await test("buildAdaptiveAnswerSystemPrompt injects org knowledge and reasoning/financial/tech guardrails", () => {
    const orgContext = getOrganizationContextForQuery("make a plan for my startup of study tool, for india");
    const sys = buildAdaptiveAnswerSystemPrompt({
      baseSystemPrompt: GENERAL_CHAT_SYSTEM_PROMPT,
      analysis: {
        intent: "planning",
        answerFormat: "roadmap",
        needsClarification: false,
        optimizedDirective: "Challenge broad targeting and zero-budget contradictions.",
      },
      orgContext,
      webContext: "[Source W1 | status=SNIPPET_ONLY_UNFETCHED]",
    });

    assert.ok(sys.includes("CHALLENGE WEAK ASSUMPTIONS"));
    assert.ok(sys.includes("FINANCIAL ACCURACY"));
    assert.ok(sys.includes("TECHNICAL CONTEXT AWARENESS"));
    assert.ok(sys.includes("Prem Jain"));
    assert.ok(sys.includes("NEVER invent WHOIS"));
  });

  await test("analyzeAndOptimizePrompt passes live web & org flags and avoids stalling learning requests", async () => {
    const realFetch = global.fetch;
    let capturedAnalyzerUserPrompt = "";
    try {
      process.env.GEMINI_API_KEY = "test-gemini-key";
      global.fetch = async (url, opts) => {
        const body = JSON.parse(opts.body);
        capturedAnalyzerUserPrompt = body.contents?.[0]?.parts?.[0]?.text || "";
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        intent: "learning",
                        confidence: 0.9,
                        answerFormat: "tutorial",
                        needsClarification: false,
                        clarifyingQuestions: [],
                        shouldCreatePlan: false,
                        planBrief: null,
                        shouldLaunchStudio: false,
                        studioBrief: null,
                        understoodGoal: "Start learning math with an immediate beginner foundation.",
                        strategySummary: ["Provide an immediate first step and quick diagnostic."],
                        optimizedDirective: "Start teaching immediately with a clear foundation.",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      };

      const analysis = await analyzeAndOptimizePrompt({
        question: "ok help me learn math",
        searchStrategy: "direct",
        webSourceCount: 0,
        hasOrgContext: false,
      });
      assert.strictEqual(analysis.needsClarification, false);
      assert.ok(capturedAnalyzerUserPrompt.includes("Web Search Active: false"));

      const searchAnalysis = await analyzeAndOptimizePrompt({
        question: "do internet search to find founder of learningallied",
        searchStrategy: "web_search",
        webSourceCount: 1,
        hasOrgContext: true,
      });
      assert.ok(capturedAnalyzerUserPrompt.includes("Web Search Active: true (web_search, 1 sources)"));
      assert.ok(capturedAnalyzerUserPrompt.includes("Organization Knowledge Available: true"));
      assert.ok(searchAnalysis.contextUsed.includes("Live web research"));
      assert.ok(searchAnalysis.contextUsed.includes("Organization knowledge"));
    } finally {
      global.fetch = realFetch;
    }
  });

  // ── 6. Gemini Primary Model & 404 Recovery ───────────────────────────────
  console.log("\n[6] Testing Gemini Primary Model & 404 Recovery...");
  await test("GEMINI_DEFAULT_MODEL is gemini-4-hydrogen and recovers from custom model 404 on Gemini", async () => {
    assert.strictEqual(GEMINI_DEFAULT_MODEL, "gemini-4-hydrogen");
    assert.ok(GEMINI_FALLBACK_MODELS.includes("gemini-4-hydrogen"));

    let groqCalled = false;
    let geminiUrls = [];
    let mockServer;
    await new Promise((resolve) => {
      mockServer = http.createServer((req, res) => {
        if (req.url.includes("generateContent")) {
          geminiUrls.push(req.url);
          if (!req.url.includes("gemini-4-hydrogen")) {
            res.writeHead(404, { "Content-Type": "application/json" });
            return res.end(JSON.stringify({ error: { code: 404, message: "Model not found" } }));
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          return res.end(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: "Learning Allied was founded by Prem Jain." }] } }],
            })
          );
        }
        groqCalled = true;
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { content: "groq" } }] }));
      });
      mockServer.listen(0, "127.0.0.1", resolve);
    });

    const realFetch = global.fetch;
    const mockBase = `http://127.0.0.1:${mockServer.address().port}`;
    try {
      process.env.GEMINI_API_KEY = "test-gemini-key";
      process.env.GROQ_API_KEY = "test-groq-key";
      global.fetch = async (url, opts) => {
        const u = String(url)
          .replace("https://generativelanguage.googleapis.com", mockBase)
          .replace("https://api.groq.com", mockBase);
        return realFetch(u, opts);
      };

      const meta = {};
      const out = await aiComplete({
        messages: [{ role: "user", content: "Who founded Learning Allied?" }],
        model: "gemini-custom-unavailable",
        metaOut: meta,
      });
      assert.ok(out.includes("Prem Jain"));
      assert.strictEqual(meta.provider, "gemini");
      assert.strictEqual(meta.model, "gemini-4-hydrogen");
      assert.strictEqual(groqCalled, false, "Should recover on gemini-4-hydrogen without falling back to Groq");
      assert.strictEqual(geminiUrls.length, 2);
    } finally {
      global.fetch = realFetch;
      await new Promise((r) => mockServer.close(r));
    }
  });

  console.log("\n============================================================");
  console.log(`ALL ${passed} AI RESEARCH, ENTITY & REASONING TESTS PASSED!`);
  console.log("============================================================\n");
}

if (require.main === module) {
  runSuite().catch((err) => {
    console.error("Suite failed:", err);
    process.exit(1);
  });
}

module.exports = { runSuite };
