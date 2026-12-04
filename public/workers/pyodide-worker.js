/* Isolated Pyodide Web Worker for Learning Allied Skills */
let pyodideInstance = null;
let pyodideReadyPromise = null;
let runCounter = 0;

const MAX_OUTPUT_CHARS = 65536;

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

self.onmessage = async (event) => {
  const { id, type, files, entryFile, stdinText, checks } = event.data || {};
  if (type !== "run") return;

  const startedAt = Date.now();
  runCounter += 1;
  const workDir = `/home/pyodide/run_${runCounter}`;

  try {
    const pyodide = await ensurePyodide();

    // Create a clean isolated working directory per run so deleted files never linger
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
    // Point cwd & sys.path strictly at this run's isolated workDir and drop stale user modules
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

    // Best-effort cleanup of previous run directory to prevent Emscripten heap bloat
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
      checkResults,
      durationMs: Date.now() - startedAt,
    });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      stdout: "",
      stderr: err && err.message ? err.message : "Failed to initialize Python runtime.",
      checkResults: [],
      durationMs: Date.now() - startedAt,
    });
  }
};
