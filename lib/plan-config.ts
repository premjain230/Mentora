/**
 * Learning Allied — Single Source of Truth for Subscription Plans, Credits & Quotas
 *
 * Every UI surface (Usage page, Subscription page, Upgrade modal, Library quota)
 * should read its displayed numbers from this module so marketing copy and
 * backend enforcement stay 100% aligned.
 *
 * Note: Pro is NOT unlimited. All AI usage draws from explicit monthly credit
 * and token allowances enforced server-side in server/_credits.js.
 */

export type PlanTier = "free" | "pro";

export interface PlanQuotaConfig {
  id: PlanTier;
  name: string;
  label: string;
  monthlyCreditsUsd: number;
  monthlyTokenLimit: number;
  dailyChatGuide: number;
  dailyAnalysisGuide: number;
  dailyPlannerMinutes: number;
  libraryStorageBytes: number;
  libraryStorageMb: number;
  maxUploadFileBytes: number;
  maxUploadFileMb: number;
  courseAccess: string;
  features: string[];
  resetPeriodLabel: string;
}

export const TOKENS_PER_DOLLAR = 100_000;
export const NEW_SIGNUP_BONUS_USD = 3.0;
export const NEW_SIGNUP_BONUS_TOKENS = 300_000;

export const FREE_STORAGE_MB = 10;
export const PRO_STORAGE_MB = 50;

export const FREE_STORAGE_BYTES = FREE_STORAGE_MB * 1024 * 1024;
export const PRO_STORAGE_BYTES = PRO_STORAGE_MB * 1024 * 1024;

export const PLAN_CONFIG: Record<PlanTier, PlanQuotaConfig> = {
  free: {
    id: "free",
    name: "Starter",
    label: "Free Plan",
    monthlyCreditsUsd: 3.0,
    monthlyTokenLimit: 300_000,
    dailyChatGuide: 20,
    dailyAnalysisGuide: 20,
    dailyPlannerMinutes: 30,
    libraryStorageBytes: FREE_STORAGE_BYTES,
    libraryStorageMb: FREE_STORAGE_MB,
    maxUploadFileBytes: FREE_STORAGE_BYTES,
    maxUploadFileMb: FREE_STORAGE_MB,
    courseAccess: "Core chapters & interactive sandboxes",
    resetPeriodLabel: "Resets 1st of each month (UTC)",
    features: [
      "$3.00 monthly AI credits (300,000 tokens/month)",
      "+$3.00 one-time bonus credits on signup",
      "Up to 20 guided chats & analyses/day",
      "30 min/day Study Planner allowance",
      `${FREE_STORAGE_MB} MB Library file storage`,
      "Core courses, Notebook, Mental Models & Live Practice",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    label: "Pro Member",
    monthlyCreditsUsd: 30.0,
    monthlyTokenLimit: 3_000_000,
    dailyChatGuide: 200,
    dailyAnalysisGuide: 200,
    dailyPlannerMinutes: 300,
    libraryStorageBytes: PRO_STORAGE_BYTES,
    libraryStorageMb: PRO_STORAGE_MB,
    maxUploadFileBytes: 10 * 1024 * 1024,
    maxUploadFileMb: 10,
    courseAccess: "Full Software Development curriculum & certificates",
    resetPeriodLabel: "Resets 1st of each month (UTC)",
    features: [
      "$30.00 monthly AI credits (3,000,000 tokens/month)",
      "Priority access to reasoning & coding models",
      "Higher daily chat & analysis quotas (200/day fair-use)",
      "300 min/day Study Planner allowance",
      `${PRO_STORAGE_MB} MB Library file storage`,
      "All courses, certificates, Proof of Work & Shared Spaces",
    ],
  },
};

export function getPlanConfig(plan?: string | null): PlanQuotaConfig {
  return plan === "pro" ? PLAN_CONFIG.pro : PLAN_CONFIG.free;
}

export function formatBytesCompact(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}
