"use client";

import { workspaceRequest } from "@/lib/workspace/client";
import type { CourseOnboardingState } from "@/components/course/CourseOnboardingModal";
import { ONBOARDING_STORAGE_KEY } from "@/components/course/CourseOnboardingModal";

export interface SyncedCourseProgress {
  courseId: string;
  title?: string;
  totalChapters?: number;
  completedChapterIds: string[];
  skippedChapterIds: string[];
  completedCount?: number;
  skippedCount?: number;
  masteryPct?: number;
  status?: "not_started" | "in_progress" | "completed";
  certificateEligible?: boolean;
  certificateId?: string | null;
  certificateIssuedAt?: string | null;
  assessmentScores?: Record<string, number>;
  submittedProjects: Record<string, { title: string; url?: string | null; notes?: string | null; submittedAt: string }>;
  chapterAttempts?: Record<string, number>;
  lastActivityAt?: string | null;
}

export interface ServerCertificateRecord {
  certificateId: string;
  courseId: string;
  courseTitle: string;
  categoryName?: string;
  learnerName: string;
  status?: string;
  completedChapters?: Array<{ id: string; title: string }>;
  skippedChapters?: Array<{ id: string; title: string }>;
  completedCount: number;
  skippedCount: number;
  totalChapters: number;
  masteryPct?: number;
  submittedProjects?: Array<{ chapterId: string; chapterTitle: string; title: string; submittedAt?: string | null }>;
  issuedAt: string | null;
  verificationPath: string;
}

export interface CourseSyncPayload {
  onboarding: CourseOnboardingState | null;
  courses: Record<string, SyncedCourseProgress>;
  certificates: ServerCertificateRecord[];
}

const PROGRESS_KEY = "la-course-progress-v1";
const MIGRATED_KEY = "la-course-migrated-firestore-v1";

function readLocalJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeLocalProgressSnapshot(courses: Record<string, SyncedCourseProgress>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(courses));
  } catch {}
}

export async function fetchSyncedCourseProgress(): Promise<CourseSyncPayload> {
  const localOnboarding = readLocalJson<CourseOnboardingState>(ONBOARDING_STORAGE_KEY);
  const localProgress = readLocalJson<Record<string, any>>(PROGRESS_KEY);
  const alreadyMigrated =
    typeof window !== "undefined" && window.localStorage.getItem(MIGRATED_KEY) === "1";

  // Idempotent one-time migration of existing localStorage records into Firestore
  if (!alreadyMigrated && (localOnboarding || (localProgress && Object.keys(localProgress).length > 0))) {
    try {
      const migrated = await workspaceRequest<CourseSyncPayload>("course-progress", {
        method: "POST",
        body: {
          action: "migrate_local",
          onboarding: localOnboarding,
          progress: localProgress || {},
        },
      });
      if (typeof window !== "undefined") {
        window.localStorage.setItem(MIGRATED_KEY, "1");
      }
      if (migrated?.courses) writeLocalProgressSnapshot(migrated.courses);
      return migrated;
    } catch {
      // If offline or unauthenticated, fall through to GET/local fallback
    }
  }

  const data = await workspaceRequest<CourseSyncPayload>("course-progress");
  if (data?.courses) writeLocalProgressSnapshot(data.courses);
  if (data?.onboarding && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(data.onboarding));
    } catch {}
  }
  return data;
}

export async function saveCourseOnboardingToServer(state: CourseOnboardingState): Promise<CourseSyncPayload> {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }
  return workspaceRequest<CourseSyncPayload>("course-progress", {
    method: "POST",
    body: { action: "save_onboarding", onboarding: state },
  });
}

export async function recordChapterAction(
  action: "complete_chapter" | "skip_chapter" | "submit_project",
  payload: {
    courseId: string;
    chapterId: string;
    assessmentScore?: number;
    title?: string;
    url?: string;
    notes?: string;
  }
): Promise<{ course: SyncedCourseProgress }> {
  return workspaceRequest<{ course: SyncedCourseProgress }>("course-progress", {
    method: "POST",
    body: { action, ...payload },
  });
}

export async function issueCourseCertificate(courseId: string): Promise<{ certificate: ServerCertificateRecord }> {
  return workspaceRequest<{ certificate: ServerCertificateRecord }>("course-progress", {
    method: "POST",
    body: { action: "issue_certificate", courseId },
  });
}
