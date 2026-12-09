import type { LessonCheck, SkillFile } from "./types";

function normalizeRelPath(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/^\.\//, "")
    .replace(/^\/+/, "");
}

function escapeAttr(val: string): string {
  return String(val || "").replace(/["'<>&]/g, "");
}

function escapeScriptTag(code: string): string {
  return String(code || "")
    .replace(/<\/script/gi, "<\\/script")
    .replace(/<!--/g, "<\\!--");
}

function escapeStyleTag(code: string): string {
  return String(code || "").replace(/<\/style/gi, "<\\/style");
}

/**
 * Bundles multi-file HTML/CSS/JS into a self-contained, CSP-restricted srcdoc string
 * for <iframe sandbox="allow-scripts"> (NO allow-same-origin).
 */
export function buildSandboxedWebSrcdoc(
  files: SkillFile[],
  options: {
    runId?: string;
    checks?: LessonCheck[];
  } = {}
): string {
  const fileMap = new Map<string, SkillFile>();
  for (const f of files) {
    const norm = normalizeRelPath(f.path);
    if (!norm || norm.includes("..")) continue;
    fileMap.set(norm, f);
  }

  const htmlFile =
    fileMap.get("index.html") ||
    files.find((f) => f.language === "html") || {
      path: "index.html",
      language: "html" as const,
      content: "<!DOCTYPE html><html><body><main><h1>Hello Web</h1></main></body></html>",
    };

  let html = String(htmlFile.content || "");

  // Inline local <link rel="stylesheet" href="..."> references
  html = html.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
    (full, href) => {
      const clean = normalizeRelPath(href);
      const cssFile = fileMap.get(clean);
      if (!cssFile) return full;
      return `<style data-file="${escapeAttr(clean)}">\n${escapeStyleTag(cssFile.content)}\n</style>`;
    }
  );
  html = html.replace(
    /<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']stylesheet["'][^>]*\/?>/gi,
    (full, href) => {
      const clean = normalizeRelPath(href);
      const cssFile = fileMap.get(clean);
      if (!cssFile) return full;
      return `<style data-file="${escapeAttr(clean)}">\n${escapeStyleTag(cssFile.content)}\n</style>`;
    }
  );

  // Inline local <script src="..."></script> references
  html = html.replace(
    /<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi,
    (full, src) => {
      const clean = normalizeRelPath(src);
      const jsFile = fileMap.get(clean);
      if (!jsFile) return full;
      return `<script data-file="${escapeAttr(clean)}">\n${escapeScriptTag(jsFile.content)}\n</script>`;
    }
  );

  const runId = String(options.runId || "preview").replace(/[^A-Za-z0-9_-]/g, "");
  const serializedChecks = JSON.stringify(options.checks || [])
    .replace(/<\/script/gi, "<\\/script")
    .replace(/<!--/g, "<\\!--");

  const bridgeScript = `<script>
(function(){
  var RUN_ID = ${JSON.stringify(runId)};
  var CHECKS = ${serializedChecks};
  var post = window.parent && window.parent.postMessage ? window.parent.postMessage.bind(window.parent) : function(){};
  var slice = Array.prototype.slice;
  var query = document.querySelector.bind(document);
  var NativeRegExp = RegExp;
  var MAX_LOGS = 100;
  var MAX_MSG_LEN = 500;
  var logs = [];
  var truncatedNotified = false;
  function send(type, payload) {
    try {
      post({ source: "la-web-sandbox", runId: RUN_ID, type: type, payload: payload }, "*");
    } catch (e) {}
  }
  function fmt(args) {
    var s = slice.call(args).map(function(a) {
      if (typeof a === "string") return a;
      try { return JSON.stringify(a); } catch (e) { return String(a); }
    }).join(" ");
    return s.length > MAX_MSG_LEN ? s.slice(0, MAX_MSG_LEN) + "..." : s;
  }
  function pushLog(level, msg) {
    if (logs.length >= MAX_LOGS) {
      if (!truncatedNotified) {
        truncatedNotified = true;
        send("console", { level: "warn", message: "[Console output truncated after 100 messages]" });
      }
      return;
    }
    logs.push({ level: level, message: msg });
    send("console", { level: level, message: msg });
  }
  ["log", "warn", "error", "info"].forEach(function(level) {
    var orig = console[level];
    console[level] = function() {
      pushLog(level, fmt(arguments));
      if (orig) try { orig.apply(console, arguments); } catch (e) {}
    };
  });
  window.addEventListener("error", function(ev) {
    var msg = (ev && ev.message ? ev.message : "Runtime error") + (ev && ev.lineno ? " (line " + ev.lineno + ")" : "");
    pushLog("error", String(msg).slice(0, MAX_MSG_LEN));
  });
  window.addEventListener("unhandledrejection", function(ev) {
    var reason = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : "Unhandled promise rejection";
    pushLog("error", String(reason).slice(0, MAX_MSG_LEN));
  });
  function runChecks() {
    if (!Array.isArray(CHECKS) || CHECKS.length === 0) {
      send("checks", []);
      return;
    }
    var results = CHECKS.map(function(chk) {
      var passed = false;
      var detail = "";
      try {
        if (chk.type === "web_dom_text") {
          var el = chk.selector ? query(chk.selector) : null;
          if (!el) {
            detail = "Element not found: " + chk.selector;
          } else if (chk.pattern) {
            var re = new NativeRegExp(chk.pattern, "i");
            passed = re.test((el.textContent || "").trim());
            if (!passed) detail = "Text did not match expected pattern.";
          } else {
            passed = true;
          }
        } else if (chk.type === "web_console" || chk.type === "js_stdout") {
          var reC = new NativeRegExp(chk.pattern || "", "i");
          passed = logs.some(function(l) { return reC.test(l.message); });
          if (!passed) detail = "Expected console output not found.";
        } else if ((chk.type === "web_js_eval" || chk.type === "js_assert") && chk.expression) {
          passed = Boolean((0, eval)(chk.expression));
          if (!passed) detail = "Assertion evaluated to false.";
        }
      } catch (err) {
        passed = false;
        detail = err && err.message ? err.message : String(err);
      }
      return { id: chk.id, label: chk.label, passed: passed, detail: detail };
    });
    send("checks", results);
  }
  if (document.readyState === "complete") {
    setTimeout(runChecks, 40);
  } else {
    window.addEventListener("load", function() { setTimeout(runChecks, 40); });
  }
})();
</script>`;

  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https: blob:; font-src data: https:;">`;

  // Inject CSP + bridge right after <head>, or after <!DOCTYPE ...>/<html>, otherwise prepend
  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head([^>]*)>/i, `<head$1>\n${cspMeta}\n${bridgeScript}`);
  } else if (/^\s*<!doctype[^>]*>/i.test(html)) {
    html = html.replace(/^(\s*<!doctype[^>]*>)/i, `$1\n<head>${cspMeta}\n${bridgeScript}</head>`);
  } else {
    html = `${cspMeta}\n${bridgeScript}\n${html}`;
  }

  return html;
}

/**
 * Builds a strict CSP-locked standalone JavaScript runner srcdoc for <iframe sandbox="allow-scripts">
 * (NO allow-same-origin, NO network access) with console capture + js_assert/js_stdout evaluation.
 */
export function buildSandboxedJsSrcdoc(
  files: SkillFile[],
  options: {
    runId?: string;
    checks?: LessonCheck[];
    entryFile?: string;
  } = {}
): string {
  const jsFiles = files.filter((f) => f.language === "javascript");
  const entry =
    (options.entryFile && jsFiles.find((f) => normalizeRelPath(f.path) === normalizeRelPath(options.entryFile))) ||
    jsFiles.find((f) => normalizeRelPath(f.path) === "main.js") ||
    jsFiles[0];
  const helperFiles = jsFiles.filter((f) => f !== entry);
  const orderedCode = [...helperFiles, ...(entry ? [entry] : [])]
    .map((f) => `// --- ${escapeScriptTag(f.path)} ---\n${escapeScriptTag(f.content)}`)
    .join("\n\n");

  const runId = String(options.runId || "js_run").replace(/[^A-Za-z0-9_-]/g, "");
  const serializedChecks = JSON.stringify(options.checks || [])
    .replace(/<\/script/gi, "<\\/script")
    .replace(/<!--/g, "<\\!--");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline';">
<script>
(function(){
  var RUN_ID = ${JSON.stringify(runId)};
  var CHECKS = ${serializedChecks};
  var post = window.parent && window.parent.postMessage ? window.parent.postMessage.bind(window.parent) : function(){};
  var slice = Array.prototype.slice;
  var NativeRegExp = RegExp;
  var MAX_LOGS = 100;
  var MAX_MSG_LEN = 500;
  var logs = [];
  var truncatedNotified = false;
  var hasRuntimeError = false;
  function send(type, payload) {
    try { post({ source: "la-web-sandbox", runId: RUN_ID, type: type, payload: payload }, "*"); } catch (e) {}
  }
  function fmt(args) {
    var s = slice.call(args).map(function(a) {
      if (typeof a === "string") return a;
      try { return JSON.stringify(a, null, 2); } catch (e) { return String(a); }
    }).join(" ");
    return s.length > MAX_MSG_LEN ? s.slice(0, MAX_MSG_LEN) + "..." : s;
  }
  function pushLog(level, msg) {
    if (logs.length >= MAX_LOGS) {
      if (!truncatedNotified) {
        truncatedNotified = true;
        send("console", { level: "warn", message: "[Console output truncated after 100 messages]" });
      }
      return;
    }
    logs.push({ level: level, message: msg });
    send("console", { level: level, message: msg });
  }
  ["log", "warn", "error", "info"].forEach(function(level) {
    console[level] = function() {
      if (level === "error") hasRuntimeError = true;
      pushLog(level, fmt(arguments));
    };
  });
  window.addEventListener("error", function(ev) {
    hasRuntimeError = true;
    var msg = (ev && ev.message ? ev.message : "Runtime error") + (ev && ev.lineno ? " (line " + ev.lineno + ")" : "");
    pushLog("error", String(msg).slice(0, MAX_MSG_LEN));
  });
  window.addEventListener("unhandledrejection", function(ev) {
    hasRuntimeError = true;
    var reason = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : "Unhandled promise rejection";
    pushLog("error", String(reason).slice(0, MAX_MSG_LEN));
  });
  window.addEventListener("load", function() {
    setTimeout(function() {
      var results = (Array.isArray(CHECKS) ? CHECKS : []).map(function(chk) {
        var passed = false;
        var detail = "";
        try {
          if (hasRuntimeError && chk.type === "js_assert") {
            detail = "Fix the JavaScript error before assertions can pass.";
          } else if (chk.type === "js_stdout" || chk.type === "web_console") {
            var reC = new NativeRegExp(chk.pattern || "", "i");
            passed = logs.some(function(l) { return reC.test(l.message); });
            if (!passed) detail = "Expected console output did not appear.";
          } else if ((chk.type === "js_assert" || chk.type === "web_js_eval") && chk.expression) {
            passed = Boolean((0, eval)(chk.expression));
            if (!passed) detail = "Assertion evaluated to false.";
          }
        } catch (err) {
          passed = false;
          detail = err && err.message ? err.message : String(err);
        }
        return { id: chk.id, label: chk.label, passed: passed, detail: detail };
      });
      send("checks", results);
      send("done", { ok: !hasRuntimeError });
    }, 30);
  });
})();
</script>
</head>
<body>
<script>
${orderedCode}
</script>
</body>
</html>`;
}
