/**
 * Learning Allied — Skills Phase 1 Security, Reliability & Integration Test Suite
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { EventEmitter } = require("events");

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

function createMockRes() {
  const headers = {};
  const chunks = [];
  const res = {
    statusCode: 200,
    headers,
    chunks,
    setHeader(k, v) {
      headers[String(k).toLowerCase()] = v;
    },
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(obj) {
      res._json = obj;
      return res;
    },
    write(chunk) {
      chunks.push(String(chunk));
    },
    end() {
      res._ended = true;
      return res;
    },
  };
  return res;
}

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
  function makeSnap(id, data, ref) {
    return {
      id,
      ref,
      exists: data !== undefined,
      data: () => (data === undefined ? undefined : clone(data)),
    };
  }
  function docRef(docPath) {
    const id = docPath.split("/").pop();
    const ref = {
      id,
      path: docPath,
      collection: (sub) => colRef(`${docPath}/${sub}`),
      get: async () => makeSnap(id, store.get(docPath), ref),
      set: async (data, opts = {}) => {
        if (opts && opts.merge && store.has(docPath)) {
          store.set(docPath, { ...clone(store.get(docPath)), ...clone(data) });
        } else {
          store.set(docPath, clone(data));
        }
      },
      update: async (patch) => {
        if (!store.has(docPath)) throw new Error(`Doc not found: ${docPath}`);
        store.set(docPath, { ...clone(store.get(docPath)), ...clone(patch) });
      },
      delete: async () => {
        store.delete(docPath);
      },
    };
    return ref;
  }
  function colRef(colPath) {
    const filters = [];
    let lim = null;
    const query = {
      where(field, op, val) {
        filters.push({ field, op, val });
        return query;
      },
      orderBy() {
        return query;
      },
      limit(n) {
        lim = n;
        return query;
      },
      count() {
        return {
          get: async () => {
            const snap = await query.get();
            return { data: () => ({ count: snap.docs.length }) };
          },
        };
      },
      doc: (id) => docRef(`${colPath}/${id}`),
      get: async () => {
        const prefix = `${colPath}/`;
        const docs = [];
        for (const [k, val] of store.entries()) {
          if (!k.startsWith(prefix)) continue;
          const rest = k.slice(prefix.length);
          if (rest.includes("/")) continue;
          let ok = true;
          for (const f of filters) {
            if (f.op === "==" && val[f.field] !== f.val) ok = false;
          }
          if (ok) {
            docs.push(makeSnap(rest, val, docRef(k)));
          }
        }
        const sliced = lim ? docs.slice(0, lim) : docs;
        return { docs: sliced, empty: sliced.length === 0, size: sliced.length };
      },
    };
    return query;
  }
  return {
    store,
    doc: (p) => docRef(p),
    collection: (p) => colRef(p),
    runTransaction: async (fn) => {
      const tx = {
        get: (r) => r.get(),
        set: (r, d, o) => r.set(d, o),
        update: (r, d) => r.update(d),
      };
      return fn(tx);
    },
  };
}

async function run() {
  console.log("Learning Allied — Skills Phase 1 Security & Reliability Tests");

  await test("Skills catalog defines 4 pillars, 11 live categories, 14 paths (69 lessons), and matches curriculum-index.json", () => {
    const catalogSrc = fs.readFileSync(path.join(ROOT, "lib/skills/catalog.ts"), "utf8");
    const discoverySrc = fs.readFileSync(path.join(ROOT, "components/skills/SkillsDiscoveryClient.tsx"), "utf8");
    const catPageSrc = fs.readFileSync(path.join(ROOT, "app/skills/[category]/page.tsx"), "utf8");
    const studioTplSrc = fs.readFileSync(path.join(ROOT, "lib/skills/studio-templates.ts"), "utf8");
    const domainLabSrc = fs.readFileSync(path.join(ROOT, "components/skills/DomainInteractiveLab.tsx"), "utf8");
    const pathViewSrc = fs.readFileSync(path.join(ROOT, "components/skills/SkillPathViewClient.tsx"), "utf8");
    const lessonPageSrc = fs.readFileSync(path.join(ROOT, "app/skills/[category]/[path]/[lesson]/page.tsx"), "utf8");
    const indexJson = JSON.parse(
      fs.readFileSync(path.join(ROOT, "lib/skills/curriculum-index.json"), "utf8")
    );

    const pillarIds = [...catalogSrc.matchAll(/id:\s*"(build|ai-systems|design|growth)"/g)].map(
      (m) => m[1]
    );
    assert.strictEqual(new Set(pillarIds).size, 4);

    const catSlugs = [
      "programming",
      "artificial-intelligence",
      "data-science",
      "cybersecurity",
      "ai-productivity",
      "no-code-automation",
      "ui-ux-design",
      "graphic-design",
      "video-editing",
      "digital-marketing",
      "business-entrepreneurship",
    ];
    for (const slug of catSlugs) {
      assert(catalogSrc.includes(`slug: "${slug}"`), `Missing category slug: ${slug}`);
      if (slug !== "programming") {
        assert(domainLabSrc.includes(`categorySlug === "${slug}"`), `Missing DomainInteractiveLab for ${slug}`);
        assert(!studioTplSrc.includes(`"${slug}"`), `Code Studio templates must stay coding-only (found ${slug})`);
      }
      assert(indexJson[slug] && Object.keys(indexJson[slug]).length >= 1, `Missing curriculum index entry for ${slug}`);
    }

    assert(catPageSrc.includes('category.slug === "programming"'), "Category page must scope Code Studio strictly to programming");
    assert(pathViewSrc.includes('category.slug === "programming"'), "Path view must scope Code Studio strictly to programming");
    assert(lessonPageSrc.includes('category.slug === "programming"'), "Lesson topbar must scope Code Studio strictly to programming");

    const lessonEmbedSrc = fs.readFileSync(path.join(ROOT, "components/skills/LessonWorkspaceEmbed.tsx"), "utf8");
    const interactiveStudioSrc = fs.readFileSync(path.join(ROOT, "components/skills/LessonInteractiveStudio.tsx"), "utf8");
    assert(lessonEmbedSrc.includes('categoryId === "programming"'), "Code/output defaults must respect coding categories & SQL/JS runtimes");
    for (const [catSlug, pathObj] of Object.entries(indexJson)) {
      if (catSlug === "programming") continue;
      for (const [pSlug, lIds] of Object.entries(pathObj)) {
        if (pSlug === "sql-foundations") continue;
        for (const lid of lIds) {
          assert(interactiveStudioSrc.includes(`"${lid}":`), `Missing interactive visual lab spec for non-coding lesson ${lid}`);
        }
      }
    }

    assert(!catalogSrc.includes('status: "roadmap"'), "All 11 categories must be live");
    assert(!catalogSrc.includes("Coming Soon"), "No Coming Soon placeholder text allowed in catalog");
    assert(!discoverySrc.includes("Coming Soon"), "No Coming Soon badge allowed in discovery client");
    assert(!catPageSrc.includes("Coming Soon"), "No Coming Soon badge allowed in category page");

    const pathFiles = [
      "lib/skills/paths/web-development.ts",
      "lib/skills/paths/python.ts",
      "lib/skills/paths/javascript-algorithms.ts",
      "lib/skills/paths/sql-foundations.ts",
      "lib/skills/paths/build-tracks.ts",
      "lib/skills/paths/ai-automation-tracks.ts",
      "lib/skills/paths/design-tracks.ts",
      "lib/skills/paths/growth-tracks.ts",
    ];
    const pathIds = new Set();
    const indexLessonIds = [];
    let totalPaths = 0;
    for (const catObj of Object.values(indexJson)) {
      for (const [pathId, lessonList] of Object.entries(catObj)) {
        totalPaths += 1;
        pathIds.add(pathId);
        indexLessonIds.push(...lessonList);
      }
    }

    const allLessonIdsInSource = [];
    for (const rel of pathFiles) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      const lessonsMatches = [...src.matchAll(/^\s+id:\s*"((?:web|py|js|sql|ai|ds|sec|aip|nc|ux|gd|vid|mkt|biz)-[a-z0-9-]+)"/gm)]
        .map((m) => m[1])
        .filter((id) => !/-mod-\d+$/.test(id) && !pathIds.has(id));
      allLessonIdsInSource.push(...lessonsMatches);
    }

    assert.strictEqual(totalPaths, 14);
    assert.strictEqual(indexLessonIds.length, 69);
    assert.deepStrictEqual(allLessonIdsInSource.sort(), indexLessonIds.slice().sort());
  });

  await test("Host separation routes /skills strictly on main domain and SEO allows /skills while disallowing /skills/studio", () => {
    const hostSrc = fs.readFileSync(path.join(ROOT, "lib/workspace/host.ts"), "utf8");
    const robotsSrc = fs.readFileSync(path.join(ROOT, "app/robots.ts"), "utf8");
    const sitemapSrc = fs.readFileSync(path.join(ROOT, "app/sitemap.ts"), "utf8");
    const indexNowSrc = fs.readFileSync(path.join(ROOT, "app/api/indexnow/route.ts"), "utf8");

    assert(hostSrc.includes('"/skills"'), "MAIN_ONLY_PATHS must include /skills");
    assert(
      robotsSrc.includes('"/skills"') &&
        robotsSrc.includes('"/skills/studio"') &&
        robotsSrc.includes('"/skills/portfolio"'),
      "robots.ts must allow /skills and disallow /skills/studio and /skills/portfolio"
    );
    assert(sitemapSrc.includes("${baseUrl}/skills/${cat.slug}"));
    assert(!indexNowSrc.includes("/jee-preparation"), "www IndexNow must not submit study-redirecting URLs");
  });

  await test("Web bundler & Pyodide worker enforce CSP, output caps, isolated directories, and safe sandbox", () => {
    const bundlerSrc = fs.readFileSync(path.join(ROOT, "lib/skills/web-bundler.ts"), "utf8");
    const workerSrc = fs.readFileSync(path.join(ROOT, "public/workers/pyodide-worker.js"), "utf8");
    const lessonEmbed = fs.readFileSync(path.join(ROOT, "components/skills/LessonWorkspaceEmbed.tsx"), "utf8");
    const studioClient = fs.readFileSync(path.join(ROOT, "components/skills/CodeStudioPageClient.tsx"), "utf8");

    assert(bundlerSrc.includes("Content-Security-Policy"));
    assert(bundlerSrc.includes("default-src 'none'"));
    assert(bundlerSrc.includes('norm.includes("..")'));
    assert(bundlerSrc.includes("<\\\\/script") && bundlerSrc.includes("<\\\\!--"));
    assert(bundlerSrc.includes("MAX_LOGS = 100") && bundlerSrc.includes("MAX_MSG_LEN = 500"));
    assert(bundlerSrc.includes("buildSandboxedJsSrcdoc"));

    assert(workerSrc.includes("MAX_OUTPUT_CHARS = 65536"));
    assert(workerSrc.includes("/home/pyodide/run_"));
    assert(workerSrc.includes("shutil.rmtree"));
    assert(workerSrc.includes("handleSqlRun") && workerSrc.includes('sqlite3.connect(":memory:")'));

    assert(lessonEmbed.includes('sandbox="allow-scripts"') && !lessonEmbed.includes("allow-same-origin"));
    assert(lessonEmbed.includes('ev.origin !== "null"') && lessonEmbed.includes("ev.source !=="));
    assert(studioClient.includes('sandbox="allow-scripts"') && !studioClient.includes("allow-same-origin"));
    assert(studioClient.includes('ev.origin !== "null"') && studioClient.includes("ev.source !=="));
  });

  await test("Firestore rules lock skillProgress, skillProjects, and files to client read-only (server-authoritative)", () => {
    const rulesSrc = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
    const progressBlock = rulesSrc.slice(
      rulesSrc.indexOf("match /skillProgress/{pathId}"),
      rulesSrc.indexOf("match /skillProjects/{projectId}")
    );
    const projectsBlock = rulesSrc.slice(
      rulesSrc.indexOf("match /skillProjects/{projectId}"),
      rulesSrc.indexOf("match /entitlements/{userId}")
    );
    assert(progressBlock.includes("allow read: if isOwner(userId);"));
    assert(progressBlock.includes("allow create, update, delete: if false;"));
    assert(projectsBlock.includes("allow read: if isOwner(userId);"));
    assert(projectsBlock.includes("allow create, update, delete: if false;"));
  });

  await test("readJsonBody rejects oversized payloads with HTTP 413", async () => {
    const { readJsonBody } = require("./server/_shared");
    const emitter = new EventEmitter();
    const bigPromise = readJsonBody(emitter, { maxBytes: 100 });
    emitter.emit("data", Buffer.from("x".repeat(120)));
    emitter.emit("end");
    await assert.rejects(bigPromise, (err) => err && err.statusCode === 413);
  });

  await test("Skills router, progress validation, project quotas, and mentor quota/fencing behave securely", async () => {
    const commonPath = require.resolve("./server/workspace/common");
    const origCommon = require.cache[commonPath];
    const adminPath = require.resolve("./server/_admin");
    const origAdmin = require.cache[adminPath];
    const db = createInMemoryDb();

    let mentorAllowed = true;
    require.cache[adminPath] = {
      id: adminPath,
      filename: adminPath,
      loaded: true,
      exports: {
        adminSdk: () => ({ firestore: { FieldValue: { serverTimestamp: () => ({ __serverTimestamp: true }) } } }),
        firestore: () => db,
        verifyIdToken: async (tok) => (tok === "valid-token" ? { uid: "user_1", email: "u@example.com" } : null),
        checkAndIncrementChat: async () => ({ allowed: true }),
        getVerifiedEntitlement: async () => ({ plan: "free", bonusChats: 0 }),
        getSkillMentorQuota: async () => ({ plan: "free", usedToday: 2, limitToday: 20, remainingToday: 18 }),
        checkAndIncrementSkillMentor: async () =>
          mentorAllowed
            ? { allowed: true, quota: { plan: "free", usedToday: 3, limitToday: 20, remainingToday: 17 } }
            : {
                allowed: false,
                status: 429,
                quota: { plan: "free", usedToday: 20, limitToday: 20, remainingToday: 0 },
                error: "Daily AI Mentor allowance reached (20 turns today).",
              },
      },
    };
    delete require.cache[commonPath];

    const skillsRouter = require("./server/skills/router");
    const mentorHandler = require("./server/skills/mentor");

    // 1. Unauthenticated 401 checks
    const rUnauth1 = createMockRes();
    await skillsRouter({ method: "GET", query: { domain: "progress" }, headers: {}, socket: { remoteAddress: "1.1.1.1" } }, rUnauth1);
    assert.strictEqual(rUnauth1.statusCode, 401);

    const rUnauth2 = createMockRes();
    await mentorHandler({ method: "GET", query: {}, headers: {}, socket: { remoteAddress: "1.1.1.1" } }, rUnauth2);
    assert.strictEqual(rUnauth2.statusCode, 401);

    // 2. Reject fake/non-existent lessonId to block XP farming
    const rFakeLesson = createMockRes();
    await skillsRouter({
      method: "POST",
      query: { domain: "progress" },
      headers: { authorization: "Bearer valid-token" },
      body: { action: "complete_lesson", categoryId: "programming", pathId: "python", lessonId: "fake_xp_farm_1" },
      socket: { remoteAddress: "1.1.1.1" },
    }, rFakeLesson);
    assert.strictEqual(rFakeLesson.statusCode, 400);

    // 3. Valid lesson completion is idempotent even under concurrent calls
    const [rConc1, rConc2] = await Promise.all([
      (async () => {
        const res = createMockRes();
        await skillsRouter({
          method: "POST",
          query: { domain: "progress" },
          headers: { authorization: "Bearer valid-token" },
          body: { action: "complete_lesson", categoryId: "programming", pathId: "python", lessonId: "py-variables-types" },
          socket: { remoteAddress: "1.1.1.1" },
        }, res);
        return res;
      })(),
      (async () => {
        const res = createMockRes();
        await skillsRouter({
          method: "POST",
          query: { domain: "progress" },
          headers: { authorization: "Bearer valid-token" },
          body: { action: "complete_lesson", categoryId: "programming", pathId: "python", lessonId: "py-variables-types" },
          socket: { remoteAddress: "1.1.1.1" },
        }, res);
        return res;
      })(),
    ]);
    assert.strictEqual(rConc1.statusCode, 200);
    assert.strictEqual(rConc2.statusCode, 200);
    assert.strictEqual(rConc2._json.progress.xp, 25);
    assert.strictEqual(rConc2._json.progress.completedLessonIds.length, 1);

    // 3b. Completion works across newly added categories (e.g. Data Science & Graphic Design)
    const rDs = createMockRes();
    await skillsRouter({
      method: "POST",
      query: { domain: "progress" },
      headers: { authorization: "Bearer valid-token" },
      body: { action: "complete_lesson", categoryId: "data-science", pathId: "data-analytics-python", lessonId: "ds-csv-clean" },
      socket: { remoteAddress: "1.1.1.1" },
    }, rDs);
    assert.strictEqual(rDs.statusCode, 200);
    assert.strictEqual(rDs._json.progress.xp, 25);

    const rGd = createMockRes();
    await skillsRouter({
      method: "POST",
      query: { domain: "progress" },
      headers: { authorization: "Bearer valid-token" },
      body: { action: "complete_lesson", categoryId: "graphic-design", pathId: "graphic-design-svg-studio", lessonId: "gd-svg-grid" },
      socket: { remoteAddress: "1.1.1.1" },
    }, rGd);
    assert.strictEqual(rGd.statusCode, 200);
    assert.strictEqual(rGd._json.progress.xp, 25);

    // 4. Project validation: reject .. traversal, invalid categoryId, oversized file, and Free 15-project cap
    const rTraversal = createMockRes();
    await skillsRouter({
      method: "POST",
      query: { domain: "projects" },
      headers: { authorization: "Bearer valid-token" },
      body: {
        action: "create",
        title: "Escape",
        categoryId: "programming",
        runtimeType: "python",
        files: [{ path: "../escape.py", language: "python", content: "print(1)" }],
      },
      socket: { remoteAddress: "1.1.1.1" },
    }, rTraversal);
    assert.strictEqual(rTraversal.statusCode, 400);

    const rBadCat = createMockRes();
    await skillsRouter({
      method: "POST",
      query: { domain: "projects" },
      headers: { authorization: "Bearer valid-token" },
      body: {
        action: "create",
        title: "Bad Cat",
        categoryId: "unknown-cat",
        runtimeType: "python",
        files: [{ path: "main.py", language: "python", content: "print(1)" }],
      },
      socket: { remoteAddress: "1.1.1.1" },
    }, rBadCat);
    assert.strictEqual(rBadCat.statusCode, 400);

    for (let i = 0; i < 15; i++) {
      const rOk = createMockRes();
      await skillsRouter({
        method: "POST",
        query: { domain: "projects" },
        headers: { authorization: "Bearer valid-token" },
        body: {
          action: "create",
          title: `Proj ${i}`,
          categoryId: "programming",
          runtimeType: "python",
          entryFile: "../../ignored.py",
          files: [{ path: "main.py", language: "python", content: "print(1)" }],
        },
        socket: { remoteAddress: "1.1.1.1" },
      }, rOk);
      assert.strictEqual(rOk.statusCode, 201);
      assert.strictEqual(rOk._json.project.entryFile, "main.py");
      assert.strictEqual(rOk._json.project.isPublicPortfolio, false);
    }

    // 4b. Catalog endpoint & opt-in portfolio consent checks
    const rCatalog = createMockRes();
    await skillsRouter({ method: "GET", query: { domain: "catalog" }, headers: {}, socket: { remoteAddress: "1.1.1.1" } }, rCatalog);
    assert.strictEqual(rCatalog.statusCode, 200);
    assert.strictEqual(rCatalog._json.totalCategories, 11);
    assert.strictEqual(rCatalog._json.totalPaths, 14);
    assert.strictEqual(rCatalog._json.totalLessons, 69);

    // 4c. Completion & project creation for new SQL & JavaScript runtimes
    const rSqlDone = createMockRes();
    await skillsRouter({
      method: "POST",
      query: { domain: "progress" },
      headers: { authorization: "Bearer valid-token" },
      body: { action: "complete_lesson", categoryId: "data-science", pathId: "sql-foundations", lessonId: "sql-select-where" },
      socket: { remoteAddress: "1.1.1.1" },
    }, rSqlDone);
    assert.strictEqual(rSqlDone.statusCode, 200);
    assert.strictEqual(rSqlDone._json.progress.xp, 25);

    const rJsDone = createMockRes();
    await skillsRouter({
      method: "POST",
      query: { domain: "progress" },
      headers: { authorization: "Bearer valid-token" },
      body: { action: "complete_lesson", categoryId: "programming", pathId: "javascript-algorithms", lessonId: "js-functions-scope" },
      socket: { remoteAddress: "1.1.1.1" },
    }, rJsDone);
    assert.strictEqual(rJsDone.statusCode, 200);
    assert.strictEqual(rJsDone._json.progress.xp, 25);

    // Explicitly block opt-in portfolio without explicitConsent: true
    const listRes = createMockRes();
    await skillsRouter({ method: "GET", query: { domain: "projects" }, headers: { authorization: "Bearer valid-token" }, socket: { remoteAddress: "1.1.1.1" } }, listRes);
    const firstProjId = listRes._json.projects[0].id;
    const rNoConsent = createMockRes();
    await skillsRouter({
      method: "POST",
      query: { domain: "projects" },
      headers: { authorization: "Bearer valid-token" },
      body: { action: "set_portfolio_visibility", projectId: firstProjId, isPublicPortfolio: true },
      socket: { remoteAddress: "1.1.1.1" },
    }, rNoConsent);
    assert.strictEqual(rNoConsent.statusCode, 400);

    const rWithConsent = createMockRes();
    await skillsRouter({
      method: "POST",
      query: { domain: "projects" },
      headers: { authorization: "Bearer valid-token" },
      body: { action: "set_portfolio_visibility", projectId: firstProjId, isPublicPortfolio: true, explicitConsent: true },
      socket: { remoteAddress: "1.1.1.1" },
    }, rWithConsent);
    assert.strictEqual(rWithConsent.statusCode, 200);
    assert.strictEqual(rWithConsent._json.project.isPublicPortfolio, true);

    const rCap = createMockRes();
    await skillsRouter({
      method: "POST",
      query: { domain: "projects" },
      headers: { authorization: "Bearer valid-token" },
      body: {
        action: "create",
        title: "Proj 16",
        categoryId: "programming",
        runtimeType: "python",
        files: [{ path: "main.py", language: "python", content: "print(1)" }],
      },
      socket: { remoteAddress: "1.1.1.1" },
    }, rCap);
    assert.strictEqual(rCap.statusCode, 403);

    // 5. Mentor quota 429 & tag-breakout escaping & secret redaction
    mentorAllowed = false;
    const rQuotaHit = createMockRes();
    await mentorHandler({
      method: "POST",
      query: {},
      headers: { authorization: "Bearer valid-token" },
      body: { message: "Help me", context: { categoryId: "programming", runtimeType: "python" } },
      socket: { remoteAddress: "1.1.1.1" },
    }, rQuotaHit);
    assert.strictEqual(rQuotaHit.statusCode, 429);
    assert.strictEqual(rQuotaHit._json.quota.remainingToday, 0);

    const mentorCtxSrc = fs.readFileSync(path.join(ROOT, "lib/skills/mentor-context.ts"), "utf8");
    const mentorServerSrc = fs.readFileSync(path.join(ROOT, "server/skills/mentor.js"), "utf8");
    assert(mentorCtxSrc.includes("AIza") && mentorCtxSrc.includes("REDACTED_GOOGLE_KEY"));
    assert(mentorCtxSrc.includes("withoutComments"), "HTML diagnostics must ignore HTML comments");
    assert(mentorServerSrc.includes("escapeFenceTags") && mentorServerSrc.includes("<workspace_code_untrusted"));

    if (origCommon) require.cache[commonPath] = origCommon;
    if (origAdmin) require.cache[adminPath] = origAdmin;
  });

  console.log(`\nSkills Phase 1 Tests Complete: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

run();
