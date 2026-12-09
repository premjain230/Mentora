/**
 * Learning Allied — Universal Workspace Transformation Test Suite
 *
 * Verifies:
 *   1. Route & component separation between Learning Allied Workspace and Study.
 *   2. Middleware host routing for study.learningallied.world vs learningallied.world.
 *   3. Research AI anti-fabrication citation verification & retrieval-bounded memory.
 *   4. Planning extensible types, distinct guidance, and review-before-apply proposals.
 *   5. Library MIME validation, 10 MB limit, quota check, and non-duplicating project links.
 *   6. Consolidated API router auth gate (401 unauthenticated) & domain validation.
 *   7. Firestore & Storage security rule coverage + universal auth/onboarding checks.
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error("       ", err && err.stack ? err.stack : err);
  }
}

/* ── Minimal In-Memory Firestore & Admin Mock for Isolated Handler Testing ──── */
function createInMemoryDb() {
  const store = new Map();

  function clone(v) {
    if (v === null || v === undefined) return v;
    if (v instanceof Date) return new Date(v.getTime());
    if (Array.isArray(v)) return v.map(clone);
    if (typeof v === "object") {
      if (v.__serverTimestamp) return new Date();
      const out = {};
      for (const [k, val] of Object.entries(v)) out[k] = clone(val);
      return out;
    }
    return v;
  }

  function applyPatch(target, patch) {
    const out = clone(target) || {};
    for (const [k, rawVal] of Object.entries(patch)) {
      const val = clone(rawVal);
      if (k.includes(".")) {
        const parts = k.split(".");
        let cursor = out;
        for (let i = 0; i < parts.length - 1; i++) {
          if (!cursor[parts[i]] || typeof cursor[parts[i]] !== "object") cursor[parts[i]] = {};
          cursor = cursor[parts[i]];
        }
        cursor[parts[parts.length - 1]] = val;
      } else {
        out[k] = val;
      }
    }
    return out;
  }

  function makeSnap(id, data) {
    return {
      id,
      exists: data !== undefined,
      data: () => (data === undefined ? undefined : clone(data)),
    };
  }

  function docRef(docPath) {
    const id = docPath.split("/").pop();
    return {
      id,
      path: docPath,
      collection: (sub) => colRef(`${docPath}/${sub}`),
      get: async () => makeSnap(id, store.get(docPath)),
      set: async (data, opts = {}) => {
        if (opts && opts.merge && store.has(docPath)) {
          store.set(docPath, { ...clone(store.get(docPath)), ...clone(data) });
        } else {
          store.set(docPath, clone(data));
        }
      },
      update: async (patch) => {
        if (!store.has(docPath)) throw new Error(`Missing document at ${docPath}`);
        store.set(docPath, applyPatch(store.get(docPath), patch));
      },
      delete: async () => {
        store.delete(docPath);
      },
    };
  }

  function colRef(colPath) {
    const depth = colPath.split("/").length;
    function listDirect() {
      const prefix = `${colPath}/`;
      const docs = [];
      for (const [k, v] of store.entries()) {
        if (k.startsWith(prefix) && k.split("/").length === depth + 1) {
          docs.push(makeSnap(k.split("/").pop(), v));
        }
      }
      return docs;
    }

    const queryApi = {
      orderBy: () => queryApi,
      limit: (n) => ({
        get: async () => {
          const docs = listDirect().slice(0, n);
          return { docs, size: docs.length, empty: docs.length === 0, forEach: (cb) => docs.forEach(cb) };
        },
      }),
      where: (field, op, val) => ({
        limit: (n) => ({
          get: async () => {
            const docs = listDirect()
              .filter((d) => op === "==" && d.data()?.[field] === val)
              .slice(0, n);
            return { docs, size: docs.length, empty: docs.length === 0, forEach: (cb) => docs.forEach(cb) };
          },
        }),
        get: async () => {
          const docs = listDirect().filter((d) => op === "==" && d.data()?.[field] === val);
          return { docs, size: docs.length, empty: docs.length === 0, forEach: (cb) => docs.forEach(cb) };
        },
      }),
      select: () => ({
        get: async () => {
          const docs = listDirect();
          return { docs, size: docs.length, empty: docs.length === 0, forEach: (cb) => docs.forEach(cb) };
        },
      }),
      count: () => ({
        get: async () => ({
          data: () => ({ count: listDirect().length }),
        }),
      }),
      get: async () => {
        const docs = listDirect();
        return { docs, size: docs.length, empty: docs.length === 0, forEach: (cb) => docs.forEach(cb) };
      },
    };

    return {
      doc: (id) => docRef(`${colPath}/${id}`),
      ...queryApi,
    };
  }

  return {
    store,
    collection: (name) => colRef(name),
    doc: (p) => docRef(p),
    batch: () => {
      const ops = [];
      return {
        set: (ref, data, opts) => ops.push(() => ref.set(data, opts)),
        update: (ref, patch) => ops.push(() => ref.update(patch)),
        delete: (ref) => ops.push(() => ref.delete()),
        commit: async () => {
          for (const op of ops) await op();
        },
      };
    },
  };
}

function makeMockReq({ method = "GET", headers = {}, query = {}, body = undefined } = {}) {
  return {
    method,
    headers,
    query,
    body,
    socket: { remoteAddress: "127.0.0.1" },
  };
}

function makeMockRes() {
  const headers = {};
  return {
    statusCode: 200,
    body: null,
    chunks: [],
    headers,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end(payload) {
      if (payload !== undefined) this.chunks.push(String(payload));
      this.body = payload;
      return this;
    },
    write(chunk) {
      this.chunks.push(String(chunk));
    },
  };
}

async function main() {
  console.log("Learning Allied — Workspace Transformation Test Suite");

  /* ── 1. Architecture & File Structure ──────────────────────────────────── */
  await test("workspace primary routes and dedicated Study routes exist", async () => {
    const requiredFiles = [
      "middleware.ts",
      "lib/workspace/types.ts",
      "lib/workspace/host.ts",
      "lib/workspace/client.ts",
      "app/api/workspace/[domain]/route.ts",
      "app/(dashboard)/home/page.tsx",
      "app/(dashboard)/dashboard/page.tsx",
      "app/(dashboard)/research/page.tsx",
      "app/(dashboard)/research/[id]/page.tsx",
      "app/(dashboard)/planning/page.tsx",
      "app/(dashboard)/planning/[id]/page.tsx",
      "app/(dashboard)/chat/page.tsx",
      "app/(dashboard)/library/page.tsx",
      "app/(dashboard)/profile/page.tsx",
      "app/(dashboard)/settings/page.tsx",
      "app/study-host/page.tsx",
      "app/(dashboard)/study-host/dashboard/page.tsx",
      "app/(dashboard)/study-host/tutor/page.tsx",
      "app/(dashboard)/study-host/profile/page.tsx",
      "app/(dashboard)/learning-hub/page.tsx",
      "app/(dashboard)/arena/page.tsx",
      "app/(dashboard)/planner/page.tsx",
      "components/workspace/DashboardView.tsx",
      "components/workspace/ProfileView.tsx",
      "components/workspace/SettingsView.tsx",
      "components/study/StudyLandingInteractive.tsx",
      "components/landing/WorkspaceShowcase.tsx",
    ];
    for (const rel of requiredFiles) {
      assert(fs.existsSync(path.join(ROOT, rel)), `Missing required file: ${rel}`);
    }
    assert(
      !fs.existsSync(path.join(ROOT, "app/(dashboard)/study/page.tsx")),
      "Main-domain /study page must not exist"
    );
    assert(
      !fs.existsSync(path.join(ROOT, "app/study-overview/page.tsx")),
      "Main-domain /study-overview page must not exist"
    );
  });

  await test("host routing middleware isolates study.learningallied.world cleanly from main domain", async () => {
    const mw = fs.readFileSync(path.join(ROOT, "middleware.ts"), "utf8");
    assert(mw.includes("isStudyHost"), "Must detect study host via isStudyHost");
    assert(mw.includes('"/study-host"'), "Must rewrite / on study host to /study-host");
    assert(mw.includes('"/study-host/dashboard"'), "Must rewrite /home and /dashboard on study host to /study-host/dashboard");
    assert(mw.includes('"/study-host/tutor"'), "Must rewrite /tutor and /chat on study host to /study-host/tutor");
    assert(mw.includes('"/study-host/profile"'), "Must rewrite /profile on study host to /study-host/profile");
    assert(mw.includes("308"), "Must permanently redirect /study and Study routes off main host with 308");
    const hostLib = fs.readFileSync(path.join(ROOT, "lib/workspace/host.ts"), "utf8");
    assert(hostLib.includes("https://study.learningallied.world"), "STUDY_PRODUCT_ORIGIN must target study.learningallied.world");
  });

  await test("auth signup/login support non-student universal users cleanly", async () => {
    const signup = fs.readFileSync(path.join(ROOT, "app/signup/page.tsx"), "utf8");
    assert(signup.includes("Researcher / Scientist"), "Signup must include Researcher role");
    assert(signup.includes("Founder / Business Owner"), "Signup must include Founder role");
    assert(signup.includes("Professional / Knowledge Worker"), "Signup must include Professional role");
    assert(
      /router\.(push|replace)\(isStudyFlow \? "\/onboarding" : "\/home"\)/.test(signup),
      "General users should land on /home rather than forced Study onboarding"
    );
    const login = fs.readFileSync(path.join(ROOT, "app/login/page.tsx"), "utf8");
    assert(!login.includes("Your study desk"), "Main login copy must not assume every user is an exam student");
  });

  await test("Firestore rules, Storage rules, and composite indexes cover workspace collections", async () => {
    const rules = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
    for (const col of [
      "researchProjects",
      "planningProjects",
      "workspaceChats",
      "libraryResources",
      "workspaceActivity",
      "preferences",
    ]) {
      assert(rules.includes(col), `firestore.rules missing collection rule for ${col}`);
    }
    assert(rules.includes("occupationRole"), "firestore.rules must permit universal occupationRole updates");

    const storageRules = fs.readFileSync(path.join(ROOT, "storage.rules"), "utf8");
    assert(storageRules.includes("library/{fileId}"), "storage.rules missing library path guard");
    assert(storageRules.includes("10 * 1024 * 1024"), "storage.rules must enforce 10 MB file size cap");

    const indexes = JSON.parse(fs.readFileSync(path.join(ROOT, "firestore.indexes.json"), "utf8"));
    assert(Array.isArray(indexes.indexes) && indexes.indexes.length >= 3, "firestore.indexes.json missing composite indexes");
  });

  /* ── 2. Retrieval & Research Integrity Unit Tests ──────────────────────── */
  const { buildResearchContext } = require("./server/workspace/retrieval");
  const {
    RESEARCH_SYSTEM_PROMPT,
    PLANNING_SYSTEM_PROMPT,
    GENERAL_CHAT_SYSTEM_PROMPT,
    buildFencedProjectInstructions,
    verifyCitationsAgainstPool,
    performVerifiedResearchSearch,
  } = require("./server/workspace/ai-service");

  await test("research context retrieval bounds tokens, filters noise, and keeps pinned notes", async () => {
    const project = { name: "Neuroscience Memory", objective: "Understand hippocampal memory consolidation" };
    const sources = Array.from({ length: 14 }, (_, i) => ({
      id: `src_${i}`,
      title: i === 10 ? "Hippocampal sharp-wave ripples in memory consolidation" : `Unrelated catalog item ${i}`,
      type: i === 10 ? "paper" : "web",
      snippet: i === 10 ? "Synaptic consolidation transfers traces to neocortex." : "Cooking recipe text.",
    }));
    const notes = [
      { id: "n1", title: "Pinned Synthesis", content: "Core hypothesis summary", pinned: true },
      { id: "n2", title: "Random note", content: "Grocery errands", pinned: false },
      { id: "n3", title: "Consolidation notes", content: "Hippocampal replay during slow-wave sleep", pinned: false },
    ];
    const messages = Array.from({ length: 20 }, (_, i) => ({
      id: `m_${i}`,
      role: i % 2 === 0 ? "user" : "assistant",
      content: i === 2 ? "Earlier discussion about hippocampal ripples" : `Turn ${i} general padding`,
    }));

    const ctx = buildResearchContext({
      project,
      queryText: "hippocampal memory consolidation",
      sources,
      notes,
      messages,
      maxSources: 4,
      maxNotes: 2,
      maxRecentMessages: 4,
      maxCharBudget: 4000,
    });

    const selectedSourceIds = ctx.selectedSources.map((s) => s.id);
    const selectedNoteIds = ctx.selectedNotes.map((n) => n.id);
    const totalChars =
      ctx.sourceBlocksText.length +
      ctx.noteBlocksText.length +
      ctx.olderSummary.length +
      ctx.recentMessages.reduce((sum, m) => sum + (m.content || "").length, 0);

    assert(selectedSourceIds.includes("src_10"), "Relevant paper src_10 must be selected despite late index");
    assert(selectedSourceIds.length === 4, "Must cap selected sources strictly at maxSources");
    assert(selectedNoteIds.includes("n1"), "Pinned note n1 must always survive note pruning");
    assert(totalChars <= 4600, "Retrieved context must stay bounded rather than dumping whole history");
    assert(!ctx.olderSummary.includes("Turn 0 general padding"), "Unmatched old turn must not be dumped verbatim");
    assert(ctx.olderSummary.includes("hippocampal ripples"), "Relevant older turn m_2 should be retrieved into digest");
  });

  await test("research prompt and citation verifier reject fabricated papers and fake URLs", async () => {
    assert(RESEARCH_SYSTEM_PROMPT.includes("NEVER fabricate or invent"), "Research prompt must forbid fabrication");
    assert(RESEARCH_SYSTEM_PROMPT.includes("Established findings"), "Research prompt must separate facts from hypotheses");
    assert(PLANNING_SYSTEM_PROMPT.includes("NEVER produce generic identical checklists"), "Planning prompt must differentiate plan types");
    assert(GENERAL_CHAT_SYSTEM_PROMPT !== RESEARCH_SYSTEM_PROMPT, "Workspace system prompts must stay isolated");

    const fenced = buildFencedProjectInstructions("Focus on longitudinal studies");
    assert(fenced.includes("<user_project_instructions>"), "Project instructions must be cleanly fenced");

    const pool = [
      {
        id: "src_1",
        tag: "S1",
        title: "Neuroplasticity and Long-Term Potentiation",
        url: "https://doi.org/10.1038/nrn.test.001",
        publication: "Nature Reviews Neuroscience",
        authors: "Kandel et al.",
        snippet: "Synaptic plasticity underpins memory.",
      },
    ];
    const rawFromModel = [
      { ref: "S1", title: "Neuroplasticity and Long-Term Potentiation", finding: "Confirmed synaptic role." },
      { ref: "S99", title: "Invented Study 2026", url: "https://fake-journal.invalid/paper/999", finding: "Fabricated claim." },
    ];
    const verified = verifyCitationsAgainstPool(rawFromModel, pool);
    assert.strictEqual(verified.length, 1, "Fabricated citation S99 must be stripped out");
    assert.strictEqual(verified[0].sourceId, "src_1");
    assert.strictEqual(verified[0].url, "https://doi.org/10.1038/nrn.test.001");
  });

  await test("performVerifiedResearchSearch parses real Crossref shapes cleanly (mocked HTTP)", async () => {
    const origFetch = global.fetch;
    global.fetch = async (url) => {
      if (String(url).includes("api.crossref.org")) {
        return {
          ok: true,
          json: async () => ({
            message: {
              items: [
                {
                  title: ["Memory Consolidation in Sleep"],
                  DOI: "10.1016/j.neuron.2025.001",
                  author: [{ given: "Gyorgy", family: "Buzsaki" }],
                  "container-title": ["Neuron"],
                  "published-print": { "date-parts": [[2025, 4]] },
                  abstract: "<jats:p>Hippocampal-neocortical dialogue consolidates memory.</jats:p>",
                },
              ],
            },
          }),
        };
      }
      return { ok: false, json: async () => ({}), text: async () => "" };
    };
    try {
      const res = await performVerifiedResearchSearch("memory consolidation", { academicPriority: true, count: 4 });
      assert(res.results.some((r) => r.doi === "10.1016/j.neuron.2025.001"), "Should extract Crossref DOI source");
      const hit = res.results.find((r) => r.doi === "10.1016/j.neuron.2025.001");
      assert.strictEqual(hit.credibility, "peer_reviewed");
      assert(!hit.snippet.includes("<jats:p>"), "Should strip HTML/JATS tags from abstract");
    } finally {
      global.fetch = origFetch;
    }
  });

  /* ── 3. In-Memory Handler Tests (Router, Planning Diffs, Library, Profile) ─ */
  const memDb = makeInMemoryDb();
  function makeInMemoryDb() {
    return createInMemoryDb();
  }

  // Inject mock _admin before loading workspace handlers
  const adminPath = require.resolve("./server/_admin");
  const origAdminModule = require.cache[adminPath];
  let mockDecodedUser = { uid: "test_user_1", email: "researcher@learningallied.world" };

  require.cache[adminPath] = {
    id: adminPath,
    filename: adminPath,
    loaded: true,
    exports: {
      adminSdk: () => ({
        firestore: { FieldValue: { serverTimestamp: () => ({ __serverTimestamp: true }) } },
        storage: () => ({ bucket: () => ({ file: () => ({ delete: async () => {} }) }) }),
      }),
      firestore: () => memDb,
      verifyIdToken: async (token) => {
        if (typeof token === "string" && token === "ok") return mockDecodedUser;
        return null;
      },
      checkAndIncrementChat: async () => ({ allowed: true, isPro: false }),
      getVerifiedEntitlement: async () => ({ plan: "free", isPro: false }),
    },
  };

  // Clear workspace module cache so handlers bind our mock _admin cleanly
  for (const key of Object.keys(require.cache)) {
    if (key.includes(`${path.sep}server${path.sep}workspace${path.sep}`)) {
      delete require.cache[key];
    }
  }

  const workspaceRouter = require("./server/workspace/router");
  const { PLAN_TYPE_CONFIG } = require("./server/workspace/planning");

  await test("workspace router returns 401 when unauthenticated and 404 on unknown domain", async () => {
    const req401 = makeMockReq({ method: "GET", headers: {}, query: { domain: "research" } });
    const res401 = makeMockRes();
    await workspaceRouter(req401, res401);
    assert.strictEqual(res401.statusCode, 401, "Unauthenticated workspace request must return 401");

    const req404 = makeMockReq({ method: "GET", headers: { authorization: "Bearer ok" }, query: { domain: "unknown_xyz" } });
    const res404 = makeMockRes();
    await workspaceRouter(req404, res404);
    assert.strictEqual(res404.statusCode, 404, "Unknown domain must return 404");
  });

  await test("planning type architecture distinguishes plan types & requires approval for AI diffs", async () => {
    const keys = Object.keys(PLAN_TYPE_CONFIG);
    for (const reqType of ["roadmap", "goal_plan", "schedule", "project_plan", "strategy", "task_plan"]) {
      assert(keys.includes(reqType), `Missing required plan type: ${reqType}`);
    }
    assert.notStrictEqual(PLAN_TYPE_CONFIG.strategy.guidance, PLAN_TYPE_CONFIG.schedule.guidance);
    assert(PLAN_TYPE_CONFIG.strategy.guidance.includes("strategyMetadata"));
    assert(PLAN_TYPE_CONFIG.schedule.guidance.includes("timeBlocks"));

    // Create a plan, seed a pending AI diff proposal, verify discard leaves tasks intact and apply modifies cleanly
    const planId = "plan_test_1";
    await memDb.doc(`users/test_user_1/planningProjects/${planId}`).set({
      id: planId,
      uid: "test_user_1",
      name: "Launch Roadmap",
      planType: "roadmap",
      category: "business",
      status: "active",
      progressPct: 0,
      taskCount: 1,
      completedTaskCount: 0,
    });
    await memDb.doc(`users/test_user_1/planningProjects/${planId}/tasks/task_orig`).set({
      id: "task_orig",
      uid: "test_user_1",
      title: "Original 6-month milestone task",
      priority: "medium",
      status: "todo",
    });
    await memDb.doc(`users/test_user_1/planningProjects/${planId}/messages/msg_prop_1`).set({
      id: "msg_prop_1",
      uid: "test_user_1",
      role: "assistant",
      content: "Here is a compressed 3-month revision.",
      proposedDiff: {
        proposalId: "prop_1",
        summary: "Compress timeline to 3 months",
        status: "pending",
        changes: [
          {
            entity: "task",
            operation: "update",
            targetId: "task_orig",
            title: "Original milestone compressed to 3-month sprint",
            data: { priority: "high", title: "3-Month Sprint Milestone" },
          },
          {
            entity: "task",
            operation: "add",
            title: "Run early beta launch",
            data: { title: "Run early beta launch", priority: "urgent" },
          },
        ],
      },
    });

    // Discard test on separate proposal
    await memDb.doc(`users/test_user_1/planningProjects/${planId}/messages/msg_prop_discard`).set({
      id: "msg_prop_discard",
      uid: "test_user_1",
      role: "assistant",
      content: "Optional cut",
      proposedDiff: {
        proposalId: "prop_2",
        summary: "Drop original task",
        status: "pending",
        changes: [{ entity: "task", operation: "remove", targetId: "task_orig", title: "Remove" }],
      },
    });

    const resDiscard = makeMockRes();
    await workspaceRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "planning" },
        body: { action: "discard_proposal", planId, messageId: "msg_prop_discard" },
      }),
      resDiscard
    );
    assert.strictEqual(resDiscard.statusCode, 200);
    assert.strictEqual(resDiscard.body.status, "discarded");
    const stillOrig = await memDb.doc(`users/test_user_1/planningProjects/${planId}/tasks/task_orig`).get();
    assert(stillOrig.exists, "Discarded proposal must not delete existing user task");

    // Apply approved proposal
    const resApply = makeMockRes();
    await workspaceRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "planning" },
        body: { action: "apply_proposal", planId, messageId: "msg_prop_1" },
      }),
      resApply
    );
    assert.strictEqual(resApply.statusCode, 200);
    const updatedOrig = await memDb.doc(`users/test_user_1/planningProjects/${planId}/tasks/task_orig`).get();
    assert.strictEqual(updatedOrig.data().title, "3-Month Sprint Milestone");
    assert.strictEqual(updatedOrig.data().priority, "high");

    // Re-applying same processed proposal must return 409 conflict
    const resReapply = makeMockRes();
    await workspaceRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "planning" },
        body: { action: "apply_proposal", planId, messageId: "msg_prop_1" },
      }),
      resReapply
    );
    assert.strictEqual(resReapply.statusCode, 409, "Already applied proposal must return 409");
  });

  await test("library validates MIME, enforces 10 MB limit, and links projects without duplicating files", async () => {
    const badMimeRes = makeMockRes();
    await workspaceRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "library" },
        body: { action: "create_resource", title: "Script", mimeType: "application/x-msdownload", sizeBytes: 100 },
      }),
      badMimeRes
    );
    assert.strictEqual(badMimeRes.statusCode, 400, "Unsupported binary MIME must be rejected");

    const hugeFileRes = makeMockRes();
    await workspaceRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "library" },
        body: {
          action: "create_resource",
          title: "Huge PDF",
          mimeType: "application/pdf",
          sizeBytes: 15 * 1024 * 1024,
        },
      }),
      hugeFileRes
    );
    assert.strictEqual(hugeFileRes.statusCode, 400, "Files > 10 MB must be rejected");

    const createRes = makeMockRes();
    await workspaceRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "library" },
        body: {
          action: "create_resource",
          title: "Neuroplasticity Paper Notes",
          resourceType: "uploaded_file",
          mimeType: "text/markdown",
          textContent: "# Key Synaptic Findings\nHebbian learning strengthens active synapses.",
        },
      }),
      createRes
    );
    assert.strictEqual(createRes.statusCode, 201);
    const libId = createRes.body.resource.id;

    // Seed a research project and link library resource without creating a second library copy
    await memDb.doc("users/test_user_1/researchProjects/res_1").set({
      id: "res_1",
      uid: "test_user_1",
      name: "Neuroscience Research",
      sourceCount: 0,
    });
    const linkRes = makeMockRes();
    await workspaceRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "library" },
        body: {
          action: "link_to_project",
          id: libId,
          workspace: "research",
          projectId: "res_1",
          projectName: "Neuroscience Research",
        },
      }),
      linkRes
    );
    assert.strictEqual(linkRes.statusCode, 200);
    assert.strictEqual(linkRes.body.resource.linkedProjectRefs.length, 1);

    const linkedSource = await memDb.doc(`users/test_user_1/researchProjects/res_1/sources/lib_${libId}`).get();
    assert(linkedSource.exists, "Linked reference must be added to research project sources");
    assert.strictEqual(linkedSource.data().libraryResourceId, libId);

    const libListSnap = await memDb.collection("users/test_user_1/libraryResources").get();
    assert.strictEqual(libListSnap.size, 1, "Linking to project must NOT duplicate library resource");
  });

  await test("profile API persists universal profile fields and theme/AI preferences", async () => {
    const profRes = makeMockRes();
    await workspaceRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "profile" },
        body: {
          action: "update_profile",
          displayName: "Dr. Elena Vance",
          occupationRole: "Researcher / Scientist",
          primaryGoal: "Synthesize cognitive neuroscience findings",
        },
      }),
      profRes
    );
    assert.strictEqual(profRes.statusCode, 200);
    assert.strictEqual(profRes.body.profile.displayName, "Dr. Elena Vance");
    assert.strictEqual(profRes.body.profile.occupationRole, "Researcher / Scientist");

    const prefRes = makeMockRes();
    await workspaceRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "profile" },
        body: {
          action: "update_preferences",
          theme: "light",
          defaultWorkspace: "research",
          aiResponseStyle: "detailed",
          citationFormat: "apa",
        },
      }),
      prefRes
    );
    assert.strictEqual(prefRes.statusCode, 200);
    assert.strictEqual(prefRes.body.preferences.theme, "light");
    assert.strictEqual(prefRes.body.preferences.defaultWorkspace, "research");
    assert.strictEqual(prefRes.body.preferences.citationFormat, "apa");
  });

  await test("security isolation blocks cross-user reads/writes, foreign storagePath, and negative sizeBytes", async () => {
    // Seed a chat and library doc owned by test_user_1
    await memDb.doc("users/test_user_1/workspaceChats/chat_owned_1").set({
      id: "chat_owned_1",
      uid: "test_user_1",
      title: "Private Research Chat",
    });

    // Switch identity to test_user_2
    mockDecodedUser = { uid: "test_user_2", email: "other@learningallied.world" };

    const getRes = makeMockRes();
    await workspaceRouter(
      makeMockReq({ method: "GET", headers: { authorization: "Bearer ok" }, query: { domain: "research", id: "res_1" } }),
      getRes
    );
    assert.strictEqual(getRes.statusCode, 404, "Other user must not read user_1 research project");

    const getPlan = makeMockRes();
    await workspaceRouter(
      makeMockReq({ method: "GET", headers: { authorization: "Bearer ok" }, query: { domain: "planning", id: "plan_test_1" } }),
      getPlan
    );
    assert.strictEqual(getPlan.statusCode, 404, "Other user must not read user_1 plan");

    const getChat = makeMockRes();
    await workspaceRouter(
      makeMockReq({ method: "GET", headers: { authorization: "Bearer ok" }, query: { domain: "chat", id: "chat_owned_1" } }),
      getChat
    );
    assert.strictEqual(getChat.statusCode, 404, "Other user must not read user_1 chat");

    const pathHijack = makeMockRes();
    await workspaceRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "library" },
        body: {
          action: "create_resource",
          title: "Hijacked file",
          mimeType: "text/plain",
          sizeBytes: 20,
          storagePath: "users/test_user_1/library/secret.txt",
        },
      }),
      pathHijack
    );
    assert.strictEqual(pathHijack.statusCode, 403, "Binding another user storagePath must return 403");

    // Verify Windows Excel CSV MIME normalization and negative sizeBytes clamping in quota
    mockDecodedUser = { uid: "test_user_1", email: "researcher@learningallied.world" };
    await memDb.doc("users/test_user_1/libraryResources/corrupt_neg").set({
      id: "corrupt_neg",
      uid: "test_user_1",
      title: "Corrupt",
      sizeBytes: -9999999,
    });
    const csvRes = makeMockRes();
    await workspaceRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "library" },
        body: {
          action: "create_resource",
          title: "results.csv",
          fileName: "results.csv",
          mimeType: "application/vnd.ms-excel",
          textContent: "col1,col2\n1,2",
        },
      }),
      csvRes
    );
    assert.strictEqual(csvRes.statusCode, 201, "Windows Excel CSV MIME should normalize to text/csv");
    assert.strictEqual(csvRes.body.resource.mimeType, "text/csv");

    const listLibRes = makeMockRes();
    await workspaceRouter(
      makeMockReq({ method: "GET", headers: { authorization: "Bearer ok" }, query: { domain: "library" } }),
      listLibRes
    );
    assert(listLibRes.body.quota.usedBytes >= 0, "Quota usedBytes must never go negative");

    const rules = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
    const libRuleSection = rules.slice(rules.indexOf("match /libraryResources/{resourceId}"));
    const updateClause = libRuleSection.slice(libRuleSection.indexOf("allow update:"), libRuleSection.indexOf("allow delete:"));
    assert(updateClause.includes("10485760"), "libraryResources update rule must also enforce 10 MB sizeBytes ceiling");
    assert(updateClause.includes("storagePath"), "libraryResources update rule must guard storagePath prefix");
  });

  await test("Study onboarding routes back to Study Home on the Study subdomain", async () => {
    const onboardingSrc = fs.readFileSync(path.join(ROOT, "app/onboarding/page.tsx"), "utf8");
    assert(onboardingSrc.includes("getStudyUrl("), "Study onboarding completion should route via getStudyUrl('/home', ...)");
    assert(!onboardingSrc.includes('"/study"'), "Study onboarding must never target deprecated /study route");
  });

  await test("workspace chat send_stream exports resolveGeminiModel and streams SSE cleanly", async () => {
    const aiMod = require("./server/_ai");
    assert.strictEqual(typeof aiMod.resolveGeminiModel, "function", "server/_ai must export resolveGeminiModel");
    assert(String(aiMod.resolveGeminiModel()).trim().length > 0, "resolveGeminiModel must return non-empty model string");

    const aiServiceMod = require("./server/workspace/ai-service");
    assert.strictEqual(
      typeof aiServiceMod.resolveGeminiModel,
      "function",
      "server/workspace/ai-service must re-export resolveGeminiModel"
    );

    const origAiStream = aiMod.aiStream;
    aiMod.aiStream = async ({ onChunk, metaOut }) => {
      if (metaOut) {
        metaOut.provider = "gemini";
        metaOut.model = aiMod.resolveGeminiModel();
      }
      onChunk("Hello ");
      onChunk("world.");
    };

    try {
      for (const key of Object.keys(require.cache)) {
        if (key.includes(`${path.sep}server${path.sep}workspace${path.sep}`)) {
          delete require.cache[key];
        }
      }
      const freshRouter = require("./server/workspace/router");

      const createChatRes = makeMockRes();
      await freshRouter(
        makeMockReq({
          method: "POST",
          headers: { authorization: "Bearer ok" },
          query: { domain: "chat" },
          body: { action: "create_chat", title: "Stream Smoke Chat" },
        }),
        createChatRes
      );
      assert.strictEqual(createChatRes.statusCode, 201);
      const chatId = createChatRes.body.chat.id;

      const streamRes = makeMockRes();
      await freshRouter(
        makeMockReq({
          method: "POST",
          headers: { authorization: "Bearer ok" },
          query: { domain: "chat" },
          body: { action: "send_stream", chatId, question: "Say hello briefly." },
        }),
        streamRes
      );
      assert.strictEqual(streamRes.statusCode, 200, "send_stream must not return 500");
      const rawSse = streamRes.chunks.join("");
      assert(rawSse.includes('"event":"meta"'), "SSE must emit meta frame");
      assert(rawSse.includes("Hello "), "SSE must stream delta chunks");
      assert(rawSse.includes("[DONE]"), "SSE must terminate with [DONE]");
      assert(rawSse.includes('"provider":"gemini"'), "SSE must emit trailing provider/model metadata");
      const savedMsgs = await memDb.collection(`users/test_user_1/workspaceChats/${chatId}/messages`).get();
      assert.strictEqual(savedMsgs.size, 2, "Streaming chat turn must persist user and assistant messages");
    } finally {
      aiMod.aiStream = origAiStream;
      for (const key of Object.keys(require.cache)) {
        if (key.includes(`${path.sep}server${path.sep}workspace${path.sep}`)) {
          delete require.cache[key];
        }
      }
    }
  });

  await test("research add_source deduplicates sources, updates counts immediately, and delete_source unlinks Library refs", async () => {
    const freshRouter = require("./server/workspace/router");

    const projRes = makeMockRes();
    await freshRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "research" },
        body: { action: "create_project", name: "Dedup Check Project" },
      }),
      projRes
    );
    assert.strictEqual(projRes.statusCode, 201);
    const projectId = projRes.body.project.id;

    // Create a Library resource and attach it via add_source
    const libRes = makeMockRes();
    await freshRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "library" },
        body: {
          action: "create_resource",
          title: "Attention Is All You Need",
          resourceType: "link",
          url: "https://arxiv.org/abs/1706.03762",
        },
      }),
      libRes
    );
    assert.strictEqual(libRes.statusCode, 201);
    const libId = libRes.body.resource.id;

    // First save -> created (201), deduplicated: false, sourceCount: 1
    const add1 = makeMockRes();
    await freshRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "research" },
        body: {
          action: "add_source",
          projectId,
          title: "Attention Is All You Need",
          type: "paper",
          url: "https://arxiv.org/abs/1706.03762/",
          doi: "10.48550/arXiv.1706.03762",
          libraryResourceId: libId,
        },
      }),
      add1
    );
    assert.strictEqual(add1.statusCode, 201);
    assert.strictEqual(add1.body.deduplicated, false);
    assert.strictEqual(add1.body.project.sourceCount, 1);

    // Also link library resource metadata so delete_source can unlink it
    await memDb.doc(`users/test_user_1/libraryResources/${libId}`).update({
      linkedProjectRefs: [{ workspace: "research", projectId, projectName: "Dedup Check Project" }],
    });

    // Second save with trailing-slash / case URL variation -> 200 deduplicated: true, still 1 source
    const add2 = makeMockRes();
    await freshRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "research" },
        body: {
          action: "add_source",
          projectId,
          title: "Attention Is All You Need",
          type: "paper",
          url: "HTTPS://ARXIV.ORG/abs/1706.03762",
        },
      }),
      add2
    );
    assert.strictEqual(add2.statusCode, 200);
    assert.strictEqual(add2.body.deduplicated, true);
    assert.strictEqual(add2.body.source.id, add1.body.source.id);
    assert.strictEqual(add2.body.project.sourceCount, 1);

    // Third save matching DOI -> 200 deduplicated: true
    const add3 = makeMockRes();
    await freshRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "research" },
        body: {
          action: "add_source",
          projectId,
          title: "Duplicate by DOI",
          type: "paper",
          doi: "https://doi.org/10.48550/ARXIV.1706.03762",
        },
      }),
      add3
    );
    assert.strictEqual(add3.statusCode, 200);
    assert.strictEqual(add3.body.deduplicated, true);

    // Delete source -> returns updated project with sourceCount: 0 and unlinks Library resource
    const delRes = makeMockRes();
    await freshRouter(
      makeMockReq({
        method: "POST",
        headers: { authorization: "Bearer ok" },
        query: { domain: "research" },
        body: {
          action: "delete_source",
          projectId,
          sourceId: add1.body.source.id,
        },
      }),
      delRes
    );
    assert.strictEqual(delRes.statusCode, 200);
    assert.strictEqual(delRes.body.project.sourceCount, 0);

    const libAfterDel = await memDb.doc(`users/test_user_1/libraryResources/${libId}`).get();
    assert.strictEqual(
      (libAfterDel.data().linkedProjectRefs || []).length,
      0,
      "delete_source must clean linkedProjectRefs when no remaining source links it"
    );

    const researchViewSrc = fs.readFileSync(
      path.join(ROOT, "components/workspace/ResearchWorkspaceView.tsx"),
      "utf8"
    );
    assert(researchViewSrc.includes("savingCandidateKeys"), "Research UI must track per-item saving locks");
    assert(researchViewSrc.includes("deletingSourceIds"), "Research UI must track per-item removal locks");
    assert(researchViewSrc.includes("isSourceSaved"), "Research UI must guard candidate buttons against duplicate saves");
  });

  await test("Study SEO curriculum hierarchy, dedicated sitemap, and robots separation", async () => {
    const requiredCurriculumRoutes = [
      "lib/learning/curriculum/catalog-utils.ts",
      "app/curriculum/page.tsx",
      "app/curriculum/[country]/page.tsx",
      "app/curriculum/[country]/[track]/page.tsx",
      "app/curriculum/[country]/[track]/[subject]/page.tsx",
    ];
    for (const rel of requiredCurriculumRoutes) {
      assert(fs.existsSync(path.join(ROOT, rel)), `Missing curriculum SEO file: ${rel}`);
    }

    const sitemapSrc = fs.readFileSync(path.join(ROOT, "app/sitemap.ts"), "utf8");
    const robotsSrc = fs.readFileSync(path.join(ROOT, "app/robots.ts"), "utf8");
    const trackPageSrc = fs.readFileSync(
      path.join(ROOT, "app/curriculum/[country]/[track]/page.tsx"),
      "utf8"
    );

    assert(sitemapSrc.includes("STUDY_SITE_URL"), "sitemap.ts must emit Study subdomain URLs");
    assert(sitemapSrc.includes("/curriculum/"), "sitemap.ts must include public country/track/subject URLs");
    assert(!sitemapSrc.includes("/learning-hub"), "sitemap.ts must exclude auth-gated /learning-hub");
    assert(!sitemapSrc.includes("/arena"), "sitemap.ts must exclude auth-gated /arena");
    assert(robotsSrc.includes("`${STUDY_SITE_URL}/sitemap.xml`"), "robots.ts must point Study bots to Study sitemap");
    assert(robotsSrc.includes('"/learning-hub"'), "robots.ts must disallow auth-gated /learning-hub");
    assert(trackPageSrc.includes('"@context": "https://schema.org"'), "Curriculum track JSON-LD must include @context");
    assert(trackPageSrc.includes('variant="study"'), "Curriculum track page must render Study navigation/footer");
  });

  // Restore _admin cache cleanly
  if (origAdminModule) require.cache[adminPath] = origAdminModule;
  else delete require.cache[adminPath];

  console.log(`\nWorkspace Transformation Tests Complete: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Test runner fatal error:", err);
  process.exit(1);
});
