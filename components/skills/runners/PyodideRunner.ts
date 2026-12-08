"use client";

import type { LessonCheck, SkillFile, SqlResultTable } from "@/lib/skills/types";

export interface CheckResult {
  id: string;
  label: string;
  passed: boolean;
  detail?: string;
}

export interface PythonRunResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  errorLine?: number | null;
  tables?: SqlResultTable[];
  checkResults: CheckResult[];
  durationMs: number;
  timedOut?: boolean;
  aborted?: boolean;
}

const DEFAULT_TIMEOUT_MS = 6000;
const FIRST_BOOT_TIMEOUT_MS = 35000; // Initial Pyodide Wasm download on slow connections

class PyodideWorkerManager {
  private worker: Worker | null = null;
  private hasBooted = false;
  private pending: {
    id: string;
    timer: ReturnType<typeof setTimeout>;
    resolve: (res: PythonRunResult) => void;
  } | null = null;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker("/workers/pyodide-worker.js");
      this.worker.onmessage = (ev) => {
        const data = ev.data || {};
        if (!this.pending || data.id !== this.pending.id) return;
        clearTimeout(this.pending.timer);
        const resolve = this.pending.resolve;
        this.pending = null;
        this.hasBooted = true;
        resolve({
          ok: Boolean(data.ok),
          stdout: String(data.stdout || ""),
          stderr: String(data.stderr || ""),
          errorLine: typeof data.errorLine === "number" ? data.errorLine : null,
          tables: Array.isArray(data.tables) ? data.tables : undefined,
          checkResults: Array.isArray(data.checkResults) ? data.checkResults : [],
          durationMs: Number(data.durationMs) || 0,
        });
      };
      this.worker.onerror = (err) => {
        if (!this.pending) return;
        clearTimeout(this.pending.timer);
        const resolve = this.pending.resolve;
        this.pending = null;
        resolve({
          ok: false,
          stdout: "",
          stderr: err?.message || "Python worker crashed.",
          errorLine: null,
          checkResults: [],
          durationMs: 0,
        });
        this.resetWorker();
      };
    }
    return this.worker;
  }

  private resetWorker() {
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {}
      this.worker = null;
      this.hasBooted = false;
    }
  }

  isBooted(): boolean {
    return this.hasBooted;
  }

  stop() {
    if (this.pending) {
      clearTimeout(this.pending.timer);
      const resolve = this.pending.resolve;
      this.pending = null;
      resolve({
        ok: false,
        stdout: "",
        stderr: "Execution stopped by user.",
        errorLine: null,
        checkResults: [],
        durationMs: 0,
        aborted: true,
      });
    }
    this.resetWorker();
  }

  private dispatch(
    type: "run" | "run_sql",
    args: {
      files: SkillFile[];
      entryFile?: string;
      stdinText?: string;
      checks?: LessonCheck[];
    }
  ): Promise<PythonRunResult> {
    if (this.pending) {
      this.stop();
    }
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const worker = this.ensureWorker();
    const timeoutMs = this.hasBooted ? DEFAULT_TIMEOUT_MS : FIRST_BOOT_TIMEOUT_MS;

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (!this.pending || this.pending.id !== id) return;
        this.pending = null;
        this.resetWorker();
        resolve({
          ok: false,
          stdout: "",
          stderr: `Execution timed out after ${Math.round(timeoutMs / 1000)}s (check for infinite loops or slow network while downloading runtime).`,
          errorLine: null,
          checkResults: [],
          durationMs: timeoutMs,
          timedOut: true,
        });
      }, timeoutMs);

      this.pending = { id, timer, resolve };
      worker.postMessage({
        id,
        type,
        files: args.files,
        entryFile: args.entryFile || (type === "run_sql" ? "query.sql" : "main.py"),
        stdinText: args.stdinText || "",
        checks: args.checks || [],
      });
    });
  }

  run(args: {
    files: SkillFile[];
    entryFile?: string;
    stdinText?: string;
    checks?: LessonCheck[];
  }): Promise<PythonRunResult> {
    return this.dispatch("run", args);
  }

  runSql(args: {
    files: SkillFile[];
    entryFile?: string;
    checks?: LessonCheck[];
  }): Promise<PythonRunResult> {
    return this.dispatch("run_sql", args);
  }
}

export const pyodideRunner = new PyodideWorkerManager();
