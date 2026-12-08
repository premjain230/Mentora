import type { SkillFile, SkillRuntimeType } from "./types";

export type MentorMode = "hint" | "explain" | "debug" | "review";

export interface WorkspaceContextPayload {
  categoryId: string;
  pathId?: string;
  lessonId?: string;
  lessonTitle?: string;
  learningGoal?: string;
  runtimeType: SkillRuntimeType;
  mentorMode: MentorMode;
  activeFile: {
    path: string;
    language: string;
    content: string;
    selection?: string;
  };
  projectManifest: Array<{ path: string; language: string; bytes: number }>;
  lastExecution?: {
    status: "idle" | "success" | "error";
    stdout: string;
    stderr: string;
    errorLine?: number | null;
    checkResults?: Array<{ label: string; passed: boolean; detail?: string }>;
  };
}

/**
 * Strips common API key / secret token shapes before sending code context to the AI Mentor.
 */
export function redactPotentialSecrets(text: string): string {
  return String(text || "")
    .replace(/\bAIza[0-9A-Za-z\-_]{20,}\b/g, "[REDACTED_GOOGLE_KEY]")
    .replace(/\bgsk_[0-9A-Za-z]{20,}\b/g, "[REDACTED_GROQ_KEY]")
    .replace(/\bsk-[0-9A-Za-z\-_]{20,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\bBearer\s+[0-9A-Za-z\-._~+/]+=*/gi, "Bearer [REDACTED_TOKEN]");
}

export function buildWorkspaceContextPayload(args: {
  categoryId: string;
  pathId?: string;
  lessonId?: string;
  lessonTitle?: string;
  learningGoal?: string;
  runtimeType: SkillRuntimeType;
  mentorMode: MentorMode;
  files: SkillFile[];
  activeFilePath: string;
  selection?: string;
  stdout?: string;
  stderr?: string;
  errorLine?: number | null;
  hasError?: boolean;
  checkResults?: Array<{ label: string; passed: boolean; detail?: string }>;
}): WorkspaceContextPayload {
  const active =
    args.files.find((f) => f.path === args.activeFilePath) ||
    args.files[0] || {
      path: args.runtimeType === "sql" ? "query.sql" : args.runtimeType === "javascript" ? "main.js" : "main.py",
      language: args.runtimeType === "python" ? "python" : args.runtimeType === "sql" ? "sql" : args.runtimeType === "javascript" ? "javascript" : "html",
      content: "",
    };

  return {
    categoryId: args.categoryId,
    pathId: args.pathId,
    lessonId: args.lessonId,
    lessonTitle: args.lessonTitle,
    learningGoal: args.learningGoal ? args.learningGoal.slice(0, 600) : undefined,
    runtimeType: args.runtimeType,
    mentorMode: args.mentorMode,
    activeFile: {
      path: active.path.slice(0, 120),
      language: active.language,
      content: redactPotentialSecrets(active.content).slice(0, 12000),
      selection: args.selection ? redactPotentialSecrets(args.selection).slice(0, 2000) : undefined,
    },
    projectManifest: args.files.slice(0, 25).map((f) => ({
      path: f.path.slice(0, 120),
      language: f.language,
      bytes: f.content.length,
    })),
    lastExecution: {
      status: args.hasError ? "error" : args.stdout || args.stderr ? "success" : "idle",
      stdout: redactPotentialSecrets(args.stdout || "").slice(-2000),
      stderr: redactPotentialSecrets(args.stderr || "").slice(-2000),
      errorLine: typeof args.errorLine === "number" ? args.errorLine : null,
      checkResults: (args.checkResults || []).slice(0, 12),
    },
  };
}

/**
 * Zero-cost deterministic client diagnostics for common beginner syntax mistakes.
 */
export function runQuickClientDiagnostics(file: SkillFile | undefined): string[] {
  if (!file) return [];
  const tips: string[] = [];
  const code = file.content || "";
  if (file.language === "python") {
    const lines = code.split(/\r?\n/);
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (
        /^(if|elif|else|for|while|def|class)\b/.test(trimmed) &&
        !trimmed.startsWith("#") &&
        !trimmed.endsWith(":") &&
        !trimmed.endsWith("\\")
      ) {
        tips.push(`Line ${idx + 1}: Python '${trimmed.split(/\s+/)[0]}' blocks usually end with a colon ':'`);
      }
    });
  } else if (file.language === "html") {
    const withoutComments = code.replace(/<!--[\s\S]*?-->/g, "");
    if (/<h1(?:\s[^>]*)?>/i.test(withoutComments) && !/<\/h1>/i.test(withoutComments)) {
      tips.push("Unclosed <h1> tag detected—remember to add </h1>.");
    }
    if (/<main(?:\s[^>]*)?>/i.test(withoutComments) && !/<\/main>/i.test(withoutComments)) {
      tips.push("Unclosed <main> landmark—remember to add </main>.");
    }
  } else if (file.language === "sql") {
    const upper = code.toUpperCase();
    if (upper.includes("GROUP BY") && upper.includes("SELECT *")) {
      tips.push("When using GROUP BY, list explicit columns or aggregates (COUNT, SUM) instead of SELECT *.");
    }
  }
  return tips.slice(0, 3);
}
