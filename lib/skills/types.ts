export type SkillPillarId = "build" | "ai-systems" | "design" | "growth";

export type SkillRuntimeType = "web" | "python" | "javascript" | "sql";

export type SkillCategorySlug =
  | "programming"
  | "artificial-intelligence"
  | "data-science"
  | "cybersecurity"
  | "ai-productivity"
  | "no-code-automation"
  | "ui-ux-design"
  | "graphic-design"
  | "video-editing"
  | "digital-marketing"
  | "business-entrepreneurship";

export interface SkillPillar {
  id: SkillPillarId;
  name: string;
  tagline: string;
  description: string;
}

export interface SkillFaqItem {
  q: string;
  a: string;
}

export interface SkillFile {
  path: string;
  language: "html" | "css" | "javascript" | "python" | "sql" | "json" | "markdown";
  content: string;
  readOnly?: boolean;
}

export interface LessonCheck {
  id: string;
  label: string;
  /**
   * "web_dom_text" -> checks selector exists & optionally contains regex
   * "web_console"  -> checks console output contains regex
   * "web_js_eval"  -> evaluates expression in preview iframe returning boolean
   * "py_stdout"    -> checks Python stdout contains regex
   * "py_assert"    -> runs hidden Python assert snippet after user code
   * "js_stdout"    -> checks JS console output contains regex
   * "js_assert"    -> evaluates boolean JS expression against user JS scope
   * "sql_rows"     -> checks SQL result columns/rows match regex or minRows
   * "sql_assert"   -> runs hidden Python assertion against (columns, rows)
   */
  type:
    | "web_dom_text"
    | "web_console"
    | "web_js_eval"
    | "py_stdout"
    | "py_assert"
    | "js_stdout"
    | "js_assert"
    | "sql_rows"
    | "sql_assert";
  selector?: string;
  pattern?: string;
  expression?: string;
  pythonTest?: string;
  minRows?: number;
}

export interface LessonConceptCheck {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LessonExplanationBlock {
  heading: string;
  paragraphs: string[];
  codeExample?: {
    language: "html" | "css" | "javascript" | "python" | "sql";
    title: string;
    code: string;
  };
  tip?: string;
}

export interface SkillLesson {
  id: string;
  slug: string;
  moduleId: string;
  moduleTitle: string;
  level: "beginner" | "intermediate" | "advanced";
  title: string;
  summary: string;
  estimatedMinutes: number;
  runtimeType: SkillRuntimeType;
  isProject?: boolean;
  objectives: string[];
  conceptCheck?: LessonConceptCheck;
  explanationBlocks: LessonExplanationBlock[];
  commonMistakes: string[];
  challengePrompt: string;
  hints: string[];
  starterFiles: SkillFile[];
  checks: LessonCheck[];
  faqs: SkillFaqItem[];
  updatedAt: string;
}

export interface SkillModule {
  id: string;
  title: string;
  level: "beginner" | "intermediate" | "advanced";
  description: string;
  lessonSlugs: string[];
}

export interface SkillPath {
  id: string;
  slug: string;
  categoryId: SkillCategorySlug;
  title: string;
  subtitle: string;
  description: string;
  level: string;
  estimatedHours: number;
  runtimeType: SkillRuntimeType;
  isLive: boolean;
  objectives: string[];
  prerequisites: string[];
  modules: SkillModule[];
  lessons: SkillLesson[];
  faqs: SkillFaqItem[];
  updatedAt: string;
}

export interface SkillCategory {
  id: SkillCategorySlug;
  slug: SkillCategorySlug;
  pillarId: SkillPillarId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  overviewParagraphs: string[];
  status: "live" | "roadmap";
  studioName: string;
  runtimeSummary: string;
  coreSkills: string[];
  targetRoles: string[];
  relatedCategories: SkillCategorySlug[];
  studyCrossLinks: { label: string; path: string }[];
  faqs: SkillFaqItem[];
  updatedAt: string;
}

export interface SkillPathProgress {
  uid: string;
  categoryId: SkillCategorySlug;
  pathId: string;
  completedLessonIds: string[];
  currentLessonId: string | null;
  xp: number;
  streakDays: number;
  lastPracticedDate: string | null;
  updatedAt: string | null;
}

export interface SkillProjectRecord {
  id: string;
  uid: string;
  title: string;
  description: string;
  categoryId: SkillCategorySlug;
  pathId: string | null;
  lessonId: string | null;
  runtimeType: SkillRuntimeType;
  entryFile: string;
  status: "active" | "completed" | "archived";
  fileCount: number;
  totalBytes: number;
  isPublicPortfolio: boolean;
  files?: SkillFile[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface SqlResultTable {
  statement: string;
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
  rowCount: number;
}
