/**
 * JARVIS Multi-Agent Tool Registry & Permission Enforcement
 *
 * Enforces:
 *   - Per-agent strict tool allowlists
 *   - Authenticated user & task ownership verification
 *   - Explicit user-approval gating for sensitive external/mutating actions
 *   - Structured audit log records (in task + optional store sink)
 *   - Reuse of existing Learning Allied tools & web research (no duplication)
 */

const { APPROVAL_REQUIRED_ACTIONS } = require("./constants");
const { newId, clip, clipInline } = require("../../workspace/common");

/**
 * Safe recursive-descent arithmetic parser supporting +, -, *, /, %, ^, and parentheses.
 * NEVER uses eval() or Function(). Enforces strict depth, token, and exponent bounds.
 */
function safeCalculate(expression) {
  const raw = String(expression || "").trim();
  if (!raw || raw.length > 160) {
    throw new Error("Calculation expression is missing or too long.");
  }
  if (!/^[0-9+\-*/().%\s^]+$/.test(raw)) {
    throw new Error("Only numeric arithmetic expressions are allowed.");
  }

  const tokens = [];
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      let dotSeen = false;
      while (i < raw.length && /[0-9.]/.test(raw[i])) {
        if (raw[i] === ".") {
          if (dotSeen) throw new Error("Invalid number literal.");
          dotSeen = true;
        }
        numStr += raw[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error("Numeric literal overflow.");
      tokens.push({ type: "num", value: val });
      continue;
    }
    if ("+-*/()%^".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    throw new Error(`Unexpected character: ${ch}`);
  }

  if (tokens.length > 80) {
    throw new Error("Expression complexity limit exceeded.");
  }

  let pos = 0;
  let depth = 0;
  const MAX_DEPTH = 12;
  const peek = () => tokens[pos] || null;
  const consume = () => tokens[pos++];

  function parseExpr() {
    let left = parseTerm();
    while (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    while (peek()?.type === "op" && (peek().value === "*" || peek().value === "/" || peek().value === "%")) {
      const op = consume().value;
      const right = parsePower();
      if ((op === "/" || op === "%") && right === 0) {
        throw new Error("Division by zero.");
      }
      left = op === "*" ? left * right : op === "/" ? left / right : left % right;
    }
    return left;
  }

  function parsePower() {
    const base = parseUnary();
    if (peek()?.type === "op" && peek().value === "^") {
      consume();
      const exp = parsePower();
      if (Math.abs(exp) > 100 || (Math.abs(base) > 1e6 && exp > 4)) {
        throw new Error("Exponent exceeds safe computational bounds.");
      }
      const out = Math.pow(base, exp);
      if (!Number.isFinite(out)) throw new Error("Exponentiation overflow.");
      return out;
    }
    return base;
  }

  function parseUnary() {
    if (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const val = parseUnary();
      return op === "-" ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of expression.");
    if (tok.type === "num") {
      consume();
      return tok.value;
    }
    if (tok.type === "op" && tok.value === "(") {
      depth++;
      if (depth > MAX_DEPTH) throw new Error("Parentheses nesting too deep.");
      consume();
      const val = parseExpr();
      if (peek()?.type !== "op" || peek().value !== ")") {
        throw new Error("Unclosed parenthesis.");
      }
      consume();
      depth--;
      return val;
    }
    throw new Error("Invalid syntax in expression.");
  }

  const result = parseExpr();
  if (pos < tokens.length) {
    throw new Error("Unexpected trailing tokens in expression.");
  }
  if (typeof result !== "number" || !Number.isFinite(result)) {
    throw new Error("Expression did not evaluate to a finite number.");
  }
  return { expression: raw, result: Number(result.toFixed(8)) };
}

function analyzeDatasetRows(rows = []) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { rowCount: 0, numericColumns: {}, summary: "No data rows supplied." };
  }
  const numericColumns = {};
  const keys = new Set();
  for (const row of rows) {
    if (row && typeof row === "object") {
      Object.keys(row).forEach((k) => keys.add(k));
    }
  }
  for (const key of keys) {
    const nums = rows
      .map((r) => (r && typeof r === "object" ? Number(r[key]) : NaN))
      .filter((n) => Number.isFinite(n));
    if (nums.length > 0) {
      const sum = nums.reduce((a, b) => a + b, 0);
      const mean = sum / nums.length;
      const sorted = [...nums].sort((a, b) => a - b);
      const min = sorted[0];
      const max = sorted[sorted.length - 1];
      const median =
        sorted.length % 2 === 1
          ? sorted[(sorted.length - 1) / 2]
          : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
      numericColumns[key] = {
        count: nums.length,
        sum: Number(sum.toFixed(4)),
        mean: Number(mean.toFixed(4)),
        median: Number(median.toFixed(4)),
        min,
        max,
      };
    }
  }
  return { rowCount: rows.length, numericColumns };
}

function buildChartSpec({ type = "bar", title = "", labels = [], series = [] } = {}) {
  const allowedTypes = new Set(["bar", "line", "pie", "scatter", "area"]);
  return {
    chartType: allowedTypes.has(type) ? type : "bar",
    title: clipInline(title || "Chart", 120),
    labels: Array.isArray(labels) ? labels.slice(0, 50).map((l) => clipInline(String(l), 40)) : [],
    series: Array.isArray(series)
      ? series.slice(0, 6).map((s) => ({
          name: clipInline(String(s?.name || "Series"), 60),
          values: Array.isArray(s?.values) ? s.values.slice(0, 50).map((v) => Number(v) || 0) : [],
        }))
      : [],
  };
}

/**
 * Default tool registry. External/existing JARVIS tools are lazy-loaded to avoid
 * pulling Firestore/provider dependencies during isolated unit tests.
 */
const DEFAULT_TOOLS = {
  calculate: {
    name: "calculate",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ args }) => safeCalculate(args?.expression),
  },
  analyze_dataset: {
    name: "analyze_dataset",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ args }) => analyzeDatasetRows(args?.rows),
  },
  build_chart_spec: {
    name: "build_chart_spec",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ args }) => buildChartSpec(args),
  },
  draft_document: {
    name: "draft_document",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ args }) => ({
      title: clipInline(args?.title || "Draft", 140),
      format: clipInline(args?.format || "markdown", 24),
      content: clip(args?.content || "", 8000),
      status: "draft_only",
    }),
  },
  analyze_code: {
    name: "analyze_code",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ args }) => ({
      language: clipInline(args?.language || "unknown", 32),
      charCount: String(args?.code || "").length,
      lineCount: String(args?.code || "").split(/\r?\n/).length,
      mode: "static_read_only",
    }),
  },
  verify_evidence: {
    name: "verify_evidence",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ args }) => {
      const claims = Array.isArray(args?.claims) ? args.claims : [];
      const evidence = Array.isArray(args?.evidence) ? args.evidence : [];
      return {
        claimCount: claims.length,
        evidenceCount: evidence.length,
        unbackedCount: Math.max(0, claims.length - evidence.length),
      };
    },
  },
  prepare_plan_proposal: {
    name: "prepare_plan_proposal",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ args }) => ({
      status: "proposal_only",
      requiresUserApproval: true,
      title: clipInline(args?.title || "Proposed Plan", 140),
      steps: Array.isArray(args?.steps) ? args.steps.slice(0, 10) : [],
    }),
  },
  web_search: {
    name: "web_search",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ args }) => {
      const { runWebResearch } = require("../../_web-research");
      const query = clipInline(args?.query || "", 240);
      if (!query) throw new Error("Search query is required.");
      const res = await runWebResearch(query, { maxSources: 5 });
      return {
        query,
        sources: Array.isArray(res?.sources)
          ? res.sources.slice(0, 5).map((s) => ({
              title: s.title || "",
              url: s.url || "",
              snippet: clip(s.snippet || "", 320),
              publishedAt: s.publishedAt || s.date || null,
            }))
          : [],
        contextBlock: clip(res?.contextBlock || res?.fencedContext || "", 3500),
      };
    },
  },
  search_research: {
    name: "search_research",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ uid, args }) => {
      const researchAdapter = require("../adapters/research");
      return researchAdapter.searchResearch(uid, clipInline(args?.query || "", 200), { limit: 5 });
    },
  },
  search_library: {
    name: "search_library",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ uid, args }) => {
      const libraryAdapter = require("../adapters/library");
      return libraryAdapter.searchLibrary(uid, clipInline(args?.query || "", 200), { limit: 5 });
    },
  },
  get_user_plans: {
    name: "get_user_plans",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ uid, args }) => {
      const plansAdapter = require("../adapters/plans");
      return plansAdapter.listPlans(uid, { status: args?.status });
    },
  },
  get_dashboard_summary: {
    name: "get_dashboard_summary",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ uid }) => {
      const dashboardAdapter = require("../adapters/dashboard");
      return dashboardAdapter.getDashboardSummary(uid, {});
    },
  },
  get_recommendations: {
    name: "get_recommendations",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ uid }) => {
      const { generateRecommendations } = require("../recommendations");
      return generateRecommendations(uid, {});
    },
  },
  universal_search: {
    name: "universal_search",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ uid, args }) => {
      const { universalSearch } = require("../search");
      return universalSearch(uid, clipInline(args?.query || "", 200), {});
    },
  },
  query_memory: {
    name: "query_memory",
    requiresApproval: false,
    riskLevel: "safe",
    execute: async ({ uid, args }) => {
      const memoryAdapter = require("../adapters/memory");
      return memoryAdapter.getRelevantMemoriesForJarvis(uid, clipInline(args?.query || "", 200), { maxItems: 6 });
    },
  },
  // Sensitive actions — always approval-gated
  send_email: { name: "send_email", requiresApproval: true, riskLevel: "high", execute: async () => ({ status: "awaiting_approval" }) },
  send_message: { name: "send_message", requiresApproval: true, riskLevel: "high", execute: async () => ({ status: "awaiting_approval" }) },
  send_friend_message: { name: "send_friend_message", requiresApproval: true, riskLevel: "high", execute: async () => ({ status: "awaiting_approval" }) },
  publish_content: { name: "publish_content", requiresApproval: true, riskLevel: "high", execute: async () => ({ status: "awaiting_approval" }) },
  spend_money: { name: "spend_money", requiresApproval: true, riskLevel: "critical", execute: async () => ({ status: "awaiting_approval" }) },
  delete_user_data: { name: "delete_user_data", requiresApproval: true, riskLevel: "critical", execute: async () => ({ status: "awaiting_approval" }) },
  modify_production: { name: "modify_production", requiresApproval: true, riskLevel: "critical", execute: async () => ({ status: "awaiting_approval" }) },
  deploy_code: { name: "deploy_code", requiresApproval: true, riskLevel: "critical", execute: async () => ({ status: "awaiting_approval" }) },
  external_account_change: { name: "external_account_change", requiresApproval: true, riskLevel: "critical", execute: async () => ({ status: "awaiting_approval" }) },
};

class ToolRegistry {
  constructor({ customTools = {}, auditSink = null } = {}) {
    this.tools = { ...DEFAULT_TOOLS, ...customTools };
    this.auditSink = auditSink;
    this.auditLogs = [];
  }

  async logAudit(entry) {
    const record = {
      id: newId("aud"),
      ...entry,
      timestamp: new Date().toISOString(),
    };
    this.auditLogs.push(record);
    if (typeof this.auditSink === "function") {
      try {
        await this.auditSink(record);
      } catch {}
    }
    return record;
  }

  checkPermission({ agent, toolName, uid, taskId, approvalGranted = false }) {
    if (!uid || typeof uid !== "string") {
      return { allowed: false, code: "UNAUTHENTICATED", reason: "Authenticated user ID is required." };
    }
    const tool = this.tools[toolName];
    if (!tool) {
      return { allowed: false, code: "UNKNOWN_TOOL", reason: `Tool "${toolName}" is not registered.` };
    }
    const allowlist = Array.isArray(agent?.allowedTools) ? agent.allowedTools : [];
    if (!allowlist.includes(toolName)) {
      return {
        allowed: false,
        code: "PERMISSION_DENIED",
        reason: `Agent "${agent?.id || "unknown"}" is not permitted to use tool "${toolName}".`,
      };
    }
    if ((tool.requiresApproval || APPROVAL_REQUIRED_ACTIONS.has(toolName)) && !approvalGranted) {
      return {
        allowed: false,
        code: "APPROVAL_REQUIRED",
        reason: `Tool "${toolName}" requires explicit user approval before execution.`,
        requiresApproval: true,
        taskId,
      };
    }
    return { allowed: true, tool };
  }

  async execute({ agent, toolName, args = {}, uid, taskId = null, approvalGranted = false }) {
    const check = this.checkPermission({ agent, toolName, uid, taskId, approvalGranted });
    if (!check.allowed) {
      await this.logAudit({
        uid: uid || null,
        taskId,
        agentId: agent?.id || "unknown",
        toolName,
        status: check.requiresApproval ? "awaiting_approval" : "denied",
        code: check.code,
        reason: check.reason,
      });
      return {
        ok: false,
        status: check.requiresApproval ? "awaiting_approval" : "denied",
        code: check.code,
        error: check.reason,
        requiresApproval: Boolean(check.requiresApproval),
      };
    }

    try {
      const data = await check.tool.execute({ uid, taskId, args, agent });
      await this.logAudit({
        uid,
        taskId,
        agentId: agent.id,
        toolName,
        status: "executed",
        riskLevel: check.tool.riskLevel || "safe",
      });
      return { ok: true, status: "executed", toolName, data };
    } catch (err) {
      await this.logAudit({
        uid,
        taskId,
        agentId: agent.id,
        toolName,
        status: "error",
        reason: clipInline(err?.message || "Tool execution failed.", 240),
      });
      return { ok: false, status: "error", toolName, error: err?.message || "Tool execution failed." };
    }
  }
}

module.exports = {
  ToolRegistry,
  DEFAULT_TOOLS,
  safeCalculate,
  analyzeDatasetRows,
  buildChartSpec,
};
