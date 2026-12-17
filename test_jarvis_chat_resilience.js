"use strict";

const assert = require("assert");
const path = require("path");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.stack || err.message}`);
    failed++;
  }
}

/* ── Self-Contained In-Memory Firestore Mock ── */
function createMockFirestore() {
  const store = new Map();
  function clone(val) {
    if (val === null || val === undefined) return val;
    if (typeof val === "object" && val._serverTs) return new Date();
    if (Array.isArray(val)) return val.map(clone);
    if (val instanceof Date) return new Date(val.getTime());
    if (typeof val === "object") {
      const out = {};
      for (const [k, v] of Object.entries(val)) out[k] = clone(v);
      return out;
    }
    return val;
  }
  function applyUpdate(existing, patch) {
    const next = { ...(existing || {}) };
    for (const [k, v] of Object.entries(patch || {})) {
      if (v && typeof v === "object" && v._serverTs) next[k] = new Date();
      else next[k] = clone(v);
    }
    return next;
  }
  function makeDocSnap(docPath, ref) {
    const data = store.get(docPath);
    return {
      id: docPath.split("/").pop(),
      ref,
      exists: data !== undefined,
      data: () => (data !== undefined ? clone(data) : undefined),
    };
  }
  function docRef(docPath) {
    const ref = {
      id: docPath.split("/").pop(),
      path: docPath,
      collection: (sub) => collectionRef(`${docPath}/${sub}`),
      get: async () => makeDocSnap(docPath, ref),
      set: async (data, opts) => {
        if (opts && opts.merge && store.has(docPath)) {
          store.set(docPath, applyUpdate(store.get(docPath), data));
        } else {
          store.set(docPath, applyUpdate({}, data));
        }
      },
      update: async (patch) => {
        if (!store.has(docPath)) throw new Error(`Doc not found: ${docPath}`);
        store.set(docPath, applyUpdate(store.get(docPath), patch));
      },
      delete: async () => store.delete(docPath),
    };
    return ref;
  }
  function collectionRef(colPath) {
    const filters = [];
    let orderField = null;
    let orderDir = "asc";
    let limitNum = null;
    const api = {
      doc: (id) => docRef(`${colPath}/${id}`),
      where: (field, op, val) => {
        filters.push({ field, op, val });
        return api;
      },
      orderBy: (field, dir = "asc") => {
        orderField = field;
        orderDir = dir;
        return api;
      },
      limit: (n) => {
        limitNum = n;
        return api;
      },
      get: async () => {
        const prefix = `${colPath}/`;
        let docs = [];
        for (const [k, v] of store.entries()) {
          if (!k.startsWith(prefix)) continue;
          if (k.slice(prefix.length).includes("/")) continue;
          const ok = filters.every(({ field, op, val }) => (op === "==" ? v[field] === val : true));
          if (ok) docs.push(makeDocSnap(k, docRef(k)));
        }
        if (orderField) {
          docs.sort((a, b) => {
            const av = a.data()?.[orderField] ?? 0;
            const bv = b.data()?.[orderField] ?? 0;
            const cmp = av < bv ? -1 : av > bv ? 1 : 0;
            return orderDir === "desc" ? -cmp : cmp;
          });
        }
        if (typeof limitNum === "number") docs = docs.slice(0, limitNum);
        return { empty: docs.length === 0, size: docs.length, docs, forEach: (cb) => docs.forEach(cb) };
      },
    };
    return api;
  }
  return {
    _store: store,
    collection: (name) => collectionRef(name),
    batch: () => {
      const ops = [];
      return {
        set: (r, d, o) => ops.push(() => r.set(d, o)),
        update: (r, p) => ops.push(() => r.update(p)),
        delete: (r) => ops.push(() => r.delete()),
        commit: async () => {
          for (const op of ops) await op();
        },
      };
    },
    recursiveDelete: async (ref) => {
      const prefix = `${ref.path}/`;
      for (const k of Array.from(store.keys())) {
        if (k === ref.path || k.startsWith(prefix)) store.delete(k);
      }
    },
  };
}

const mockDb = createMockFirestore();
const adminPath = require.resolve("./server/_admin");
const mockAdminSdk = {
  firestore: {
    FieldValue: {
      serverTimestamp: () => ({ _serverTs: true }),
      increment: (n) => ({ _inc: n }),
      arrayUnion: (...vals) => vals,
    },
  },
};
require.cache[adminPath] = {
  id: adminPath,
  filename: adminPath,
  loaded: true,
  exports: {
    adminSdk: () => mockAdminSdk,
    firestore: () => mockDb,
    verifyIdToken: async (tok) => ({ uid: tok === "uid_1" ? "uid_1" : "uid_other" }),
    checkAndIncrementChat: async () => ({ allowed: true }),
    getVerifiedEntitlement: async () => ({ plan: "free", isPro: false }),
  },
};

const { aiComplete } = require("./server/_ai");
const { detectIntent } = require("./server/jarvis/intent");
const { runToolPlanningTurn } = require("./server/jarvis/providers");
const { executeTool, getToolDeclarations, confirmPendingAction } = require("./server/jarvis/tools");
const { processJarvisMessage, createJarvisVoiceSession } = require("./server/jarvis/orchestrator");
const { createEphemeralToken } = require("./server/voice-session");
const { handleChatPost } = require("./server/workspace/chat");
const plansAdapter = require("./server/jarvis/adapters/plans");

(async () => {
  console.log("============================================================");
  console.log("Learning Allied — JARVIS & /chat Resilience Audit Suite");
  console.log("============================================================\n");

  const origFetch = global.fetch;
  const origGemini = process.env.GEMINI_API_KEY;
  const origGroq = process.env.GROQ_API_KEY;

  await test("Groq 400 json_validate_failed retries cleanly without response_format and succeeds", async () => {
    process.env.GEMINI_API_KEY = "AIzaTestFakeKey1234567890";
    process.env.GROQ_API_KEY = "gsk_TestFakeGroqKey123456";
    let calls = [];
    global.fetch = async (url, opts) => {
      calls.push({ url: String(url), body: JSON.parse(opts.body || "{}") });
      if (String(url).includes("generativelanguage.googleapis.com")) {
        return { ok: false, status: 429, text: async () => JSON.stringify({ error: { message: "Quota exhausted" } }) };
      }
      // First Groq call with response_format: json_object rejects with 400
      if (calls.filter((c) => c.url.includes("groq.com")).length === 1) {
        return { ok: false, status: 400, text: async () => JSON.stringify({ error: { message: "json_validate_failed" } }) };
      }
      // Retry without response_format succeeds
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: 'Here is JSON:\n```json\n{"toolCalls":[],"reply":"Recovered cleanly"}\n```' } }],
        }),
      };
    };

    const out = await aiComplete({
      messages: [
        { role: "system", content: "Return JSON." },
        { role: "user", content: "Test recovery" },
      ],
      json: true,
    });
    assert.strictEqual(out.reply, "Recovered cleanly");
    const groqCalls = calls.filter((c) => c.url.includes("groq.com"));
    assert.strictEqual(groqCalls.length, 2);
    assert.ok(groqCalls[0].body.response_format, "First Groq call uses json_object");
    assert.strictEqual(groqCalls[1].body.response_format, undefined, "Retry disables json_object cleanly");
  });

  await test("Groq 413 payload/TPM limit on 70b falls back to llama-3.1-8b-instant cleanly", async () => {
    process.env.GEMINI_API_KEY = "";
    process.env.GROQ_API_KEY = "gsk_TestFakeGroqKey123456";
    const modelsSeen = [];
    global.fetch = async (url, opts) => {
      if (String(url).endsWith("/models")) {
        return { ok: true, status: 200, json: async () => ({ data: [{ id: "llama-3.1-8b-instant" }] }) };
      }
      const body = JSON.parse(opts.body || "{}");
      modelsSeen.push(body.model);
      if (modelsSeen.length === 1) {
        return { ok: false, status: 413, text: async () => JSON.stringify({ error: { message: "Request too large for TPM" } }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: "Short answer works." } }] }),
      };
    };

    const out = await aiComplete({ messages: [{ role: "user", content: "Hi" }] });
    assert.strictEqual(out, "Short answer works.");
    assert.strictEqual(modelsSeen.length, 2);
    assert.strictEqual(modelsSeen[1], "llama-3.1-8b-instant");
  });

  await test("runToolPlanningTurn switches straight to Groq after Gemini fails (never hits Gemini twice)", async () => {
    process.env.GEMINI_API_KEY = "AIzaTestFakeKey1234567890";
    process.env.GROQ_API_KEY = "gsk_TestFakeGroqKey123456";
    let geminiCalls = 0;
    let groqCalls = 0;
    let sawCompactTools = false;

    global.fetch = async (url, opts) => {
      if (String(url).includes("generativelanguage.googleapis.com")) {
        geminiCalls++;
        // Simulate empty thinking-only candidate from Gemini 2.5
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ thought: true, text: "thinking" }] }, finishReason: "STOP" }] }),
        };
      }
      groqCalls++;
      const body = JSON.parse(opts.body || "{}");
      const sys = body.messages?.[0]?.content || "";
      sawCompactTools = sys.includes("TOOLS:") && !sys.includes('"properties"');
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: JSON.stringify({ toolCalls: [], reply: "Concise Groq reply." }) } }] }),
      };
    };

    const res = await runToolPlanningTurn({
      systemPrompt: "You are JARVIS.",
      messages: [{ role: "user", content: "What should I work on?" }],
      toolDeclarations: getToolDeclarations(),
    });
    assert.strictEqual(geminiCalls, 1, "Must NOT hit failing Gemini a second time");
    assert.strictEqual(groqCalls, 1);
    assert.strictEqual(sawCompactTools, true, "Fallback uses compact signature catalog");
    assert.strictEqual(res.text, "Concise Groq reply.");
  });

  await test("Intent & web_search tool detect Learning Allied marketing / Google search queries and typos", async () => {
    const i1 = detectIntent("what the next plant");
    assert.ok(i1.requiredModules.includes("plans"), "Voice typo 'next plant' still loads plans module");

    const i2 = detectIntent("For Learningallied marketing statergy search leanringallied on google");
    assert.ok(i2.intents.includes("web_search"), "Google search query activates web_search intent");

    const webDecl = getToolDeclarations().find((t) => t.name === "web_search");
    assert.ok(webDecl, "web_search tool registered");

    // Seed two active plans and test add_plan_milestones clarification card when planName is omitted
    const uid = "uid_1";
    const decoded = { uid };
    await plansAdapter.createPlan(uid, { title: "Open Source AI Merge Project", category: "professional" });
    await plansAdapter.createPlan(uid, { title: "learningallied buissness roadmap", category: "business" });

    const msExec = await executeTool({
      uid,
      decoded,
      toolName: "add_plan_milestones",
      args: { milestones: ["Launch creator outreach", "Publish SEO pages"] },
      sessionId: "jsess_test1",
    });
    assert.strictEqual(msExec.status, "clarification_required");
    assert.ok(msExec.pendingAction, "Returns clickable pendingAction candidates instead of dead-end error");
    assert.strictEqual(msExec.pendingAction.candidates.length >= 2, true);

    // Confirm candidate #2 and verify milestones persist cleanly
    const chosen = msExec.pendingAction.candidates.find((c) => c.title.includes("buissness"));
    const confirmed = await confirmPendingAction(uid, decoded, {
      sessionId: "jsess_test1",
      actionId: msExec.pendingAction.id,
      selectedArgs: { planId: chosen.planId || chosen.id },
    });
    assert.strictEqual(confirmed.status, "completed");
    assert.strictEqual(confirmed.result.addedMilestones.length, 2);
  });

  await test("JARVIS step=1 keeps verified tool data even on total LLM outage & drops error history on 'now?'", async () => {
    process.env.GEMINI_API_KEY = "AIzaTestFakeKey1234567890";
    process.env.GROQ_API_KEY = "gsk_TestFakeGroqKey123456";

    let turnCounter = 0;
    global.fetch = async (url, opts) => {
      if (String(url).includes("generativelanguage.googleapis.com")) {
        turnCounter++;
        // Call 1 (step=0): Gemini triggers get_recommendations tool call
        if (turnCounter === 1) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                candidates: [
                  {
                    content: {
                      parts: [{ functionCall: { name: "get_recommendations", args: {} } }],
                    },
                  },
                ],
              }),
          };
        }
        // Call 2 (step=1 synthesis): Gemini fails 429
        return { ok: false, status: 429, text: async () => JSON.stringify({ error: { message: "Rate limit" } }) };
      }
      // Groq ALSO fails 503 during step=1 outage
      return { ok: false, status: 503, text: async () => JSON.stringify({ error: { message: "Overloaded" } }) };
    };

    const res = await processJarvisMessage({
      uid: "uid_1",
      decoded: { uid: "uid_1" },
      sessionId: "jsess_resilience_1",
      message: "What should I work on today?",
    });

    assert.ok(!res.assistantMessage.text.includes("couldn't reach the AI reasoning service"), "Must synthesize grounded answer from retrieved recommendations instead of hiding behind generic outage message");
    assert.ok(res.assistantMessage.text.includes("Open Source AI Merge Project") || res.assistantMessage.text.includes("Create your first plan"), "Contains grounded recommendation text");

    // Seed an old boilerplate error message into history and verify "now?" filters it cleanly
    const msgRef = mockDb.collection("users").doc("uid_1").collection("jarvisSessions").doc("jsess_resilience_1").collection("messages").doc("jmsg_old_err");
    await msgRef.set({
      id: "jmsg_old_err",
      uid: "uid_1",
      role: "assistant",
      text: "I couldn't reach the AI reasoning service right now. Please try again in a moment.",
      createdAt: new Date(Date.now() - 1000),
    });

    let capturedMsgs = [];
    global.fetch = async (url, opts) => {
      if (String(url).includes("generativelanguage.googleapis.com")) {
        const body = JSON.parse(opts.body || "{}");
        capturedMsgs = body.contents || [];
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: "Yes, everything is ready—which plan should we update?" }] } }],
            }),
        };
      }
      return { ok: false, status: 500, text: async () => "{}" };
    };

    const res2 = await processJarvisMessage({
      uid: "uid_1",
      decoded: { uid: "uid_1" },
      sessionId: "jsess_resilience_1",
      message: "now?",
    });
    assert.ok(!JSON.stringify(capturedMsgs).includes("couldn't reach the AI reasoning service"), "Prior boilerplate outage messages excluded from follow-up LLM history");
    assert.ok(res2.assistantMessage.text.includes("ready"), "Clean follow-up reply succeeds");
  });

  await test("Adaptive brevity prompts applied to both JARVIS Voice and /chat Voice Session", async () => {
    process.env.GEMINI_API_KEY = "AIzaTestFakeKey1234567890";
    let capturedVoiceConfig = null;
    const mockGenAi = {
      authTokens: {
        create: async ({ config }) => {
          capturedVoiceConfig = config;
          return { name: "authTokens/mock_brief_1" };
        },
      },
    };
    await createEphemeralToken({ customGenAiClient: mockGenAi, voiceName: "Aoede" });
    const chatPrompt = capturedVoiceConfig.liveConnectConstraints.config.systemInstruction.parts[0].text;
    assert.ok(/1 to 3 short sentences/i.test(chatPrompt), "/chat voice session enforces concise 1-3 sentence default");

    let capturedJarvisVoiceCfg = null;
    await createJarvisVoiceSession("uid_1", {
      customTokenCreator: async ({ systemInstruction }) => {
        capturedJarvisVoiceCfg = systemInstruction;
        return { token: "t", wsUrl: "wss://mock", model: "m" };
      },
    });
    assert.ok(/ADAPTIVE RESPONSE LENGTH/i.test(capturedJarvisVoiceCfg), "JARVIS system prompt enforces adaptive brevity");
    assert.ok(/1[–-]3 sentences/i.test(capturedJarvisVoiceCfg), "JARVIS voice instructions enforce 1-3 sentence default");

    // Verify /chat handleChatPost with voiceMode: true injects VOICE SESSION BREVITY MODE
    const capturedChatSystems = [];
    global.fetch = async (url, opts) => {
      if (String(url).includes("generativelanguage.googleapis.com")) {
        const body = JSON.parse(opts.body || "{}");
        const sys = body.systemInstruction?.parts?.map((p) => p.text).join("\n") || "";
        capturedChatSystems.push(sys);
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: "Photosynthesis converts sunlight into chemical energy in plants." }] } }],
            }),
        };
      }
      return { ok: false, status: 500, text: async () => "{}" };
    };

    let chatOut = null;
    const mockRes = {
      statusCode: 200,
      setHeader() {},
      status(c) {
        this.statusCode = c;
        return this;
      },
      json(d) {
        chatOut = d;
        return d;
      },
    };
    await handleChatPost({}, mockRes, { uid: "uid_1" }, {
      action: "send",
      question: "Explain photosynthesis quickly",
      voiceMode: true,
      useWebSearch: false,
    });
    assert.strictEqual(mockRes.statusCode, 200);
    assert.ok(
      capturedChatSystems.some((s) => /VOICE SESSION BREVITY MODE/i.test(s)),
      "/chat voice fallback injects VOICE SESSION BREVITY MODE"
    );
    assert.ok(chatOut?.reply?.includes("Photosynthesis"));
  });

  global.fetch = origFetch;
  process.env.GEMINI_API_KEY = origGemini;
  process.env.GROQ_API_KEY = origGroq;

  console.log("\n============================================================");
  console.log(`Resilience & Blind-Spot Results: ${passed} passed, ${failed} failed`);
  console.log("============================================================");
  process.exit(failed > 0 ? 1 : 0);
})();
