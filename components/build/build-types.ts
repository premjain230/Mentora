export type BuildTab =
  | "overview"
  | "code"
  | "deployments"
  | "issues"
  | "env"
  | "analytics"
  | "settings";

export interface BuildFile {
  path: string;
  content: string;
  language: string;
}

export interface BuildCommit {
  id: string;
  sha: string;
  branch: string;
  message: string;
  author: string;
  createdAt: string;
  snapshot: BuildFile[];
}

export interface BuildIssue {
  id: string;
  number: number;
  title: string;
  description: string;
  label: "bug" | "enhancement" | "task";
  status: "open" | "closed";
  createdAt: string;
}

export interface BuildDeployment {
  id: string;
  url: string;
  branch: string;
  commitSha: string;
  message: string;
  status: "Ready" | "Building" | "Error";
  environment: "Production" | "Preview";
  durationMs: number;
  createdAt: string;
}

export interface BuildEnvVar {
  id: string;
  key: string;
  value: string;
  scope: "Production" | "Preview" | "Development";
}

export interface BuildProject {
  id: string;
  appName: string;
  slug: string;
  description: string;
  githubRepo: string;
  customDomain: string;
  activeBranch: string;
  branches: string[];
  targetLang: string;
  inputLang: string;
  prompt: string;
  files: BuildFile[];
  commits: BuildCommit[];
  issues: BuildIssue[];
  deployments: BuildDeployment[];
  envVars: BuildEnvVar[];
  views: number;
  buildsCount: number;
  searchable?: boolean;
  isPublic?: boolean;
  seoDescription?: string;
  updatedAt: string;
}

export const NATURAL_LANGUAGES = [
  "Auto-Detect (Any Language)",
  "English",
  "Hindi (हिन्दी)",
  "Spanish (Español)",
  "French (Français)",
  "German (Deutsch)",
  "Portuguese (Português)",
  "Arabic (العربية)",
  "Japanese (日本語)",
  "Korean (한국어)",
  "Chinese (中文)",
  "Russian (Русский)",
  "Italian (Italiano)",
];

export const CODE_LANGUAGES = [
  { id: "html", label: "HTML / CSS / JS (Live Web)", ext: "html", defaultFile: "index.html" },
  { id: "tsx", label: "React (TSX)", ext: "tsx", defaultFile: "App.tsx" },
  { id: "jsx", label: "React (JSX)", ext: "jsx", defaultFile: "App.jsx" },
  { id: "nextjs", label: "Next.js Page (TSX)", ext: "tsx", defaultFile: "page.tsx" },
  { id: "typescript", label: "TypeScript", ext: "ts", defaultFile: "index.ts" },
  { id: "javascript", label: "JavaScript (Node.js)", ext: "js", defaultFile: "index.js" },
  { id: "python", label: "Python", ext: "py", defaultFile: "main.py" },
  { id: "sql", label: "SQL", ext: "sql", defaultFile: "schema.sql" },
  { id: "java", label: "Java", ext: "java", defaultFile: "Main.java" },
  { id: "cpp", label: "C++", ext: "cpp", defaultFile: "main.cpp" },
  { id: "go", label: "Go", ext: "go", defaultFile: "main.go" },
  { id: "rust", label: "Rust", ext: "rs", defaultFile: "main.rs" },
  { id: "php", label: "PHP", ext: "php", defaultFile: "index.php" },
];

export const AI_FREE_DAILY_LIMIT = 15;
export const AI_PRO_DAILY_LIMIT = 200;
export const MAX_BUILD_PROJECTS = 4;

export function makeSha(): string {
  return Math.random().toString(16).slice(2, 9);
}

export function slugify(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function detectFileLang(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".tsx")) return "tsx";
  if (lower.endsWith(".jsx")) return "jsx";
  if (lower.endsWith(".ts")) return "typescript";
  if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "javascript";
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".html")) return "html";
  if (lower.endsWith(".sql")) return "sql";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".md")) return "markdown";
  if (lower.endsWith(".java")) return "java";
  if (lower.endsWith(".cpp") || lower.endsWith(".cc")) return "cpp";
  if (lower.endsWith(".go")) return "go";
  if (lower.endsWith(".rs")) return "rust";
  if (lower.endsWith(".php")) return "php";
  return "text";
}

export function computeSimpleDiff(
  beforeText: string,
  afterText: string
): Array<{ type: "same" | "add" | "del"; text: string }> {
  const a = beforeText.split("\n");
  const b = afterText.split("\n");
  const max = Math.max(a.length, b.length);
  const out: Array<{ type: "same" | "add" | "del"; text: string }> = [];
  for (let i = 0; i < max; i++) {
    if (a[i] === b[i]) {
      out.push({ type: "same", text: a[i] ?? "" });
    } else {
      if (a[i] !== undefined) out.push({ type: "del", text: a[i] });
      if (b[i] !== undefined) out.push({ type: "add", text: b[i] });
    }
  }
  return out.slice(0, 220);
}
