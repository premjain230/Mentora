"use client";

import { initFirebase } from "@/lib/firebase";

export type JarvisVoiceState =
  | "idle"
  | "connecting"
  | "listening"
  | "processing"
  | "speaking"
  | "interrupted"
  | "paused"
  | "error";

export interface JarvisActionCard {
  id: string;
  toolName: string;
  module: string;
  status: string;
  title: string;
  summary: string;
  href?: string | null;
}

export interface JarvisSourceRef {
  module: string;
  label: string;
  href: string;
}

export interface JarvisPendingCandidate {
  friendUid?: string;
  id?: string;
  displayName?: string;
  username?: string;
  title?: string;
  status?: string;
}

export interface JarvisPendingAction {
  id: string;
  toolName: string;
  summary: string;
  status: "pending" | "confirmed" | "cancelled" | "expired";
  candidates?: JarvisPendingCandidate[];
  baseArgs?: Record<string, unknown>;
}

export interface JarvisAdaptiveAgentStatus {
  id: string;
  name: string;
  role: string;
  objective: string;
  stage: number;
  status: string;
  summary?: string | null;
  error?: string | null;
  latencyMs?: number | null;
}

export interface JarvisAdaptiveExecution {
  taskId: string;
  mode: string;
  status: string;
  complexity: string;
  agentCount: number;
  completedCount: number;
  progressPct: number;
  durationMs: number;
  agents: JarvisAdaptiveAgentStatus[];
  findings: Array<{ agentId: string; title: string; summary: string }>;
  verification?: { approved: boolean; score: number; summary: string } | null;
  uncertainties?: string[];
}

export interface JarvisMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  inputMode: "voice" | "text";
  transcriptStatus?: "streaming" | "final";
  relatedModule?: string | null;
  executionStatus?: string;
  executionMode?: string | null;
  adaptiveExecution?: JarvisAdaptiveExecution | null;
  actionCards?: JarvisActionCard[];
  sourceRefs?: JarvisSourceRef[];
  pendingAction?: JarvisPendingAction | null;
  provider?: string | null;
  model?: string | null;
  createdAt?: string | null;
}

export interface JarvisSession {
  id: string;
  title: string;
  status: string;
  interactionMode: string;
  saved: boolean;
  messageCount: number;
  lastMessageAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface JarvisActivityItem {
  id: string;
  actionType: string;
  module: string;
  status: string;
  resourceReferences: Array<{ type?: string; id?: string; href?: string }>;
  resultSummary: string;
  createdAt: string | null;
}

export interface JarvisPreferences {
  preferredVoice: "Sulafat" | "Zephyr" | "Leda" | "Achird" | "Aoede" | "Kore" | "Puck" | "Charon" | "Fenrir";
  speechEnabled: boolean;
  subtitlesEnabled: boolean;
  preferredInteractionMode: "hybrid" | "voice" | "text";
  personalizationEnabled: boolean;
}

export interface JarvisPageContext {
  module?: string;
  planId?: string;
  workspaceId?: string;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const { auth } = await initFirebase();
  const user = auth?.currentUser;
  if (!user) {
    throw new Error("Please sign in to use JARVIS.");
  }
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export async function jarvisFetch<T = any>(
  path: string,
  options: { method?: "GET" | "POST"; body?: unknown; signal?: AbortSignal } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(await getAuthHeaders()),
    Accept: "application/json",
  };
  let body: string | undefined;
  if (options.body !== undefined && options.method === "POST") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  const resp = await fetch(path, {
    method: options.method || "GET",
    headers,
    body,
    signal: options.signal,
    credentials: "same-origin",
    cache: "no-store",
  });
  const payload = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(payload?.error || `JARVIS request failed (${resp.status}).`);
  }
  return payload as T;
}

export async function streamJarvisTurn(
  params: {
    sessionId?: string;
    message: string;
    inputMode?: "text" | "voice";
    pageContext?: JarvisPageContext | null;
    idempotencyKey?: string;
    explicitTeamRequest?: boolean;
    buildWebsite?: boolean;
    autoPrompt?: boolean;
    studyMode?: boolean;
    turboMode?: boolean;
    model?: string;
    provider?: string;
    signal?: AbortSignal;
  },
  callbacks: {
    onStatus?: (stage: string, detail?: any) => void;
    onDelta?: (chunk: string) => void;
    onMeta?: (meta: any) => void;
    onError?: (errMsg: string) => void;
  }
): Promise<any> {
  const headers: Record<string, string> = {
    ...(await getAuthHeaders()),
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };

  const tz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
      : "UTC";

  const resp = await fetch("/api/jarvis/stream", {
    method: "POST",
    headers,
    body: JSON.stringify({
      sessionId: params.sessionId,
      message: params.message,
      inputMode: params.inputMode || "text",
      pageContext: params.pageContext || null,
      timeZone: tz,
      idempotencyKey: params.idempotencyKey,
      explicitTeamRequest: params.explicitTeamRequest === true,
      buildWebsite: params.buildWebsite === true,
      autoPrompt: params.autoPrompt === true,
      studyMode: params.studyMode === true,
      turboMode: params.turboMode === true,
      model: params.model,
      provider: params.provider,
    }),
    signal: params.signal,
    credentials: "same-origin",
  });

  if (!resp.ok || !resp.body) {
    const errPayload = await resp.json().catch(() => null);
    throw new Error(errPayload?.error || `JARVIS stream failed (${resp.status}).`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalMeta: any = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const dataStr = trimmed.slice(5).trim();
      if (dataStr === "[DONE]") continue;
      try {
        const evt = JSON.parse(dataStr);
        if (evt.type === "status") {
          callbacks.onStatus?.(evt.stage, evt);
        } else if (evt.type === "delta" && typeof evt.chunk === "string") {
          callbacks.onDelta?.(evt.chunk);
        } else if (evt.type === "meta") {
          finalMeta = evt;
          callbacks.onMeta?.(evt);
        } else if (evt.type === "error") {
          callbacks.onError?.(evt.error || "Stream error");
        }
      } catch {
        // Ignore malformed SSE lines
      }
    }
  }

  return finalMeta;
}
