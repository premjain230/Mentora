/**
 * Verification Suite for Mental Model Builder, Action Digest, and The Crucible
 * Tests routing, authentication, input validation, prompt-injection fencing,
 * Firestore persistence contracts, and structured AI response handling.
 */

const assert = require("assert");
const Module = require("module");

// Lightweight in-memory Firestore & AI stub for deterministic backend testing
function createMockStore() {
  const docs = new Map();

  function makeDocRef(path) {
    return {
      id: path.split("/").pop(),
      async get() {
        const data = docs.get(path);
        return {
          exists: Boolean(data),
          id: path.split("/").pop(),
          data: () => (data ? { ...data } : undefined),
        };
      },
      async set(payload) {
        docs.set(path, { ...payload, createdAt: payload.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() });
      },
      async update(patch) {
        const prev = docs.get(path) || {};
        docs.set(path, { ...prev, ...patch, updatedAt: new Date().toISOString() });
      },
      async delete() {
        docs.delete(path);
      },
    };
  }

  function makeCollectionRef(basePath) {
    return {
      doc(id) {
        return makeDocRef(`${basePath}/${id}`);
      },
      orderBy() {
        return this;
      },
      limit() {
        return this;
      },
      select() {
        return this;
      },
      async get() {
        const prefix = `${basePath}/`;
        const matched = [];
        for (const [k, v] of docs.entries()) {
          if (k.startsWith(prefix) && !k.slice(prefix.length).includes("/")) {
            matched.push({
              id: k.slice(prefix.length),
              exists: true,
              data: () => ({ ...v }),
            });
          }
        }
        return {
          size: matched.length,
          docs: matched,
          forEach(fn) {
            matched.forEach(fn);
          },
        };
      },
    };
  }

  return { docs, makeDocRef, makeCollectionRef };
}

function makeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end() {
      return this;
    },
  };
  return res;
}

async function runTests() {
  const store = createMockStore();
  let lastAiPrompt = "";

  const origLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === "./common" || request.endsWith("workspace/common")) {
      const real = origLoad.apply(this, arguments);
      return {
        ...real,
        authenticateRequest: async (req, res) => {
          if (!req.headers.authorization || !req.headers.authorization.startsWith("Bearer valid-")) {
            res.status(401).json({ error: "Not authenticated." });
            return null;
          }
          return { uid: req.headers.authorization.replace("Bearer valid-", "") };
        },
        userRoot: (uid) => ({
          collection: (name) => store.makeCollectionRef(`users/${uid}/${name}`),
        }),
        serverTs: () => new Date().toISOString(),
        recordActivity: async () => {},
        getVerifiedEntitlement: async () => ({ plan: "free" }),
      };
    }
    if (request === "./ai-service" || request.endsWith("workspace/ai-service")) {
      const real = origLoad.apply(this, arguments);
      return {
        ...real,
        aiComplete: async ({ messages, json }) => {
          lastAiPrompt = messages.map((m) => m.content).join("\n");
          const wrap = (obj) => (json ? obj : JSON.stringify(obj));
          if (lastAiPrompt.includes("build a complete interactive Mental Model")) {
            return wrap({
                title: "Event Loop & Async Queue",
                domain: "software",
                summary: "Explains non-blocking I/O in JavaScript.",
                underlyingLogic: "Call stack drains before microtasks and macrotasks.",
                coreConcepts: [
                  {
                    id: "c1",
                    name: "Microtask Queue",
                    role: "Priority queue",
                    explanation: "Runs Promise callbacks before next render/timer.",
                    potentialMisunderstanding: "Assuming setTimeout(0) runs before Promises.",
                  },
                ],
                dependencies: ["Single-threaded call stack"],
                misconceptions: ["Promises run in parallel threads"],
                areasNeedingExplanation: ["Microtask starvation"],
                diagram: {
                  type: "process_flow",
                  title: "JS Runtime Flow",
                  nodes: [
                    { id: "n1", label: "Call Stack", category: "core", description: "Executes frames", layer: 0 },
                    { id: "n2", label: "Microtasks", category: "process", description: "Promises", layer: 1 },
                  ],
                  edges: [{ from: "n1", to: "n2", label: "drains to" }],
                },
                socraticQuestions: [
                  {
                    id: "q1",
                    question: "Why does Promise.resolve() run before setTimeout(..., 0)?",
                    targetConcept: "Microtask Queue",
                    hint: "Think about queue priority after the call stack empties.",
                  },
                ],
                whatIfPrompts: ["What happens if a microtask recursively queues itself?"],
              });
          }
          if (lastAiPrompt.includes("Evaluate the learner's answer")) {
            return wrap({
                understood: false,
                misunderstanding: "Confused macrotasks with microtasks.",
                explanation: "Microtasks drain completely before the next timer.",
                example: "Promise.then runs before setTimeout(0).",
                nextPrompt: "Try explaining which queue drains first.",
              });
          }
          if (lastAiPrompt.includes("Explore a hypothetical change")) {
            return wrap({
                directImpact: "Infinite microtask loop starves rendering and timers.",
                rippleEffects: ["UI freezes", "setTimeout never fires"],
                mitigations: ["Yield with setTimeout or queueMacrotask"],
                affectedNodeIds: ["n2"],
              });
          }
          if (lastAiPrompt.includes("Analyze the following source and extract structured knowledge")) {
            return wrap({
                title: "SaaS Pricing Takeaways",
                summary: "Value-based pricing outperforms cost-plus.",
                mainIdeas: ["Price on ROI, not compute cost"],
                importantFindings: ["Annual plans cut churn"],
                keyFacts: ["3x value-to-price ratio"],
                usefulExamples: ["Usage tiers"],
                importantQuestions: ["What is the churn impact?"],
                connectionsToExisting: [],
              });
          }
          if (lastAiPrompt.includes("Synthesize the following")) {
            return wrap({
                title: "Launch Pricing Digest",
                whatMatters: "Anchor pricing to measurable customer ROI.",
                whyItMatters: "Protects margins against AI inference costs.",
                whatToUnderstand: ["Value metric selection"],
                crossResourceConnections: {
                  commonThemes: ["Outcome-based tiers"],
                  disagreements: ["Freemium vs reverse trial"],
                  unansweredQuestions: ["Enterprise willingness to pay"],
                },
                potentialActions: [
                  { action: "Interview 5 target buyers on pricing", priority: "high", rationale: "Validates WTP" },
                ],
                suggestedFollowUpResearch: ["Benchmark competitor seat pricing"],
              });
          }
          if (lastAiPrompt.includes("setting up a realistic live simulation")) {
            return wrap({
                personaName: "Maya Chen",
                personaRole: "Seed VC Partner",
                personaBrief: "Focused on unit economics and distribution.",
                openingMessage: "Walk me through your CAC payback in 60 seconds.",
                challengeTag: "Unit Economics",
              });
          }
          if (lastAiPrompt.includes("Stay 100% in character")) {
            return wrap({
                reply: "That assumes 5% conversion—what if it is 1.5%?",
                challengeTag: "Conversion Risk",
                userTurnRating: {
                  score: 84,
                  verdict: "strong",
                  note: "Clear ICP and payback target.",
                },
              });
          }
          if (lastAiPrompt.includes("Evaluate the user's performance")) {
            return wrap({
                overallScore: 78,
                overallAssessment: "Clear framing, needs sharper downside numbers.",
                communicationClarity: { score: 82, notes: "Concise." },
                reasoningQuality: { score: 75, notes: "Good logic." },
                subjectKnowledge: { score: 77, notes: "Solid." },
                confidenceIndicators: { level: "moderate", notes: "Steady." },
                strongResponses: [{ quote: "We target teams of 10+", whyItWorked: "Specific ICP." }],
                areasForImprovement: [{ issue: "Vague CAC", howToFix: "State exact channel cost." }],
                suggestedExercises: ["Practice 30-second sensitivity drills"],
                recommendedNextSimulation: {
                  category: "negotiation",
                  objective: "Negotiate annual contract terms",
                  reason: "Builds pricing firmness",
                },
                weakConcepts: ["CAC Payback Sensitivity"],
              });
          }
          return "{}";
        },
      };
    }
    if (request === "../_web-reader" || request.endsWith("_web-reader")) {
      return {
        readWebPage: async (url) => {
          if (url.includes("blocked.example")) {
            return { ok: false, error: "Blocked by target site (403)." };
          }
          return { ok: true, url, title: "Example Pricing Guide", text: "Value-based pricing article body with enough characters to analyze." };
        },
        fenceUntrustedWebContent: (p) => `<untrusted_web_content>${p.text}</untrusted_web_content>`,
        sanitizeUntrustedWebText: (t) => t,
      };
    }
    return origLoad.apply(this, arguments);
  };

  try {
    const router = require("./server/workspace/router");

    // 1. Auth check
    {
      const res = makeRes();
      await router({ method: "GET", query: { domain: "mental-model" }, headers: {}, socket: {} }, res);
      assert.strictEqual(res.statusCode, 401, "Unauthenticated request must return 401");
    }

    // 2. Mental Model Builder: validation + analyze + socratic + what-if + save_to_library
    {
      const badRes = makeRes();
      await router(
        {
          method: "POST",
          query: { domain: "mental-model" },
          headers: { authorization: "Bearer valid-user1", "content-type": "application/json" },
          body: { action: "analyze", material: "too short" },
          socket: {},
        },
        badRes
      );
      assert.strictEqual(badRes.statusCode, 400, "Short material must return 400");

      const createRes = makeRes();
      await router(
        {
          method: "POST",
          query: { domain: "mental-model" },
          headers: { authorization: "Bearer valid-user1", "content-type": "application/json" },
          body: {
            action: "analyze",
            sourceKind: "code",
            material: "async function run() { Promise.resolve().then(() => console.log(1)); setTimeout(() => console.log(2), 0); }",
          },
          socket: {},
        },
        createRes
      );
      assert.strictEqual(createRes.statusCode, 201);
      assert.ok(lastAiPrompt.includes("<untrusted_material>"), "Material must be fenced");
      const session = createRes.body.session;
      assert.strictEqual(session.diagram.nodes.length, 2);

      // Socratic check
      const socRes = makeRes();
      await router(
        {
          method: "POST",
          query: { domain: "mental-model" },
          headers: { authorization: "Bearer valid-user1", "content-type": "application/json" },
          body: { action: "answer_socratic", sessionId: session.id, questionId: "q1", answer: "setTimeout runs first" },
          socket: {},
        },
        socRes
      );
      assert.strictEqual(socRes.statusCode, 200);
      assert.strictEqual(socRes.body.session.socraticQuestions[0].lastFeedback.understood, false);

      // What-If
      const wiRes = makeRes();
      await router(
        {
          method: "POST",
          query: { domain: "mental-model" },
          headers: { authorization: "Bearer valid-user1", "content-type": "application/json" },
          body: { action: "what_if", sessionId: session.id, scenario: "Microtask loops forever" },
          socket: {},
        },
        wiRes
      );
      assert.strictEqual(wiRes.statusCode, 200);
      assert.deepStrictEqual(wiRes.body.exploration.affectedNodeIds, ["n2"]);

      // Save to Library
      const libRes = makeRes();
      await router(
        {
          method: "POST",
          query: { domain: "mental-model" },
          headers: { authorization: "Bearer valid-user1", "content-type": "application/json" },
          body: { action: "save_to_library", sessionId: session.id },
          socket: {},
        },
        libRes
      );
      assert.strictEqual(libRes.statusCode, 200);
      assert.ok(libRes.body.libraryResourceId);
    }

    // 3. Action Digest: blocked URL handling + ingest + generate_digest
    {
      const blockedRes = makeRes();
      await router(
        {
          method: "POST",
          query: { domain: "action-digest" },
          headers: { authorization: "Bearer valid-user1", "content-type": "application/json" },
          body: { action: "ingest", url: "https://blocked.example/paywall" },
          socket: {},
        },
        blockedRes
      );
      assert.strictEqual(blockedRes.statusCode, 422);

      const okRes = makeRes();
      await router(
        {
          method: "POST",
          query: { domain: "action-digest" },
          headers: { authorization: "Bearer valid-user1", "content-type": "application/json" },
          body: { action: "ingest", url: "https://example.com/pricing", collection: "Startup Research" },
          socket: {},
        },
        okRes
      );
      assert.strictEqual(okRes.statusCode, 201);
      const resourceId = okRes.body.resource.id;

      const digRes = makeRes();
      await router(
        {
          method: "POST",
          query: { domain: "action-digest" },
          headers: { authorization: "Bearer valid-user1", "content-type": "application/json" },
          body: {
            action: "generate_digest",
            userGoal: "Set SaaS launch pricing",
            collection: "Startup Research",
            resourceIds: [resourceId],
          },
          socket: {},
        },
        digRes
      );
      assert.strictEqual(digRes.statusCode, 201, JSON.stringify(digRes.body));
      assert.strictEqual(digRes.body.digest.potentialActions.length, 1);
    }

    // 4. The Crucible: start + turn + complete
    {
      const startRes = makeRes();
      await router(
        {
          method: "POST",
          query: { domain: "crucible" },
          headers: { authorization: "Bearer valid-user1", "content-type": "application/json" },
          body: {
            action: "start",
            category: "investor_pitch",
            difficulty: "adversarial",
            objective: "Defend seed round unit economics",
          },
          socket: {},
        },
        startRes
      );
      assert.strictEqual(startRes.statusCode, 201);
      const sessionId = startRes.body.session.id;

      const turnRes = makeRes();
      await router(
        {
          method: "POST",
          query: { domain: "crucible" },
          headers: { authorization: "Bearer valid-user1", "content-type": "application/json" },
          body: { action: "turn", sessionId, message: "We target teams of 10+ with 3-month payback." },
          socket: {},
        },
        turnRes
      );
      assert.strictEqual(turnRes.statusCode, 200);
      assert.strictEqual(turnRes.body.session.turns.length, 3);
      assert.strictEqual(turnRes.body.session.turns[1].turnRating.score, 84);
      assert.strictEqual(turnRes.body.session.turns[1].turnRating.verdict, "strong");

      const compRes = makeRes();
      await router(
        {
          method: "POST",
          query: { domain: "crucible" },
          headers: { authorization: "Bearer valid-user1", "content-type": "application/json" },
          body: { action: "complete", sessionId },
          socket: {},
        },
        compRes
      );
      assert.strictEqual(compRes.statusCode, 200);
      assert.strictEqual(compRes.body.session.status, "completed");
      assert.strictEqual(compRes.body.session.feedback.overallScore, 78);
    }

    // 5. Document Extractor (.docx & .pdf)
    {
      const zlib = require("zlib");
      const { extractDocumentText } = require("./server/workspace/doc-extract");

      // Build minimal valid DOCX ZIP with word/document.xml
      const xmlBuf = Buffer.from(
        '<?xml version="1.0"?><w:document><w:body><w:p><w:r><w:t>Hello Mental Model &amp; Crucible</w:t></w:r></w:p></w:body></w:document>',
        "utf8"
      );
      const compressed = zlib.deflateRawSync(xmlBuf);
      const nameBuf = Buffer.from("word/document.xml", "utf8");
      const header = Buffer.alloc(30);
      header.writeUInt32LE(0x04034b50, 0);
      header.writeUInt16LE(8, 8); // deflate
      header.writeUInt32LE(compressed.length, 18);
      header.writeUInt32LE(xmlBuf.length, 22);
      header.writeUInt16LE(nameBuf.length, 26);
      const docxBuf = Buffer.concat([header, nameBuf, compressed]);
      const docxText = extractDocumentText({ fileName: "sample.docx", base64: docxBuf.toString("base64") });
      assert.strictEqual(docxText, "Hello Mental Model & Crucible");

      // Build minimal valid PDF with FlateDecode text stream
      const pdfStream = zlib.deflateSync(Buffer.from("BT (Action Digest PDF Extraction Works) Tj ET", "latin1"));
      const pdfBuf = Buffer.concat([
        Buffer.from("%PDF-1.4\n1 0 obj\n<< /Length " + pdfStream.length + " >>\nstream\n", "latin1"),
        pdfStream,
        Buffer.from("\nendstream\nendobj\n%%EOF", "latin1"),
      ]);
      const pdfText = extractDocumentText({ fileName: "sample.pdf", base64: pdfBuf.toString("base64") });
      assert.strictEqual(pdfText, "Action Digest PDF Extraction Works");
    }

    console.log("ALL MASTERY & ACTION SUITE TESTS PASSED");
  } finally {
    Module._load = origLoad;
  }
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
