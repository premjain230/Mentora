export type ContinuityPlanStatus =
  | "active"
  | "upcoming"
  | "paused"
  | "completed"
  | "archived";

export type ContinuityPlanCategory =
  | "personal"
  | "education"
  | "business"
  | "professional"
  | "creative"
  | "development"
  | "research"
  | "custom";

export type CheckInPreference =
  | "daily"
  | "every_2_days"
  | "weekly"
  | "as_needed"
  | "custom";

export type ReminderFrequency = "48h" | "72h" | "weekly";

export type ReferenceSourceType =
  | "research"
  | "chat"
  | "library"
  | "skills"
  | "arena";

export interface PlanReminderSettings {
  enabled: boolean;
  inactivityThresholdHours: number;
  frequency: ReminderFrequency;
  preferredHourLocal: number;
  quietHoursStart: number;
  quietHoursEnd: number;
  timezone: string;
  snoozedUntil: string | null;
  includeTitleInEmail: boolean;
}

export interface ContinuitySummary {
  text: string;
  confirmedFacts: string[];
  aiSuggestions: string[];
  editedByUser: boolean;
  generatedAt: string | null;
}

export interface ContinuityPlan {
  id: string;
  uid: string;
  title: string;
  description: string;
  desiredOutcome: string;
  category: ContinuityPlanCategory;
  customCategoryLabel: string;
  status: ContinuityPlanStatus;
  targetDate: string | null;
  nextAction: string;
  nextActionCompleted: boolean;
  notes: string;
  progressPct: number;
  milestoneCount: number;
  completedMilestoneCount: number;
  lastCompletedMilestoneTitle: string | null;
  lastMeaningfulActivityAt: string | null;
  lastActivitySummary: string | null;
  effectiveLastActivityAt?: string | null;
  effectiveActivitySource?: string;
  effectiveActivitySummary?: string | null;
  hoursSinceActivity?: number;
  checkInPreference: CheckInPreference;
  reminderSettings: PlanReminderSettings;
  continuitySummary: ContinuitySummary | null;
  resumedAt: string | null;
  completedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PlanMilestone {
  id: string;
  uid: string;
  title: string;
  description: string;
  status: "pending" | "completed";
  dueDate: string | null;
  order: number;
  completedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PlanDecision {
  id: string;
  uid: string;
  title: string;
  rationale: string;
  sourceType: string;
  sourceId: string | null;
  createdAt: string | null;
}

export interface PlanActivity {
  id: string;
  uid: string;
  type: string;
  summary: string;
  source: string;
  sourceId: string | null;
  createdAt: string | null;
}

export interface PlanContextReference {
  id: string;
  uid: string;
  sourceType: ReferenceSourceType;
  sourceId: string;
  title: string;
  subtitle: string;
  href: string;
  attachedAt: string | null;
  lastSyncedAt: string | null;
}

export interface LinkableSourceItem {
  sourceType: ReferenceSourceType;
  sourceId: string;
  title: string;
  subtitle: string;
  href: string;
  updatedAt: string | null;
}

export const CONTINUITY_CATEGORIES: Array<{
  id: ContinuityPlanCategory;
  label: string;
}> = [
  { id: "personal", label: "Personal" },
  { id: "education", label: "Education" },
  { id: "business", label: "Business" },
  { id: "professional", label: "Professional" },
  { id: "creative", label: "Creative" },
  { id: "development", label: "Development" },
  { id: "research", label: "Research" },
  { id: "custom", label: "Custom" },
];
