"use client";

import { initFirebase } from "@/lib/firebase";
import type {
  SkillFile,
  SkillPathProgress,
  SkillProjectRecord,
  SkillRuntimeType,
} from "./types";
import type { WorkspaceContextPayload } from "./mentor-context";

async function getBearerToken(): Promise<string | null> {
  const { auth } = await initFirebase();
  const user = auth?.currentUser;
  if (!user) return null;
  return user.getIdToken();
}

async function skillsFetch<T>(
  domain: "progress" | "projects",
  options: {
    method?: "GET" | "POST";
    query?: Record<string, string>;
    body?: unknown;
  } = {}
): Promise<T> {
  const token = await getBearerToken();
  if (!token) {
    throw new Error("Please sign in to save your progress and projects.");
  }

  const url = new URL(`/api/skills/${domain}`, window.location.origin);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v) url.searchParams.set(k, v);
    }
  }

  const res = await fetch(url.toString(), {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchSkillPathProgress(pathId: string): Promise<SkillPathProgress | null> {
  const token = await getBearerToken();
  if (!token) return null;
  const data = await skillsFetch<{ progress: SkillPathProgress | null }>("progress", {
    query: { pathId },
  });
  return data.progress || null;
}

export async function fetchAllSkillProgress(): Promise<SkillPathProgress[]> {
  const token = await getBearerToken();
  if (!token) return [];
  const data = await skillsFetch<{ paths: SkillPathProgress[] }>("progress");
  return Array.isArray(data.paths) ? data.paths : [];
}

export async function recordLessonCompletion(payload: {
  categoryId: string;
  pathId: string;
  lessonId: string;
}): Promise<{ progress: SkillPathProgress; newlyCompleted: boolean }> {
  return skillsFetch("progress", {
    method: "POST",
    body: { action: "complete_lesson", ...payload },
  });
}

export async function listSkillProjects(): Promise<{
  projects: SkillProjectRecord[];
  limits: { maxFreeProjects: number; isPro: boolean };
}> {
  return skillsFetch("projects");
}

export async function getSkillProject(projectId: string): Promise<SkillProjectRecord> {
  const data = await skillsFetch<{ project: SkillProjectRecord }>("projects", {
    query: { projectId },
  });
  return data.project;
}

export async function saveSkillProject(payload: {
  projectId?: string;
  title: string;
  description?: string;
  categoryId: string;
  pathId?: string | null;
  lessonId?: string | null;
  runtimeType: SkillRuntimeType;
  entryFile: string;
  files: SkillFile[];
}): Promise<{ project: SkillProjectRecord }> {
  return skillsFetch("projects", {
    method: "POST",
    body: {
      action: payload.projectId ? "update_files" : "create",
      ...payload,
    },
  });
}

export async function deleteSkillProject(projectId: string): Promise<void> {
  await skillsFetch("projects", {
    method: "POST",
    body: { action: "delete", projectId },
  });
}

export async function updateSkillProjectStatus(
  projectId: string,
  status: "active" | "completed" | "archived"
): Promise<{ project: SkillProjectRecord }> {
  return skillsFetch("projects", {
    method: "POST",
    body: { action: "set_status", projectId, status },
  });
}

export async function setSkillProjectPortfolioVisibility(
  projectId: string,
  isPublicPortfolio: boolean,
  explicitConsent: boolean
): Promise<{ project: SkillProjectRecord }> {
  return skillsFetch("projects", {
    method: "POST",
    body: {
      action: "set_portfolio_visibility",
      projectId,
      isPublicPortfolio,
      explicitConsent,
    },
  });
}

export interface MentorQuotaInfo {
  plan: "free" | "pro";
  usedToday: number;
  limitToday: number | null;
  remainingToday: number | null;
}

export async function fetchMentorQuota(): Promise<MentorQuotaInfo | null> {
  const token = await getBearerToken();
  if (!token) return null;
  const res = await fetch("/api/skills/mentor", {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return res.json();
}

export async function streamSkillMentor(args: {
  message: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  context: WorkspaceContextPayload;
  onToken: (chunk: string) => void;
  onReset?: () => void;
  onQuota?: (quota: MentorQuotaInfo) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const token = await getBearerToken();
  if (!token) {
    throw new Error("Sign in to chat with your AI Coding Mentor (free daily allowance included).");
  }

  const res = await fetch("/api/skills/mentor", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: args.message,
      history: args.history.slice(-8),
      context: args.context,
    }),
    signal: args.signal,
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const err = new Error(errData.error || `Mentor error (${res.status})`) as Error & {
      quota?: MentorQuotaInfo;
      status?: number;
    };
    err.quota = errData.quota;
    err.status = res.status;
    throw err;
  }

  if (!res.body) {
    const text = await res.text();
    args.onToken(text);
    return text;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith("data:")) continue;
      const dataStr = trimmed.slice(5).trim();
      if (dataStr === "[DONE]") continue;
      try {
        const parsed = JSON.parse(dataStr);
        if (parsed.error) {
          throw new Error(
            typeof parsed.error === "string"
              ? parsed.error
              : parsed.error.message || "AI Mentor stream interrupted."
          );
        }
        if (parsed.event === "provider_switch" && parsed.reset) {
          fullText = "";
          args.onReset?.();
          continue;
        }
        if (parsed.quota && args.onQuota) {
          args.onQuota(parsed.quota);
        }
        const delta = parsed?.choices?.[0]?.delta?.content || parsed?.delta || "";
        if (delta) {
          fullText += delta;
          args.onToken(delta);
        }
      } catch (err) {
        if (err instanceof SyntaxError) {
          // Ignore partial keepalive lines
        } else {
          throw err;
        }
      }
    }
  }

  return fullText;
}
