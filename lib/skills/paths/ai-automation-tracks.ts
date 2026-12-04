import type { SkillPath } from "../types";

export const AI_PRODUCTIVITY_PATH: SkillPath = {
  id: "prompt-engineering-lab",
  slug: "prompt-engineering-lab",
  categoryId: "ai-productivity",
  title: "Structured Prompt Engineering & Verification",
  subtitle:
    "Compose Role/Context/Constraint prompts, validate JSON output schemas, build few-shot classifiers, and audit factual claims interactively.",
  description:
    "Move from vague trial-and-error chat messages to reliable, reusable AI prompt engineering. Test live prompt builders, JSON schema validators, and hallucination audits inside your browser.",
  level: "Beginner to Intermediate",
  estimatedHours: 3.5,
  runtimeType: "web",
  isLive: true,
  objectives: [
    "Structure prompts cleanly into Role, Context, Constraints, and Output Format.",
    "Validate AI-generated JSON responses against strict required schemas.",
    "Author consistent few-shot input/output exemplars.",
    "Flag unsupported numeric claims against grounded source documents.",
  ],
  prerequisites: ["No coding background required—clear guided JS/JSON exercises."],
  modules: [
    {
      id: "aip-mod-1",
      title: "Module 1: Prompt Architecture & JSON Schemas",
      level: "beginner",
      description: "Design reliable instructions and enforce machine-readable outputs.",
      lessonSlugs: ["role-context-constraints-builder", "json-schema-output-validator"],
    },
    {
      id: "aip-mod-2",
      title: "Module 2: Few-Shot Classification & Grounding Audits",
      level: "intermediate",
      description: "Guide tone with exemplars and catch unsupported factual claims.",
      lessonSlugs: ["few-shot-classification-tester", "citation-hallucination-auditor"],
    },
  ],
  lessons: [
    {
      id: "aip-prompt-builder",
      slug: "role-context-constraints-builder",
      moduleId: "aip-mod-1",
      moduleTitle: "Module 1: Prompt Architecture & JSON Schemas",
      level: "beginner",
      title: "Interactive Role, Context & Constraint Compiler",
      summary: "Assemble a 4-part structured prompt template and inspect the compiled prompt live.",
      estimatedMinutes: 10,
      runtimeType: "web",
      objectives: [
        "Combine `role`, `context`, `constraints`, and `format` into a single clear prompt.",
      ],
      explanationBlocks: [
        {
          heading: "The 4 building blocks of dependable prompts",
          paragraphs: [
            "Ambiguous prompts produce generic answers. Separating Role (`Who`), Context (`Background`), Constraints (`Guardrails`), and Format (`JSON / bullets`) makes prompts reusable across models.",
          ],
        },
      ],
      commonMistakes: ["Mixing output constraints inside random paragraphs where models miss them."],
      challengePrompt:
        "Use the Interactive Prompt Builder controls to fill in Role, Context, a Constraint rule, and choose an Output Format, then click Check Step ▶.",
      hints: ["Enter a guardrail sentence in Constraints and pick a Format from the dropdown."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Prompt Compiler</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>Structured Prompt Preview</h1>
  <pre id="compiled" style="background:#1e293b;padding:16px;border-radius:10px;white-space:pre-wrap;"></pre>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.compilePrompt = function compilePrompt(cfg) {
  // TODO: return formatted string with ROLE:, CONTEXT:, CONSTRAINTS:, and FORMAT:
  return cfg.context || "";
};

document.querySelector("#compiled").textContent = window.compilePrompt({
  role: "Senior Python Mentor",
  context: "Student is debugging a loop off-by-one error.",
  constraints: "Give 1 concise hint without spoilers.",
  format: "2 short bullet points",
});`,
        },
      ],
      checks: [
        {
          id: "chk-prompt-sec",
          label: "Compiled output contains ROLE:, CONTEXT:, CONSTRAINTS:, FORMAT:",
          type: "web_js_eval",
          expression: `(() => { const s = window.compilePrompt({role:"A",context:"B",constraints:"C",format:"D"}); return s.includes("ROLE:") && s.includes("CONTEXT:") && s.includes("CONSTRAINTS:") && s.includes("FORMAT:"); })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "aip-json-schema",
      slug: "json-schema-output-validator",
      moduleId: "aip-mod-1",
      moduleTitle: "Module 1: Prompt Architecture & JSON Schemas",
      level: "beginner",
      title: "JSON Output Schema Validator",
      summary: "Parse raw LLM text safely and verify required fields (`summary`, `priority`, `tags`).",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: [
        "Guard `JSON.parse()` cleanly and verify required string/array keys.",
      ],
      explanationBlocks: [
        {
          heading: "Why apps validate AI JSON outputs before saving",
          paragraphs: [
            "Language models occasionally omit fields or wrap JSON in extra text. Always parse safely and validate key types before passing results downstream.",
          ],
        },
      ],
      commonMistakes: ["Assuming `JSON.parse` guarantees required keys exist."],
      challengePrompt:
        "Turn on all three structured JSON Schema validation rules (summary text, priority allowlist, and tags array), then click Check Step ▶.",
      hints: ["Check both the Priority allowlist toggle and the Tags array toggle so invalid fields are blocked."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>AI JSON Validator</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>AI JSON Schema Validator</h1>
  <pre id="out"></pre>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.validateAiJson = function validateAiJson(rawText) {
  // TODO: parse JSON safely and validate summary, priority, and tags
  return { valid: false, error: "Not implemented" };
};

const sample = JSON.stringify({ summary: "Fix login timeout", priority: "high", tags: ["auth", "bug"] });
document.querySelector("#out").textContent = JSON.stringify(window.validateAiJson(sample), null, 2);`,
        },
      ],
      checks: [
        {
          id: "chk-ai-json-valid",
          label: "Accepts valid object and rejects malformed/missing priority",
          type: "web_js_eval",
          expression: `window.validateAiJson('{"summary":"Ok","priority":"high","tags":["ui"]}').valid === true && window.validateAiJson('{"summary":"Ok","priority":"urgent","tags":[]}').valid === false && window.validateAiJson('not json').valid === false`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "aip-few-shot",
      slug: "few-shot-classification-tester",
      moduleId: "aip-mod-2",
      moduleTitle: "Module 2: Few-Shot Classification & Grounding Audits",
      level: "intermediate",
      title: "Few-Shot Ticket Classifier",
      summary: "Design consistent labeled examples and classify incoming support requests cleanly.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Route support text cleanly into `billing`, `technical`, or `account` categories."],
      explanationBlocks: [
        {
          heading: "Teaching format and boundaries through examples",
          paragraphs: [
            "Few-shot prompting pairs 2-5 real input->label examples with clear decision boundaries so classifications stay predictable.",
          ],
        },
      ],
      commonMistakes: ["Leaving label names inconsistent (`Billing` vs `billing`)."],
      challengePrompt:
        "Route each sample support ticket to its right label (`billing`, `technical`, or `account`) using the Classifier dropdowns, then click Check Step ▶.",
      hints: ["Duplicate invoice -> billing; App crash error -> technical; Update profile email -> account."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Ticket Classifier</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>Few-Shot Ticket Router</h1>
  <ul id="tickets"></ul>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.classifyTicket = function classifyTicket(text) {
  const t = String(text || "").toLowerCase();
  // TODO: return "billing", "technical", or "account"
  return "account";
};

const inbox = [
  "My invoice shows a duplicate charge",
  "Python runner throws crash error on import",
  "Please update my display email",
];
document.querySelector("#tickets").innerHTML = inbox
  .map((msg) => \`<li>[\${window.classifyTicket(msg)}] \${msg}</li>\`)
  .join("");`,
        },
      ],
      checks: [
        {
          id: "chk-classify",
          label: "Classifies billing, technical, and account tickets accurately",
          type: "web_js_eval",
          expression: `window.classifyTicket("Need invoice refund") === "billing" && window.classifyTicket("App crash error") === "technical" && window.classifyTicket("Reset my username") === "account"`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "aip-citation-audit",
      slug: "citation-hallucination-auditor",
      moduleId: "aip-mod-2",
      moduleTitle: "Module 2: Few-Shot Classification & Grounding Audits",
      level: "intermediate",
      title: "Fact-Checking & Citation Grounding Audit",
      summary: "Verify that AI draft numbers appear in retrieved source facts and flag invented claims.",
      estimatedMinutes: 14,
      runtimeType: "web",
      objectives: ["Detect ungrounded statistics in AI drafts compared against source text."],
      explanationBlocks: [
        {
          heading: "Catching hallucinated numbers before publishing",
          paragraphs: [
            "Even fluent AI summaries sometimes invent percentages or dates. Checking extracted numeric facts against source material catches subtle hallucinations automatically.",
          ],
        },
      ],
      commonMistakes: ["Trusting polished phrasing without auditing quoted numbers."],
      challengePrompt:
        "Compare the Trusted Source card with the draft claims and toggle flags on the two unverified numbers ('99' and '40%'), then click Check Step ▶.",
      hints: ["Only '11 categories' appears in the trusted source — flag both '99' and '40%'."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Hallucination Auditor</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>Citation &amp; Number Grounding Audit</h1>
  <pre id="audit"></pre>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.findUngroundedNumbers = function findUngroundedNumbers(sourceText, draftText) {
  // TODO: return numbers in draftText that are NOT present in sourceText
  return [];
};

const src = "Learning Allied offers 11 skill categories and 20 free daily mentor chats.";
const draft = "Learning Allied offers 11 skill categories and 99 free chats with a 40% discount.";
document.querySelector("#audit").textContent = "Flagged claims: " + JSON.stringify(window.findUngroundedNumbers(src, draft));`,
        },
      ],
      checks: [
        {
          id: "chk-hallucination",
          label: "Flags invented numbers ('99', '40%') while keeping verified '11'",
          type: "web_js_eval",
          expression: `(() => { const f = window.findUngroundedNumbers("Has 11 tracks and 20 chats", "Has 11 tracks and 99 chats"); return f.includes("99") && !f.includes("11"); })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
  ],
  faqs: [],
  updatedAt: "2026-12-03",
};

export const NO_CODE_AUTOMATION_PATH: SkillPath = {
  id: "workflow-automation-lab",
  slug: "workflow-automation-lab",
  categoryId: "no-code-automation",
  title: "Visual Workflow & Webhook Automation Lab",
  subtitle:
    "Parse incoming webhook JSON, route conditional branches, enforce retry fallbacks, and inspect visual flow outputs live.",
  description:
    "Master the core logic behind Zapier, Make, n8n, and event-driven automation tools. Wire triggers, JSON data mappers, conditional routers, and resilient error handling in live visual sandboxes.",
  level: "Beginner to Intermediate",
  estimatedHours: 3.5,
  runtimeType: "web",
  isLive: true,
  objectives: [
    "Normalize incoming webhook payloads into clean downstream CRM objects.",
    "Route leads using priority thresholds and conditional branching.",
    "Handle missing payload attributes safely with fallback defaults.",
    "Chain multi-step filter -> transform -> digest nodes visually.",
  ],
  prerequisites: ["Basic familiarity with JSON key/value objects."],
  modules: [
    {
      id: "nc-mod-1",
      title: "Module 1: Webhooks & Conditional Routers",
      level: "beginner",
      description: "Clean raw webhooks and route workflows across branches.",
      lessonSlugs: ["webhook-payload-parser", "conditional-lead-router"],
    },
    {
      id: "nc-mod-2",
      title: "Module 2: Resilient Fallbacks & Multi-Step Pipelines",
      level: "intermediate",
      description: "Handle missing inputs cleanly and render multi-step summary nodes.",
      lessonSlugs: ["retry-and-error-guardrails", "multi-step-digest-workflow"],
    },
  ],
  lessons: [
    {
      id: "nc-webhook-map",
      slug: "webhook-payload-parser",
      moduleId: "nc-mod-1",
      moduleTitle: "Module 1: Webhooks & Conditional Routers",
      level: "beginner",
      title: "Webhook Payload Mapper",
      summary: "Normalize a nested signup webhook into a flat `{ fullName, email, plan }` object.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Flatten nested webhook JSON and trim whitespace cleanly."],
      explanationBlocks: [
        {
          heading: "Every automation starts by normalizing webhook fields",
          paragraphs: [
            "Forms and payment tools emit deeply nested JSON. Mapping fields cleanly into standardized names prevents downstream steps from breaking.",
          ],
        },
      ],
      commonMistakes: ["Forgetting `.trim()` or lowercase normalization on email addresses."],
      challengePrompt:
        "Turn on both cleanup toggles (`Trim extra spaces on Full Name` and `Lowercase Email automatically`) and inspect the clean CRM output card.",
      hints: ["Check both cleanup toggles in the Webhook Mapper panel and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Webhook Mapper</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>Webhook -> CRM Mapper</h1>
  <pre id="mapped"></pre>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.mapWebhookLead = function mapWebhookLead(payload) {
  // TODO: return { fullName, email, plan }
  return { fullName: "", email: "", plan: "free" };
};

const incoming = { contact: { name: "  Maya Patel ", email: " MAYA@Example.com " }, meta: { tier: "pro" } };
document.querySelector("#mapped").textContent = JSON.stringify(window.mapWebhookLead(incoming), null, 2);`,
        },
      ],
      checks: [
        {
          id: "chk-nc-map",
          label: "Maps trimmed name, lowercase email, and plan",
          type: "web_js_eval",
          expression: `(() => { const m = window.mapWebhookLead({ contact: { name: " Alex ", email: "A@B.COM " }, meta: { tier: "pro" } }); return m.fullName === "Alex" && m.email === "a@b.com" && m.plan === "pro"; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "nc-router",
      slug: "conditional-lead-router",
      moduleId: "nc-mod-1",
      moduleTitle: "Module 1: Webhooks & Conditional Routers",
      level: "beginner",
      title: "Conditional Branch Router Node",
      summary: "Route incoming accounts into `enterprise`, `priority`, or `self-serve` queues.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Evaluate threshold branches cleanly without overlapping conditions."],
      explanationBlocks: [
        {
          heading: "Ordering branches from strictest to broadest",
          paragraphs: [
            "Workflow routers test top branches first. Evaluating `teamSize >= 50` before `teamSize >= 10` prevents high-value leads from falling into standard queues.",
          ],
        },
      ],
      commonMistakes: ["Putting smaller thresholds first so `>= 50` leads match `>= 10` prematurely."],
      challengePrompt:
        "Set the Enterprise threshold <= 50 seats and turn on Priority routing for Annual plans so 75-seat teams route cleanly.",
      hints: ["Slide Enterprise Threshold down to 50 (or less) and enable the Annual priority toggle."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Flow Router</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>Conditional Lead Router</h1>
  <pre id="flow"></pre>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.routeLead = function routeLead(teamSize, isAnnual) {
  // TODO: route to "enterprise", "priority", or "self-serve"
  return "self-serve";
};

document.querySelector("#flow").textContent = [
  "75 seats -> " + window.routeLead(75, false),
  "15 seats -> " + window.routeLead(15, false),
  "2 seats monthly -> " + window.routeLead(2, false),
].join("\\n");`,
        },
      ],
      checks: [
        {
          id: "chk-nc-route",
          label: "Routes 75->enterprise, 15->priority, annual->priority, 2->self-serve",
          type: "web_js_eval",
          expression: `window.routeLead(75, false) === "enterprise" && window.routeLead(15, false) === "priority" && window.routeLead(2, true) === "priority" && window.routeLead(2, false) === "self-serve"`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "nc-guardrails",
      slug: "retry-and-error-guardrails",
      moduleId: "nc-mod-2",
      moduleTitle: "Module 2: Resilient Fallbacks & Multi-Step Pipelines",
      level: "intermediate",
      title: "Missing Field Guardrails & Dead-Letter Fallback",
      summary: "Separate valid automation items from malformed items with clear error reasons.",
      estimatedMinutes: 12,
      runtimeType: "web",
      objectives: ["Return `{ processed, deadLetter }` queues without halting batch runs."],
      explanationBlocks: [
        {
          heading: "Keeping batches moving when 1 item is bad",
          paragraphs: [
            "Instead of crashing a 500-item sync on one broken row, resilient automations route bad records into a dead-letter queue for inspection.",
          ],
        },
      ],
      commonMistakes: ["Throwing an uncaught error on the first missing email."],
      challengePrompt:
        "Enable `'@'` email validation and Dead-Letter queuing so broken records isolate cleanly without halting valid items.",
      hints: ["Turn on both toggles and click Check Step ▶."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Dead-Letter Guardrail</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>Workflow Error Guardrails</h1>
  <pre id="batch"></pre>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.partitionBatch = function partitionBatch(items) {
  // TODO: split items with valid '@' email into processed, rest into deadLetter
  return { processed: [], deadLetter: [] };
};

const batch = [{ id: 1, email: "ok@team.io" }, { id: 2, email: "" }, { id: 3, email: "bad-email" }];
document.querySelector("#batch").textContent = JSON.stringify(window.partitionBatch(batch), null, 2);`,
        },
      ],
      checks: [
        {
          id: "chk-nc-deadletter",
          label: "Separates valid emails into processed and bad entries into deadLetter",
          type: "web_js_eval",
          expression: `(() => { const r = window.partitionBatch([{id:1,email:"a@b.c"},{id:2,email:"oops"}]); return r.processed.length === 1 && r.deadLetter.length === 1; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
    {
      id: "nc-digest",
      slug: "multi-step-digest-workflow",
      moduleId: "nc-mod-2",
      moduleTitle: "Module 2: Resilient Fallbacks & Multi-Step Pipelines",
      level: "intermediate",
      title: "Multi-Step Visual Digest Pipeline",
      summary: "Filter urgent events, format message lines, and render the live visual workflow state.",
      estimatedMinutes: 14,
      runtimeType: "web",
      objectives: ["Chain Filter -> Transform -> Render steps in an interactive pipeline preview."],
      explanationBlocks: [
        {
          heading: "Composing multi-step automations cleanly",
          paragraphs: [
            "Every visual automation boils down to Trigger -> Filter -> Map -> Output Action. Inspecting intermediate state at each node makes debugging effortless.",
          ],
        },
      ],
      commonMistakes: ["Mutating source events directly instead of producing clean digest strings."],
      challengePrompt:
        "Turn on Urgent-Only filtering and the `[TYPE]` badge formatter, then click Check Step ▶.",
      hints: ["Enable both pipeline toggles so INFO noise disappears."],
      starterFiles: [
        {
          path: "index.html",
          language: "html",
          content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Digest Workflow</title></head>
<body style="font-family:system-ui;background:#0f172a;color:#f8fafc;padding:24px;">
  <h1>Daily Urgent Digest Node</h1>
  <ul id="digestList"></ul>
  <script src="./app.js"></script>
</body>
</html>`,
        },
        {
          path: "app.js",
          language: "javascript",
          content: `window.buildUrgentDigest = function buildUrgentDigest(events) {
  // TODO: filter urgent === true and format "[type] title"
  return [];
};

const feed = [
  { type: "ALERT", title: "Disk usage at 91%", urgent: true },
  { type: "INFO", title: "Daily backup ok", urgent: false },
  { type: "BILLING", title: "Invoice overdue", urgent: true },
];
const lines = window.buildUrgentDigest(feed);
document.querySelector("#digestList").innerHTML = lines.map((l) => \`<li>\${l}</li>\`).join("");`,
        },
      ],
      checks: [
        {
          id: "chk-nc-digest",
          label: "Builds '[type] title' lines only for urgent events",
          type: "web_js_eval",
          expression: `(() => { const d = window.buildUrgentDigest([{type:"A",title:"One",urgent:true},{type:"B",title:"Two",urgent:false}]); return d.length === 1 && d[0] === "[A] One"; })()`,
        },
      ],
      faqs: [],
      updatedAt: "2026-12-03",
    },
  ],
  faqs: [],
  updatedAt: "2026-12-03",
};
