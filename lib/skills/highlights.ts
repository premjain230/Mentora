import { SKILL_PATHS, findSkillCategory } from "./catalog";

export interface FeaturedSkillProject {
  id: string;
  title: string;
  categorySlug: string;
  categoryName: string;
  summary: string;
  outcome: string;
  href: string;
  actionLabel: string;
  isCoding: boolean;
}

export const FEATURED_SKILL_PROJECTS: FeaturedSkillProject[] = [
  {
    id: "proj-personal-web",
    title: "Personal Portfolio & Interactive Tracker",
    categorySlug: "programming",
    categoryName: "Programming & Web",
    summary: "Structure a responsive HTML/CSS site with interactive JavaScript state inside Code Studio.",
    outcome: "Multi-file HTML, CSS Grid, and DOM event handling",
    href: "/skills/programming/web-development/capstone-interactive-habit-tracker",
    actionLabel: "Build in Code Studio",
    isCoding: true,
  },
  {
    id: "proj-python-analyzer",
    title: "CLI Expense & Summary Analyzer",
    categorySlug: "programming",
    categoryName: "Programming & Python",
    summary: "Write functions, lists, and dictionaries to summarize spending categories in Python 3.",
    outcome: "Reusable Python script with automated test assertions",
    href: "/skills/programming/python/capstone-expense-analyzer",
    actionLabel: "Open Python Lab",
    isCoding: true,
  },
  {
    id: "proj-sql-revenue",
    title: "Relational SQL Revenue & Tier Report",
    categorySlug: "data-science",
    categoryName: "SQL & Data Science",
    summary: "Query live relational tables (orders, customers, products) with JOIN, GROUP BY, and aggregates in browser SQLite.",
    outcome: "Multi-table SQL analytics query",
    href: "/skills/data-science/sql-foundations/capstone-revenue-by-tier",
    actionLabel: "Query in SQL Studio",
    isCoding: true,
  },
  {
    id: "proj-js-engine",
    title: "JavaScript Task Filter & Priority Engine",
    categorySlug: "programming",
    categoryName: "JavaScript Logic",
    summary: "Build an immutable filter, search, and priority sorter verified by automated unit assertions.",
    outcome: "Pure array pipeline & sorting engine",
    href: "/skills/programming/javascript-algorithms/capstone-task-filter-engine",
    actionLabel: "Solve JS Capstone",
    isCoding: true,
  },
  {
    id: "proj-ai-rag",
    title: "Grounded AI Answer Verifier",
    categorySlug: "artificial-intelligence",
    categoryName: "Artificial Intelligence",
    summary: "Connect token counting, topic matching, and trusted-note grounding to prevent hallucinations.",
    outcome: "Verifiable AI retrieval workflow",
    href: "/skills/artificial-intelligence/ai-ml-engineering",
    actionLabel: "Start AI Track",
    isCoding: false,
  },
  {
    id: "proj-data-audit",
    title: "Revenue & Outlier Audit Report",
    categorySlug: "data-science",
    categoryName: "Data Science",
    summary: "Clean messy records, group segment totals, and isolate outliers skewing dataset metrics.",
    outcome: "Clean analytical summary & outlier threshold model",
    href: "/skills/data-science/data-analytics-python",
    actionLabel: "Open Data Lab",
    isCoding: false,
  },
  {
    id: "proj-prompt-workflow",
    title: "Structured Prompt & JSON Evaluator",
    categorySlug: "ai-productivity",
    categoryName: "AI Productivity",
    summary: "Design a 4-part prompt template with strict output validation and citation fact-checking.",
    outcome: "Repeatable AI workflow blueprint",
    href: "/skills/ai-productivity/prompt-engineering-lab",
    actionLabel: "Open Prompt Lab",
    isCoding: false,
  },
  {
    id: "proj-ux-tokens",
    title: "Accessible Design System Card",
    categorySlug: "ui-ux-design",
    categoryName: "Web Design & UI/UX",
    summary: "Calibrate spacing tokens, WCAG AA color contrast, and keyboard-friendly panels.",
    outcome: "Compliant UI component prototype",
    href: "/skills/ui-ux-design/ui-ux-design-systems",
    actionLabel: "Open UI/UX Lab",
    isCoding: false,
  },
];

export interface RecentSkillLesson {
  id: string;
  title: string;
  summary: string;
  estimatedMinutes: number;
  categorySlug: string;
  categoryName: string;
  pathSlug: string;
  pathTitle: string;
  href: string;
  updatedAt: string;
}

export function getRecentlyAddedLessons(limit = 6): RecentSkillLesson[] {
  const picks: RecentSkillLesson[] = [];
  // Pick one flagship entry from diverse categories so learners see breadth across paths
  for (const p of SKILL_PATHS) {
    const cat = findSkillCategory(p.categoryId);
    const lesson = p.lessons[p.lessons.length - 1] || p.lessons[0];
    if (!cat || !lesson) continue;
    picks.push({
      id: lesson.id,
      title: lesson.title,
      summary: lesson.summary,
      estimatedMinutes: lesson.estimatedMinutes,
      categorySlug: cat.slug,
      categoryName: cat.shortName,
      pathSlug: p.slug,
      pathTitle: p.title,
      href: `/skills/${cat.slug}/${p.slug}/${lesson.slug}`,
      updatedAt: lesson.updatedAt,
    });
  }
  return picks.slice(0, limit);
}
