"use client";

import type { SkillFile, SkillRuntimeType } from "./types";

const PREFIX = "la_skill_draft_v1:";

export interface LocalSkillDraft {
  files: SkillFile[];
  projectId?: string;
  projectTitle?: string;
  categoryId?: string;
  runtimeType?: SkillRuntimeType;
  updatedAt: number;
}

export function loadLocalSkillDraft(key: string): LocalSkillDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.files)) return null;
    return parsed as LocalSkillDraft;
  } catch {
    return null;
  }
}

export function saveLocalSkillDraft(
  key: string,
  payloadInput:
    | SkillFile[]
    | {
        files: SkillFile[];
        projectId?: string;
        projectTitle?: string;
        categoryId?: string;
        runtimeType?: SkillRuntimeType;
      }
): void {
  if (typeof window === "undefined") return;
  try {
    const payload: LocalSkillDraft = Array.isArray(payloadInput)
      ? { files: payloadInput, updatedAt: Date.now() }
      : { ...payloadInput, updatedAt: Date.now() };
    window.localStorage.setItem(`${PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function clearLocalSkillDraft(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(`${PREFIX}${key}`);
  } catch {}
}
