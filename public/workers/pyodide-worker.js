/* Isolated Pyodide Web Worker for Learning Allied Skills (Python 3 + SQLite SQL) */
let pyodideInstance = null;
let pyodideReadyPromise = null;
let runCounter = 0;

const MAX_OUTPUT_CHARS = 65536;

const DEFAULT_SQL_SEED = `
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  tier TEXT NOT NULL,
  country TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER,
  product_id INTEGER,
  quantity INTEGER NOT NULL,
  total REAL NOT NULL,
  order_date TEXT NOT NULL,
  status TEXT NOT NULL
);
DELETE FROM orders;
DELETE FROM products;
DELETE FROM customers;
INSERT INTO customers VALUES
  (1, 'Aarav Mehta', 'pro', 'India'),
  (2, 'Maya Lin', 'free', 'United States'),
  (3, 'Sofia Rossi', 'pro', 'Italy'),
  (4, 'Liam OConnor', 'team', 'United Kingdom'),
  (5, 'Zara Khan', 'free', 'Canada'),
  (6, 'Kenji Sato', 'pro', 'Japan');
INSERT INTO products VALUES
  (1, 'Python Mastery', 'Coding', 49.0),
  (2, 'SQL Analytics Pack', 'Data', 39.0),
  (3, 'AI Systems Lab', 'AI', 59.0),
  (4, 'UI Design Kit', 'Design', 29.0);
INSERT INTO orders VALUES
  (101, 1, 1, 1, 49.0, '2026-11-02', 'paid'),
  (102, 2, 4, 2, 58.0, '2026-11-04', 'paid'),
  (103, 3, 3, 1, 59.0, '2026-11-05', 'paid'),
  (104, 1, 2, 1, 39.0, '2026-11-08', 'paid'),
  (105, 4, 3, 3, 177.0, '2026-11-10', 'paid'),
  (106, 5, 1, 1, 49.0, '2026-11-12', 'refunded'),
  (107, 6, 2, 2, 78.0, '2026-11-14', 'paid'),
  (108, 3, 1, 1, 49.0, '2026-11-15', 'paid');
`;

async function ensurePyodide() {
  if (pyodideInstance) return pyodideInstance;
  if (!pyodideReadyPromise) {
    pyodideReadyPromise = (async () => {
      importScripts("https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js");
      pyodideInstance = await loadPyodide({
        indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/",
      });
      return pyodideInstance;
    })();
  }
  return pyodideReadyPromise;
}

function extractErrorLine(stderrText) {
  if (!stderrText) return null;
  const matches = [...String(stderrText).matchAll(/File\s+"[^"]+",\s+line\s+(\d+)/g)];
  if (!matches.length) return null;
  const last = Number(matches[matches.length - 1][1]);
  return Number.isFinite(last) && last > 0 ? last : null;
}

async function handlePythonRun(pyodide, { id, files, entryFile, stdinText, checks, startedAt, workDir }) {
  try {
    pyodide.FS.mkdirTree(workDir);
  } catch (_) {
    try { pyodide.FS.mkdir(workDir); } catch (__) {}
  }

  const safeFiles = Array.isArray(files) ? files : [];
  const writtenModules = [];

  for (const file of safeFiles) {
    if (!file || typeof file.path !== "string") continue;
    const cleanName = file.path.replace(/^\/+/, "").replace(/\.\./g, "");
    if (!cleanName) continue;
    if (cleanName.endsWith(".py")) {
      writtenModules.push(cleanName.slice(0, -3).replace(/\//g, "."));
    }
    const fullPath = `${workDir}/${cleanName}`;
    const parts = cleanName.split("/").filter(Boolean);
    if (parts.length > 1) {
      let dir = workDir;
      for (let i = 0; i < parts.length - 1; i++) {
        dir = `${dir}/${parts[i]}`;
        try { pyodide.FS.mkdir(dir); } catch (_) {}
      }
    }
    pyodide.FS.writeFile(fullPath, String(file.content || ""), { encoding: "utf8" });
  }

  const targetEntry = String(entryFile || "main.py").replace(/^\/+/, "").replace(/\.\./g, "");
  const entryObj = safeFiles.find((f) => f && f.path.replace(/^\/+/, "") === targetEntry) || safeFiles[0];
  const userCode = entryObj ? String(entryObj.content || "") : "";

  let stdoutBuffer = "";
  let stdoutTruncated = false;
  let stderrBuffer = "";
  let stderrTruncated = false;

  pyodide.setStdout({
    batched: (text) => {
      if (stdoutTruncated) return;
      const next = (stdoutBuffer ? stdoutBuffer + "\n" : "") + String(text);
      if (next.length > MAX_OUTPUT_CHARS) {
        stdoutBuffer = next.slice(0, MAX_OUTPUT_CHARS) + "\n... [Output truncated at 64 KB]";
        stdoutTruncated = true;
      } else {
        stdoutBuffer = next;
      }
    },
  });
  pyodide.setStderr({
    batched: (text) => {
      if (stderrTruncated) return;
      const next = (stderrBuffer ? stderrBuffer + "\n" : "") + String(text);
      if (next.length > MAX_OUTPUT_CHARS) {
        stderrBuffer = next.slice(0, MAX_OUTPUT_CHARS) + "\n... [Error output truncated at 64 KB]";
        stderrTruncated = true;
      } else {
        stderrBuffer = next;
      }
    },
  });

  const stdinLines = String(stdinText || "").split(/\r?\n/);
  let stdinIdx = 0;
  pyodide.setStdin({
    stdin: () => {
      if (stdinIdx < stdinLines.length) {
        return stdinLines[stdinIdx++];
      }
      return "";
    },
  });

  const namespace = pyodide.globals.get("dict")();
  const prevWorkDirJson = JSON.stringify(workDir);
  const modListJson = JSON.stringify(writtenModules);
  await pyodide.runPythonAsync(
    `import os, sys, importlib\nos.chdir(${prevWorkDirJson})\nsys.path = [p for p in sys.path if not p.startswith('/home/pyodide/run_')]\nsys.path.insert(0, ${prevWorkDirJson})\nfor _m in list(sys.modules.keys()):\n    _mod = sys.modules.get(_m)\n    _mf = getattr(_mod, '__file__', None) or ''\n    if _mf.startswith('/home/pyodide/run_') or _m in ${modListJson}:\n        del sys.modules[_m]\nimportlib.invalidate_caches()`,
    { globals: namespace }
  );

  let runtimeError = null;
  try {
    await pyodide.runPythonAsync(userCode, { globals: namespace });
  } catch (err) {
    runtimeError = err && err.message ? err.message : String(err);
  }

  const stdout = stdoutBuffer;
  const stderr = [stderrBuffer, runtimeError].filter(Boolean).join("\n").trim().slice(0, MAX_OUTPUT_CHARS);
  const errorLine = extractErrorLine(stderr);

  const checkResults = [];
  if (Array.isArray(checks) && checks.length > 0) {
    for (const chk of checks) {
      let passed = false;
      let detail = "";
      try {
        if (chk.type === "py_stdout") {
          const re = new RegExp(chk.pattern || "", "i");
          passed = re.test(stdout);
          if (!passed) detail = "Expected console output did not appear.";
        } else if (chk.type === "py_assert" && chk.pythonTest) {
          if (runtimeError) {
            passed = false;
            detail = "Fix the runtime error before assertions can pass.";
          } else {
            await pyodide.runPythonAsync(chk.pythonTest, { globals: namespace });
            passed = true;
          }
        }
      } catch (err) {
        passed = false;
        detail = err && err.message ? err.message : String(err);
      }
      checkResults.push({
        id: chk.id,
        label: chk.label,
        passed,
        detail,
      });
    }
  }

  namespace.destroy();

  if (runCounter > 1) {
    try {
      await pyodide.runPythonAsync(
        `import shutil\nshutil.rmtree(${JSON.stringify(`/home/pyodide/run_${runCounter - 1}`)}, ignore_errors=True)`
      );
    } catch (_) {}
  }

  self.postMessage({
    id,
    ok: !runtimeError,
    stdout,
    stderr,
    errorLine,
    checkResults,
    durationMs: Date.now() - startedAt,
  });
}

async function handleSqlRun(pyodide, { id, files, entryFile, checks, startedAt }) {
  const safeFiles = Array.isArray(files) ? files : [];
  const seedFile = safeFiles.find((f) => f && String(f.path || "").toLowerCase().endsWith("seed.sql"));
  const targetEntry = String(entryFile || "query.sql").replace(/^\/+/, "").replace(/\.\./g, "");
  const queryObj =
    safeFiles.find((f) => f && f.path.replace(/^\/+/, "") === targetEntry) ||
    safeFiles.find((f) => f && String(f.path || "").toLowerCase().endsWith(".sql") && f !== seedFile) ||
    safeFiles[0];

  const seedSql = seedFile ? String(seedFile.content || "") : DEFAULT_SQL_SEED;
  const userSql = queryObj ? String(queryObj.content || "") : "";

  const namespace = pyodide.globals.get("dict")();
  let tables = [];
  let stdout = "";
  let stderr = "";
  let ok = true;

  try {
    const pyRunner = `
import sqlite3, json, re

def _split_sql_statements(sql_text):
    # Remove -- comments safely and split statements respecting quotes
    stmts = []
    buf = []
    in_single = False
    in_double = False
    i = 0
    n = len(sql_text)
    while i < n:
        ch = sql_text[i]
        nxt = sql_text[i+1] if i + 1 < n else ''
        if not in_single and not in_double and ch == '-' and nxt == '-':
            while i < n and sql_text[i] != '\\n':
                i += 1
            continue
        if ch == "'" and not in_double:
            if in_single and nxt == "'":
                buf.append("''")
                i += 2
                continue
            in_single = not in_single
        elif ch == '"' and not in_single:
            in_double = not in_double
        elif ch == ';' and not in_single and not in_double:
            s = ''.join(buf).strip()
            if s:
                stmts.append(s)
            buf = []
            i += 1
            continue
        buf.append(ch)
        i += 1
    tail = ''.join(buf).strip()
    if tail:
        stmts.append(tail)
    return stmts

_conn = sqlite3.connect(":memory:")
_conn.executescript(${JSON.stringify(seedSql)})
_tables = []
_last_columns = []
_last_rows = []
_summary_lines = []
_stmts = _split_sql_statements(${JSON.stringify(userSql)})
if not _stmts:
    raise ValueError("Write a SQL query (for example: SELECT * FROM customers LIMIT 5;)")

for _stmt in _stmts:
    _cur = _conn.execute(_stmt)
    if _cur.description is not None:
        _cols = [d[0] for d in _cur.description]
        _rows = [list(r) for r in _cur.fetchmany(250)]
        _last_columns = _cols
        _last_rows = _rows
        _tables.append({
            "statement": _stmt,
            "columns": _cols,
            "rows": _rows,
            "rowCount": len(_rows),
        })
        _summary_lines.append(f"Returned {len(_rows)} row(s) with columns: {', '.join(_cols)}")
    else:
        _conn.commit()
        _summary_lines.append(f"Executed statement ({_cur.rowcount if _cur.rowcount >= 0 else 0} row(s) affected)")

_sql_result_json = json.dumps({
    "tables": _tables,
    "lastColumns": _last_columns,
    "lastRows": _last_rows,
    "summary": "\\n".join(_summary_lines),
})
`;
    await pyodide.runPythonAsync(pyRunner, { globals: namespace });
    const rawJson = namespace.get("_sql_result_json");
    const parsed = JSON.parse(String(rawJson || "{}"));
    tables = Array.isArray(parsed.tables) ? parsed.tables : [];
    stdout = String(parsed.summary || "").slice(0, MAX_OUTPUT_CHARS);
  } catch (err) {
    ok = false;
    stderr = (err && err.message ? err.message : String(err)).slice(0, MAX_OUTPUT_CHARS);
  }

  const checkResults = [];
  if (Array.isArray(checks) && checks.length > 0) {
    for (const chk of checks) {
      let passed = false;
      let detail = "";
      try {
        if (!ok) {
          passed = false;
          detail = "Fix the SQL error before checks can pass.";
        } else if (chk.type === "sql_rows") {
          const lastTable = tables[tables.length - 1];
          if (!lastTable) {
            detail = "No SELECT result table returned.";
          } else {
            const minOk = typeof chk.minRows === "number" ? lastTable.rowCount >= chk.minRows : true;
            const hay = JSON.stringify({ columns: lastTable.columns, rows: lastTable.rows });
            const patOk = chk.pattern ? new RegExp(chk.pattern, "i").test(hay) : true;
            passed = minOk && patOk;
            if (!passed) {
              detail = !minOk
                ? `Expected at least ${chk.minRows} row(s), got ${lastTable.rowCount}.`
                : "Query result did not match expected columns or values.";
            }
          }
        } else if (chk.type === "sql_assert" && chk.pythonTest) {
          await pyodide.runPythonAsync(chk.pythonTest, { globals: namespace });
          passed = true;
        }
      } catch (err) {
        passed = false;
        detail = err && err.message ? err.message : String(err);
      }
      checkResults.push({
        id: chk.id,
        label: chk.label,
        passed,
        detail,
      });
    }
  }

  namespace.destroy();

  self.postMessage({
    id,
    ok,
    stdout,
    stderr,
    tables,
    checkResults,
    durationMs: Date.now() - startedAt,
  });
}

self.onmessage = async (event) => {
  const { id, type, files, entryFile, stdinText, checks } = event.data || {};
  if (type !== "run" && type !== "run_sql") return;

  const startedAt = Date.now();
  runCounter += 1;
  const workDir = `/home/pyodide/run_${runCounter}`;

  try {
    const pyodide = await ensurePyodide();
    if (type === "run_sql") {
      await handleSqlRun(pyodide, { id, files, entryFile, checks, startedAt });
    } else {
      await handlePythonRun(pyodide, { id, files, entryFile, stdinText, checks, startedAt, workDir });
    }
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      stdout: "",
      stderr: err && err.message ? err.message : "Failed to initialize Python/SQL runtime.",
      checkResults: [],
      durationMs: Date.now() - startedAt,
    });
  }
};
