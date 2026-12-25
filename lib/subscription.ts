/**
 * Learning Allied — Subscription & Plan Utilities
 * Matches client and server verification rules.
 */

import {
  resolveEntitlement,
  resolveIsPro,
  type EntitlementClaims,
  type EntitlementData,
} from "./entitlement";

export interface UserPlanData extends EntitlementData {
  role?: string;
  [key: string]: any;
}

import { PLAN_CONFIG } from "./plan-config";

export const FREE_LIMITS = {
  chat: PLAN_CONFIG.free.dailyChatGuide,
  analysis: PLAN_CONFIG.free.dailyAnalysisGuide,
  planner: PLAN_CONFIG.free.dailyPlannerMinutes,
  storageBytes: PLAN_CONFIG.free.libraryStorageBytes,
  monthlyCreditsUsd: PLAN_CONFIG.free.monthlyCreditsUsd,
  monthlyTokenLimit: PLAN_CONFIG.free.monthlyTokenLimit,
};

export const PRO_LIMITS = {
  chat: PLAN_CONFIG.pro.dailyChatGuide,
  analysis: PLAN_CONFIG.pro.dailyAnalysisGuide,
  planner: PLAN_CONFIG.pro.dailyPlannerMinutes,
  storageBytes: PLAN_CONFIG.pro.libraryStorageBytes,
  monthlyCreditsUsd: PLAN_CONFIG.pro.monthlyCreditsUsd,
  monthlyTokenLimit: PLAN_CONFIG.pro.monthlyTokenLimit,
};

export { resolveEntitlement, resolveIsPro };
export type { EntitlementClaims, EntitlementData };

/**
 * Legacy helper — evaluates only the (now server-owned) user document.
 * Prefer resolveIsPro({ claims, entitlement, userData }) when claims and the
 * entitlements record are available.
 */
export function isProUser(userData?: UserPlanData | null): boolean {
  if (!userData || typeof userData !== "object") return false;
  return resolveIsPro({ userData });
}
