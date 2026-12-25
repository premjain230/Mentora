"use client";

import { initFirebase } from "@/lib/firebase";

export class WorkspaceApiError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(message: string, status = 500, code = "workspace_error", details?: Record<string, unknown>) {
    super(message);
    this.name = "WorkspaceApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const { auth } = await initFirebase();
  const user = auth?.currentUser;
  if (!user) {
    throw new WorkspaceApiError("Please sign in to continue.", 401, "unauthenticated");
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
  };
}

export type WorkspaceDomain =
  | "dashboard"
  | "research"
  | "planning"
  | "chat"
  | "library"
  | "profile"
  | "studio"
  | "mental-model"
  | "crucible"
  | "action-digest"
  | "social"
  | "messages"
  | "collab"
  | "continuity"
  | "notebook"
  | "study-tracking"
  | "course-progress";

export async function workspaceRequest<T = any>(
  domain: WorkspaceDomain | `${WorkspaceDomain}?${string}`,
  options: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    query?: Record<string, string | number | boolean | undefined | null>;
    body?: unknown;
    signal?: AbortSignal;
  } = {}
): Promise<T> {
  const method = options.method || "GET";
  const authHeaders = await getAuthHeaders();

  const url = new URL(`/api/workspace/${domain}`, window.location.origin);
  if (options.query) {
    for (const [key, val] of Object.entries(options.query)) {
      if (val !== undefined && val !== null && val !== "") {
        url.searchParams.set(key, String(val));
      }
    }
  }

  const headers: Record<string, string> = {
    ...authHeaders,
    Accept: "application/json",
  };
  let body: string | undefined;
  if (options.body !== undefined && method !== "GET") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const response = await fetch(url.toString(), {
    method,
    headers,
    body,
    signal: options.signal,
    credentials: "same-origin",
    cache: "no-store",
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const errObj = payload?.error && typeof payload.error === "object" ? payload.error : null;
    const message =
      errObj?.message ||
      (typeof payload?.error === "string" ? payload.error : null) ||
      `Request failed (${response.status}).`;
    const code = errObj?.code || payload?.code || "request_failed";
    throw new WorkspaceApiError(message, response.status, code, errObj || payload || undefined);
  }

  return payload as T;
}

export interface StreamWorkspaceChatCallbacks {
  onDelta: (chunk: string) => void;
  onReset?: () => void;
  onStatus?: (status: { stage: string; detail: string }) => void;
  onMeta?: (meta: {
    webSources?: any[];
    searchStrategy?: string;
    provider?: string;
    model?: string;
    chatId?: string;
    chatTitle?: string;
    optimizedApproach?: any;
    artifacts?: any[];
  }) => void;
}

/**
 * Streams a General AI Chat completion via `/api/workspace/chat` (SSE),
 * cleanly handling Gemini -> Groq mid-stream provider_switch resets.
 */
export async function streamWorkspaceChat(
  payload: {
    chatId?: string | null;
    question: string;
    mode?: string;
    userLevel?: string;
    useWebSearch?: boolean | "auto";
    attachedResourceIds?: string[];
    voiceMode?: boolean;
    studyMode?: boolean;
    model?: string;
    provider?: string;
  },
  callbacks: StreamWorkspaceChatCallbacks,
  signal?: AbortSignal
): Promise<{
  chatId: string;
  content: string;
  webSources: any[];
  optimizedApproach: any | null;
  artifacts: any[];
  provider: string | null;
  model: string | null;
}> {
  const authHeaders = await getAuthHeaders();
  const response = await fetch("/api/workspace/chat", {
    method: "POST",
    headers: {
      ...authHeaders,
      "Content-Type": "application/json",
      Accept: "text/event-stream, application/json",
    },
    body: JSON.stringify({
      action: "send_stream",
      ...payload,
    }),
    signal,
    credentials: "same-origin",
  });

  const contentType = response.headers.get("content-type") || "";
  if (!response.ok) {
    const errData = await response.json().catch(() => null);
    const errObj = errData?.error && typeof errData.error === "object" ? errData.error : null;
    throw new WorkspaceApiError(
      errObj?.message || errData?.error || `Chat request failed (${response.status})`,
      response.status,
      errObj?.code || "chat_error",
      errObj || errData || undefined
    );
  }

  // Fallback JSON response (if non-streamed)
  if (!contentType.includes("text/event-stream") || !response.body) {
    const data = await response.json();
    const content = data?.reply || data?.choices?.[0]?.message?.content || "";
    if (content) callbacks.onDelta(content);
    callbacks.onMeta?.({
      webSources: data?.webSources || [],
      provider: data?.provider || null,
      model: data?.model || null,
      chatId: data?.chatId || payload.chatId || undefined,
    });
    return {
      chatId: data?.chatId || payload.chatId || "",
      content,
      webSources: data?.webSources || [],
      optimizedApproach: data?.optimizedApproach || null,
      artifacts: data?.artifacts || [],
      provider: data?.provider || null,
      model: data?.model || null,
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let fullContent = "";
  let resolvedChatId = payload.chatId || "";
  let webSources: any[] = [];
  let optimizedApproach: any | null = null;
  let artifacts: any[] = [];
  let provider: string | null = null;
  let model: string | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || !line.startsWith("data:")) continue;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === "[DONE]") continue;

      let parsed: any;
      try {
        parsed = JSON.parse(dataStr);
      } catch {
        continue;
      }

      if (parsed?.event === "status") {
        if (parsed.stage || parsed.detail) {
          callbacks.onStatus?.({
            stage: String(parsed.stage || "searching"),
            detail: String(parsed.detail || "Searching…"),
          });
        }
        continue;
      }

      if (parsed?.event === "meta") {
        if (parsed.chatId) resolvedChatId = parsed.chatId;
        if (Array.isArray(parsed.webSources)) webSources = parsed.webSources;
        if (parsed.optimizedApproach) optimizedApproach = parsed.optimizedApproach;
        if (Array.isArray(parsed.artifacts)) artifacts = parsed.artifacts;
        if (parsed.provider) provider = parsed.provider;
        if (parsed.model) model = parsed.model;
        callbacks.onMeta?.({
          chatId: resolvedChatId,
          webSources,
          optimizedApproach,
          artifacts,
          provider,
          model,
        });
        continue;
      }

      if (parsed?.event === "provider_switch" && parsed?.reset) {
        fullContent = "";
        provider = parsed.provider || provider;
        callbacks.onReset?.();
        continue;
      }

      if (parsed?.error) {
        throw new WorkspaceApiError(
          parsed.error.message || "Stream interrupted.",
          502,
          parsed.error.code || "stream_interrupted"
        );
      }

      const delta = parsed?.choices?.[0]?.delta?.content;
      if (typeof delta === "string" && delta.length > 0) {
        fullContent += delta;
        callbacks.onDelta(delta);
      }
    }
  }

  return {
    chatId: resolvedChatId,
    content: fullContent,
    webSources,
    optimizedApproach,
    artifacts,
    provider,
    model,
  };
}
