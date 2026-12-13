/**
 * Learning Allied — Universal Workspace Data Contracts & Extensible Registries
 *
 * Schema-versioned types for Research, Planning, General AI Chat, Library,
 * Preferences, Activity, and Product Separation.
 */

export const WORKSPACE_SCHEMA_VERSION = 1;

export type ProjectStatus = "active" | "paused" | "completed" | "archived";

/* ── Extensible Plan Types & Categories ──────────────────────────────────── */

export type PlanTypeId =
  | "roadmap"
  | "goal_plan"
  | "schedule"
  | "project_plan"
  | "strategy"
  | "task_plan"
  | (string & {});

export interface PlanTypeDefinition {
  id: PlanTypeId;
  label: string;
  shortDesc: string;
  aiFocus: string;
  defaultSections: string[];
  emphasizeTimeline: boolean;
  emphasizeScheduleBlocks: boolean;
  emphasizeStrategyAnalysis: boolean;
  emphasizeMilestones: boolean;
}

export const PLAN_TYPE_REGISTRY: Record<string, PlanTypeDefinition> = {
  roadmap: {
    id: "roadmap",
    label: "Roadmap",
    shortDesc: "Phased progression with milestones, dependencies, and timelines.",
    aiFocus: "Organize into sequential phases, clear milestones, task dependencies, and target timeframes.",
    defaultSections: ["Phases", "Milestones", "Tasks & Dependencies", "Timeline"],
    emphasizeTimeline: true,
    emphasizeScheduleBlocks: false,
    emphasizeStrategyAnalysis: false,
    emphasizeMilestones: true,
  },
  goal_plan: {
    id: "goal_plan",
    label: "Goal Plan",
    shortDesc: "Outcome-driven plan with measurable targets and habit checkpoints.",
    aiFocus: "Define measurable key results, milestones, and concrete action steps tied to the outcome.",
    defaultSections: ["Target Outcomes", "Milestones", "Action Steps"],
    emphasizeTimeline: true,
    emphasizeScheduleBlocks: false,
    emphasizeStrategyAnalysis: false,
    emphasizeMilestones: true,
  },
  schedule: {
    id: "schedule",
    label: "Schedule",
    shortDesc: "Time-blocked activities organized around dates, days, and cadence.",
    aiFocus: "Organize activities into dated/time-blocked slots, daily or weekly cadence, and realistic durations.",
    defaultSections: ["Schedule Blocks", "Cadence & Dates", "Tasks"],
    emphasizeTimeline: true,
    emphasizeScheduleBlocks: true,
    emphasizeStrategyAnalysis: false,
    emphasizeMilestones: false,
  },
  project_plan: {
    id: "project_plan",
    label: "Project Plan",
    shortDesc: "End-to-end execution structure with deliverables, phases, and blockers.",
    aiFocus: "Break execution into workstreams/phases, deliverables, priorities, dependencies, and risk checks.",
    defaultSections: ["Workstreams", "Deliverables & Milestones", "Execution Tasks"],
    emphasizeTimeline: true,
    emphasizeScheduleBlocks: false,
    emphasizeStrategyAnalysis: false,
    emphasizeMilestones: true,
  },
  strategy: {
    id: "strategy",
    label: "Strategy",
    shortDesc: "Objectives, strategic approaches, trade-offs, risks, and action pillars.",
    aiFocus: "Produce strategic objectives, core approaches, key considerations, risks with mitigations, and recommended actions.",
    defaultSections: ["Strategic Pillars", "Approaches & Trade-offs", "Risks & Mitigations", "Recommended Actions"],
    emphasizeTimeline: false,
    emphasizeScheduleBlocks: false,
    emphasizeStrategyAnalysis: true,
    emphasizeMilestones: true,
  },
  task_plan: {
    id: "task_plan",
    label: "Task Plan",
    shortDesc: "Focused, prioritized action items with subtasks and deadlines.",
    aiFocus: "Produce concrete, ordered tasks with subtasks, estimated effort, priorities, and clear completion criteria.",
    defaultSections: ["Priority Queue", "Tasks & Subtasks"],
    emphasizeTimeline: false,
    emphasizeScheduleBlocks: false,
    emphasizeStrategyAnalysis: false,
    emphasizeMilestones: false,
  },
};

export const PLAN_TYPES_LIST: PlanTypeDefinition[] = Object.values(PLAN_TYPE_REGISTRY);

export type PlanCategoryId =
  | "personal"
  | "business"
  | "education"
  | "professional"
  | "other"
  | (string & {});

export interface PlanCategoryDefinition {
  id: PlanCategoryId;
  label: string;
  description: string;
}

export const PLAN_CATEGORY_REGISTRY: PlanCategoryDefinition[] = [
  { id: "personal", label: "Personal", description: "Life goals, health, personal growth, and projects" },
  { id: "business", label: "Business", description: "Company strategy, launches, operations, and revenue" },
  { id: "education", label: "Education", description: "Courses, research study, certifications, and skills" },
  { id: "professional", label: "Professional", description: "Career growth, leadership, and work deliverables" },
  { id: "other", label: "Other", description: "Custom domain or cross-functional initiatives" },
];

export function getPlanTypeDefinition(planType?: string): PlanTypeDefinition {
  return PLAN_TYPE_REGISTRY[planType || ""] || PLAN_TYPE_REGISTRY.roadmap;
}

/* ── Research Workspace Models ───────────────────────────────────────────── */

export interface ResearchProject {
  id: string;
  uid: string;
  schemaVersion: number;
  name: string;
  objective: string;
  overview: string;
  description: string;
  projectInstructions: string;
  status: ProjectStatus;
  progressPct: number;
  tags: string[];
  sourceCount: number;
  noteCount: number;
  documentCount: number;
  messageCount: number;
  linkedPlanIds: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export type ResearchSourceType = "paper" | "web" | "upload" | "reference";
export type SourceCredibility = "peer_reviewed" | "authoritative" | "web" | "user_uploaded";

export interface ResearchSource {
  id: string;
  uid: string;
  title: string;
  type: ResearchSourceType;
  url?: string | null;
  authors?: string | null;
  publication?: string | null;
  publishedAt?: string | null;
  doi?: string | null;
  snippet: string;
  contentExtract?: string | null;
  libraryResourceId?: string | null;
  credibility: SourceCredibility;
  tags: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export type ResearchFindingType =
  | "fact"
  | "interpretation"
  | "hypothesis"
  | "question"
  | "summary";

export interface ResearchNote {
  id: string;
  uid: string;
  title: string;
  content: string;
  findingType: ResearchFindingType;
  linkedSourceIds: string[];
  tags: string[];
  pinned: boolean;
  libraryResourceId?: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export type ResearchDocumentType = "report" | "summary" | "literature_review" | "brief";

export interface ResearchDocument {
  id: string;
  uid: string;
  title: string;
  docType: ResearchDocumentType;
  content: string;
  citedSourceIds: string[];
  status: "draft" | "final";
  libraryResourceId?: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ResearchCitation {
  sourceId?: string | null;
  title: string;
  url?: string | null;
  publication?: string | null;
  authors?: string | null;
  snippet?: string | null;
  verified: boolean;
}

export interface ResearchMessage {
  id: string;
  uid: string;
  role: "user" | "assistant";
  content: string;
  citations: ResearchCitation[];
  epistemicSummary?: {
    establishedFacts: string[];
    interpretations: string[];
    hypothesesOrOpenQuestions: string[];
  } | null;
  retrievedContextUsed?: {
    sourcesCount: number;
    notesCount: number;
    historyTurnsCount: number;
    webResultsCount: number;
  } | null;
  provider?: string | null;
  model?: string | null;
  createdAt: string | null;
}

/* ── Planning Workspace Models ───────────────────────────────────────────── */

export interface StrategyMetadata {
  coreObjectives: string[];
  approaches: { title: string; rationale: string; tradeOffs?: string }[];
  considerations: string[];
  risks: { risk: string; impact: "low" | "medium" | "high"; mitigation: string }[];
  recommendedActions: string[];
}

export interface ScheduleMetadata {
  cadence: string;
  timeBlocks: { label: string; window: string; focus: string }[];
}

export interface PlanningProject {
  id: string;
  uid: string;
  schemaVersion: number;
  name: string;
  objective: string;
  overview: string;
  description: string;
  planType: PlanTypeId;
  category: PlanCategoryId;
  projectInstructions: string;
  status: ProjectStatus;
  progressPct: number;
  timeframe?: string | null;
  startDate?: string | null;
  targetDate?: string | null;
  linkedResearchId?: string | null;
  strategyMetadata?: StrategyMetadata | null;
  scheduleMetadata?: ScheduleMetadata | null;
  phaseCount: number;
  milestoneCount: number;
  taskCount: number;
  completedTaskCount: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PlanPhase {
  id: string;
  uid: string;
  title: string;
  description: string;
  order: number;
  startDate?: string | null;
  endDate?: string | null;
  status: "upcoming" | "active" | "completed";
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PlanMilestone {
  id: string;
  uid: string;
  phaseId?: string | null;
  title: string;
  description: string;
  dueDate?: string | null;
  status: "pending" | "in_progress" | "completed";
  criteria?: string | null;
  order: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PlanSubtask {
  id: string;
  title: string;
  completed: boolean;
}

export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type TaskStatus = "todo" | "in_progress" | "completed" | "blocked";

export interface PlanTask {
  id: string;
  uid: string;
  phaseId?: string | null;
  milestoneId?: string | null;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string | null;
  scheduledDate?: string | null;
  timeBlock?: string | null;
  estimatedMinutes?: number | null;
  dependsOnTaskIds: string[];
  subtasks: PlanSubtask[];
  order: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ProposedPlanChangeItem {
  entity: "phase" | "milestone" | "task" | "plan_meta";
  operation: "add" | "update" | "remove";
  targetId?: string | null;
  title: string;
  reason: string;
  data?: Record<string, unknown>;
}

export interface ProposedPlanDiff {
  proposalId: string;
  summary: string;
  status: "pending" | "applied" | "discarded";
  changes: ProposedPlanChangeItem[];
}

export interface PlanningMessage {
  id: string;
  uid: string;
  role: "user" | "assistant";
  content: string;
  proposedDiff?: ProposedPlanDiff | null;
  provider?: string | null;
  model?: string | null;
  createdAt: string | null;
}

export interface PlanHistoryEntry {
  id: string;
  uid: string;
  action: string;
  summary: string;
  actor: "user" | "ai_user_approved";
  createdAt: string | null;
}

/* ── General AI Chat Models ──────────────────────────────────────────────── */

export type WorkspaceChatMode = "general" | "brainstorm" | "writing" | "analysis" | "research";

export interface WorkspaceChat {
  id: string;
  uid: string;
  title: string;
  mode: WorkspaceChatMode;
  pinned: boolean;
  archived: boolean;
  attachedResourceIds: string[];
  messageCount: number;
  convertedToResearchId?: string | null;
  convertedToPlanId?: string | null;
  linkedPlanId?: string | null;
  linkedStudioId?: string | null;
  projectMemory?: ProjectMemory | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface OptimizedApproach {
  intent: string;
  confidence?: number;
  answerFormat: string;
  understoodGoal: string;
  strategySummary: string[];
  contextUsed?: string[];
  suggestedAction?: {
    type: "launch_studio" | "create_plan";
    label: string;
    payload: Record<string, unknown>;
  } | null;
}

export interface ProjectMemory {
  goal: string;
  decisions: string[];
  completedWork: string[];
  openIssues: string[];
  activeFiles: string[];
  updatedAt?: string;
}

export interface ChatArtifact {
  type: "plan_workspace" | "skill_studio";
  planId?: string;
  studioId?: string;
  title?: string;
  planType?: string;
  skillName?: string;
  archetype?: string;
  runtime?: string;
}

export interface SkillStudioRecord {
  id: string;
  uid: string;
  chatId?: string | null;
  skillName: string;
  archetype: "coding" | "prompt_engineering" | "universal_practice";
  runtime: "python" | "javascript" | "html_css_js" | "sql" | "prompt" | "general";
  level: "beginner" | "intermediate" | "advanced";
  goal: string;
  masteryPct: number;
  roadmap: { id: string; title: string; summary: string; status: "pending" | "in_progress" | "completed" }[];
  files: { path: string; language: string; content: string }[];
  activeFilePath?: string | null;
  promptDraft: string;
  promptVersions: { id: string; version: number; promptText: string; score: number; createdAt: string }[];
  activeChallenge?: {
    id: string;
    title: string;
    prompt: string;
    successCriteria: string[];
    difficulty: string;
  } | null;
  completedChallenges: string[];
  projectMilestones: { id: string; title: string; completed: boolean }[];
  lastAssessment?: {
    scorePct: number;
    correct: number;
    total: number;
    breakdown: {
      id: string;
      question: string;
      userChoice: number;
      correctIndex: number;
      isCorrect: boolean;
      explanation: string;
    }[];
    completedAt: string;
  } | null;
  notes?: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PromptEvaluation {
  totalScore: number;
  clarity: number;
  context: number;
  specificity: number;
  instructionQuality: number;
  dimensionReasons: Record<string, string>;
  missingInfo: string[];
  hallucinationRisk: { level: "low" | "medium" | "high"; reasons: string[] };
  suggestedImprovements: string[];
  improvedPrompt: string;
  structureSignals?: Record<string, unknown>;
  testOutput?: string | null;
  evaluatedAt: string;
}

export interface WorkspaceChatMessage {
  id: string;
  uid: string;
  role: "user" | "assistant";
  content: string;
  attachments?: { resourceId: string; title: string; resourceType: string }[];
  webSources?: { title: string; url: string; source: string; snippet?: string }[];
  optimizedApproach?: OptimizedApproach | null;
  artifacts?: ChatArtifact[];
  provider?: string | null;
  model?: string | null;
  createdAt: string | null;
}

/* ── Central Library Models ──────────────────────────────────────────────── */

export type LibraryResourceType =
  | "research_document"
  | "uploaded_file"
  | "research_note"
  | "generated_report"
  | "saved_reference"
  | "document";

export interface LibraryProjectLink {
  workspace: "research" | "planning" | "chat";
  projectId: string;
  projectName: string;
}

export interface LibraryResource {
  id: string;
  uid: string;
  schemaVersion: number;
  title: string;
  resourceType: LibraryResourceType;
  mimeType: string;
  fileName?: string | null;
  sizeBytes: number;
  storagePath?: string | null;
  externalUrl?: string | null;
  textContent: string;
  summary: string;
  tags: string[];
  folder: string;
  originWorkspace: "library" | "research" | "planning" | "chat";
  originEntityId?: string | null;
  linkedProjectRefs: LibraryProjectLink[];
  visibility: "private";
  archived: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

/* ── Activity & Dashboard Summary ────────────────────────────────────────── */

export interface WorkspaceActivityItem {
  id: string;
  uid: string;
  workspace: "research" | "planning" | "chat" | "library" | "study";
  action: string;
  entityId: string;
  entityTitle: string;
  summary: string;
  href: string;
  createdAt: string | null;
}

export interface WorkspacePreferences {
  theme: "light" | "dark";
  defaultWorkspace:
    | "dashboard"
    | "research"
    | "planning"
    | "chat"
    | "library"
    | "study"
    | "mental-model"
    | "crucible"
    | "action-digest";
  aiResponseStyle: "balanced" | "concise" | "detailed";
  citationFormat: "inline" | "apa" | "mla";
}

/* ── Mental Model Builder ────────────────────────────────────────────────── */

export type MentalModelDomain = "software" | "business" | "research" | "education" | "general";

export type MentalModelDiagramType =
  | "architecture"
  | "concept_map"
  | "process_flow"
  | "dependency"
  | "business_model";

export interface MentalModelDiagramNode {
  id: string;
  label: string;
  category: "core" | "input" | "process" | "output" | "risk" | "external";
  description: string;
  layer?: number;
}

export interface MentalModelDiagramEdge {
  from: string;
  to: string;
  label: string;
}

export interface MentalModelConcept {
  id: string;
  name: string;
  role: string;
  explanation: string;
  potentialMisunderstanding: string;
}

export interface MentalModelSocraticQuestion {
  id: string;
  question: string;
  targetConcept: string;
  hint: string;
  attempts: number;
  solved: boolean;
  lastUserAnswer?: string | null;
  lastFeedback?: {
    understood: boolean;
    misunderstanding: string | null;
    explanation: string;
    example: string;
    nextPrompt: string;
  } | null;
}

export interface MentalModelWhatIfExploration {
  id: string;
  scenario: string;
  directImpact: string;
  rippleEffects: string[];
  mitigations: string[];
  affectedNodeIds: string[];
  createdAt: string | null;
}

export interface MentalModelFollowupMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string | null;
}

export interface MentalModelSession {
  id: string;
  uid: string;
  schemaVersion: number;
  title: string;
  domain: MentalModelDomain;
  sourceKind: "text" | "code" | "document" | "research" | "business_plan" | "digest" | "crucible" | "library";
  sourceRefId?: string | null;
  sourceExcerpt: string;
  summary: string;
  underlyingLogic: string;
  coreConcepts: MentalModelConcept[];
  dependencies: string[];
  misconceptions: string[];
  areasNeedingExplanation: string[];
  diagram: {
    type: MentalModelDiagramType;
    title: string;
    nodes: MentalModelDiagramNode[];
    edges: MentalModelDiagramEdge[];
  };
  socraticQuestions: MentalModelSocraticQuestion[];
  whatIfPrompts: string[];
  whatIfExplorations: MentalModelWhatIfExploration[];
  followups: MentalModelFollowupMessage[];
  savedLibraryId?: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/* ── The Crucible ────────────────────────────────────────────────────────── */

export type CrucibleCategory =
  | "job_interview"
  | "technical_interview"
  | "business_pitch"
  | "investor_pitch"
  | "public_speaking"
  | "negotiation"
  | "sales"
  | "academic_viva"
  | "client_meeting"
  | "communication";

export type CrucibleDifficulty = "supportive" | "realistic" | "adversarial";

export interface CrucibleTurn {
  id: string;
  role: "ai" | "user";
  content: string;
  challengeTag?: string | null;
  turnRating?: {
    score: number;
    verdict: "strong" | "solid" | "weak";
    note: string;
  } | null;
  createdAt: string | null;
}

export interface CrucibleFeedback {
  overallScore: number;
  overallAssessment: string;
  communicationClarity: { score: number; notes: string };
  reasoningQuality: { score: number; notes: string };
  subjectKnowledge: { score: number; notes: string };
  confidenceIndicators: { level: "low" | "moderate" | "strong"; notes: string };
  strongResponses: Array<{ quote: string; whyItWorked: string }>;
  areasForImprovement: Array<{ issue: string; howToFix: string }>;
  suggestedExercises: string[];
  recommendedNextSimulation: { category: CrucibleCategory; objective: string; reason: string };
  weakConcepts: string[];
}

export interface CrucibleSession {
  id: string;
  uid: string;
  schemaVersion: number;
  category: CrucibleCategory;
  categoryLabel: string;
  objective: string;
  difficulty: CrucibleDifficulty;
  personaName: string;
  personaRole: string;
  personaBrief: string;
  contextRefType?: "mental_model" | "action_digest" | "library" | "manual" | null;
  contextRefId?: string | null;
  contextExcerpt: string;
  status: "active" | "completed";
  turns: CrucibleTurn[];
  liveTelemetry?: {
    reasoningQuality: number;
    communicationClarity: number;
    composureUnderPushback: number;
    objectiveCompletion: number;
    activeFocus: string;
    guidance: string;
  } | null;
  feedback: CrucibleFeedback | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/* ── Action Digest ───────────────────────────────────────────────────────── */

export interface DigestCollection {
  id: string;
  uid: string;
  name: string;
  description: string;
  resourceCount: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface DigestResourceExtraction {
  resourceId: string;
  title: string;
  sourceUrl?: string | null;
  sourceType: "url" | "text" | "document" | "note" | "research";
  collection: string;
  mainIdeas: string[];
  importantFindings: string[];
  keyFacts: string[];
  usefulExamples: string[];
  importantQuestions: string[];
  connectionsToExisting: Array<{
    relatedResourceId: string;
    relatedTitle: string;
    connection: string;
  }>;
  analyzedAt: string | null;
}

export interface ActionDigestRecord {
  id: string;
  uid: string;
  schemaVersion: number;
  title: string;
  userGoal: string;
  collection: string;
  resourceIds: string[];
  sourceReferences: Array<{ resourceId: string; title: string; url?: string | null }>;
  whatMatters: string;
  whyItMatters: string;
  whatToUnderstand: string[];
  crossResourceConnections: {
    commonThemes: string[];
    disagreements: string[];
    unansweredQuestions: string[];
  };
  potentialActions: Array<{ action: string; priority: "high" | "medium" | "low"; rationale: string }>;
  suggestedFollowUpResearch: string[];
  savedLibraryId?: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}
