import type { IntegratedToolId } from "@/components/ai/IntegratedToolsDrawer";

export type ExecutionMode = "turbo" | "auto" | "review";

export interface ExecutionModeMeta {
  id: ExecutionMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const EXECUTION_MODES: ExecutionModeMeta[] = [
  {
    id: "turbo",
    label: "Turbo",
    shortLabel: "Turbo",
    description: "Run autonomously with prepared deliverables and ongoing goals",
  },
  {
    id: "auto",
    label: "Auto",
    shortLabel: "Auto",
    description: "Balance speed and safety automatically based on the task",
  },
  {
    id: "review",
    label: "Request Review",
    shortLabel: "Review",
    description: "Ask for your approval before taking actions or making changes",
  },
];

export type ModelLogoKind = "auto" | "gemini" | "gemini-alt" | "nvidia" | "openai";

export interface AiModelOption {
  id: string;
  label: string;
  shortLabel: string;
  provider: "auto" | "gemini" | "nvidia" | "groq";
  subtitle: string;
  badge?: string;
  logo: ModelLogoKind;
}

export const AI_MODEL_OPTIONS: AiModelOption[] = [
  {
    id: "auto",
    label: "Auto (Smart)",
    shortLabel: "Auto",
    provider: "auto",
    subtitle: "Picks the best model for each prompt",
    badge: "Default",
    logo: "auto",
  },
  {
    id: "gemini-4-helium",
    label: "Gemini Helium",
    shortLabel: "Gemini Helium",
    provider: "gemini",
    subtitle: "Fast, multimodal reasoning by Google",
    logo: "gemini",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini Hydrogen",
    shortLabel: "Gemini Hydrogen",
    provider: "gemini",
    subtitle: "Deep thinking & complex problem solving",
    logo: "gemini-alt",
  },
  {
    id: "nemotron-3.5-super-vl-120b-a12b",
    label: "Nemotron 3.5 Super",
    shortLabel: "Nemotron 3.5",
    provider: "nvidia",
    subtitle: "NVIDIA vision & technical reasoning",
    logo: "nvidia",
  },
  {
    id: "openai/gpt-oss-120b",
    label: "OpenAI OSS 120B",
    shortLabel: "GPT-OSS 120B",
    provider: "groq",
    subtitle: "High-speed open-weight reasoning",
    logo: "openai",
  },
];

export function resolveModelProvider(modelId: string): "auto" | "gemini" | "nvidia" | "groq" {
  const found = AI_MODEL_OPTIONS.find((m) => m.id === modelId);
  if (found) return found.provider;
  if (modelId === "nemotron-3.5-super-vl-120b-a12b") return "nvidia";
  if (modelId === "openai/gpt-oss-120b") return "groq";
  if (modelId.startsWith("gemini-")) return "gemini";
  return "auto";
}

export function getExecutionModeStorage(): ExecutionMode {
  if (typeof window === "undefined") return "auto";
  try {
    const saved = window.localStorage.getItem("la_execution_mode");
    if (saved === "turbo" || saved === "auto" || saved === "review") return saved;
    if (window.localStorage.getItem("la_jarvis_turbo_mode") === "1") return "turbo";
  } catch {}
  return "auto";
}

export function persistExecutionMode(mode: ExecutionMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem("la_execution_mode", mode);
    window.localStorage.setItem("la_jarvis_turbo_mode", mode === "turbo" ? "1" : "0");
  } catch {}
}

const LIVE_PRACTICE_PATTERNS: RegExp[] = [
  /\blive\s*practice\b/i,
  /\bcrucible\b/i,
  /\bmock\s*(interview|viva|pitch|defense|debate|call|session|test)\b/i,
  /\b(need|want|like|let'?s|start|open|do|run|try|give me|launch|begin)\b.{0,32}\b(practice|rehears(?:e|ing)|role\s*-?play|simulate|drill)\b/i,
  /\bpractice\b.{0,24}\b(interview|viva|pitch|negotiation|speaking|presentation|live|session|defense)\b/i,
  /\binterview\s*practice\b/i,
  /\brehearse\s+(for|my|a|an|this)\b/i,
];

const MENTAL_MODEL_PATTERNS: RegExp[] = [
  /\bmental\s*models?\b/i,
  /\bmental\s*model\s*builder\b/i,
  /\bconcept\s*map\b/i,
  /\bmind\s*map\b/i,
  /\b(build|create|open|show|draw|map|make|visualize|launch|start)\b.{0,32}\b(mental\s*model|concept\s*map|mind\s*map|knowledge\s*graph|concept\s*graph)\b/i,
  /\bfirst\s*principles?\s*(map|model|diagram|builder)\b/i,
];

/**
 * Detects whether a user message naturally requests opening the Mental Model Builder
 * or Live Practice (Crucible) workspace without needing separate toolbar buttons.
 */
export function detectIntegratedToolIntent(text: string): IntegratedToolId {
  const cleaned = text.trim();
  if (!cleaned) return null;

  if (MENTAL_MODEL_PATTERNS.some((re) => re.test(cleaned))) {
    return "mental-model";
  }
  if (LIVE_PRACTICE_PATTERNS.some((re) => re.test(cleaned))) {
    return "live-practice";
  }
  return null;
}
