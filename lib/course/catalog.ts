/**
 * Learning Allied — Structured Courses Catalog
 *
 * Evolves the existing /skills architecture into structured, progressive
 * courses under professional learning categories — starting with
 * "Software Development" (Python, AI, HTML, CSS, JavaScript, React, Java).
 *
 * Designed to be extensible: add a new category or path entry here without
 * rebuilding routes, onboarding, progress tracking, or certificates.
 */

import { SKILL_PATHS } from "@/lib/skills/catalog";
import type { SkillPath } from "@/lib/skills/types";

export type ExperienceLevel = "beginner" | "familiar" | "experienced";

export interface CourseChapterAssignment {
  title: string;
  brief: string;
  deliverables: string[];
  complexity: "Foundation" | "Applied" | "Real-World" | "Capstone";
}

export interface CourseChapter {
  id: string;
  slug: string;
  title: string;
  level: "beginner" | "intermediate" | "advanced";
  estimatedMinutes: number;
  outcome: string;
  summary: string;
  exampleCode?: { language: string; title: string; code: string };
  practicePrompt: string;
  assessmentQuestion: string;
  finalAssignment: CourseChapterAssignment;
  legacyLessonHref?: string;
  isProject?: boolean;
}

export interface CoursePath {
  id: string;
  slug: string;
  categoryId: string;
  title: string;
  subtitle: string;
  description: string;
  techTag: string;
  runtime: "python" | "web" | "javascript" | "java-preview" | "ai-python";
  runtimeNote: string;
  level: string;
  estimatedHours: number;
  sourceSkillPathSlug?: string;
  chapters: CourseChapter[];
}

export interface CourseCategory {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  pathIds: string[];
}

function adaptSkillPathChapters(path: SkillPath, categorySlug: string): CourseChapter[] {
  return path.lessons.map((lesson, idx) => {
    const firstExample = lesson.explanationBlocks?.[0]?.codeExample;
    const complexity: CourseChapterAssignment["complexity"] =
      idx === path.lessons.length - 1
        ? "Capstone"
        : lesson.level === "advanced"
        ? "Real-World"
        : lesson.level === "intermediate"
        ? "Applied"
        : "Foundation";

    return {
      id: lesson.id,
      slug: lesson.slug,
      title: lesson.title,
      level: lesson.level,
      estimatedMinutes: lesson.estimatedMinutes,
      outcome:
        lesson.objectives?.[0] ||
        `Apply ${lesson.title} in a working project inside Code Studio.`,
      summary: lesson.summary,
      exampleCode: firstExample
        ? {
            language: firstExample.language,
            title: firstExample.title,
            code: firstExample.code,
          }
        : undefined,
      practicePrompt: lesson.challengePrompt,
      assessmentQuestion:
        lesson.conceptCheck?.question ||
        `Explain when and why you would use ${lesson.title} in real software.`,
      finalAssignment: {
        title: lesson.isProject
          ? `Project: ${lesson.title}`
          : `Chapter Assignment: Build with ${lesson.title}`,
        brief: lesson.isProject
          ? lesson.challengePrompt
          : `Build a small, useful application applying ${lesson.title} — not just a syntax snippet. Explain your design choices and verify edge cases in Code Studio.`,
        deliverables: [
          "Working implementation tested in Code Studio",
          "Clear handling of at least two edge cases",
          "Brief note explaining what you built and how it works",
        ],
        complexity,
      },
      legacyLessonHref: `/skills/${categorySlug}/${path.slug}/${lesson.slug}`,
      isProject: Boolean(lesson.isProject),
    };
  });
}

function getLegacyPath(slug: string): SkillPath | undefined {
  return SKILL_PATHS.find((p) => p.slug === slug);
}

const pythonLegacy = getLegacyPath("python");
const aiLegacy = getLegacyPath("ai-ml-engineering");
const webLegacy = getLegacyPath("web-development");
const jsLegacy = getLegacyPath("javascript-algorithms");

function filterWebChapters(match: (title: string) => boolean, fallbackFirst = 2): CourseChapter[] {
  if (!webLegacy) return [];
  const all = adaptSkillPathChapters(webLegacy, "programming");
  const filtered = all.filter((ch) => match(`${ch.title} ${ch.summary}`));
  return filtered.length > 0 ? filtered : all.slice(0, fallbackFirst);
}

export const COURSE_CATEGORIES: CourseCategory[] = [
  {
    id: "software-development",
    slug: "software-development",
    name: "Software Development",
    tagline: "Go from first principles to shipping real applications.",
    description:
      "A structured, project-driven journey covering Python, Artificial Intelligence, HTML, CSS, JavaScript, React, and Java. Every chapter ends with a real-world assignment you can showcase in Proof of Work.",
    pathIds: [
      "python",
      "artificial-intelligence",
      "html",
      "css",
      "javascript",
      "react",
      "java",
    ],
  },
];

export const COURSE_PATHS: CoursePath[] = [
  {
    id: "python",
    slug: "python",
    categoryId: "software-development",
    title: "Python",
    subtitle: "Automation, data processing, clean architecture & problem solving",
    description:
      "Write and execute real Python 3 directly in your browser using our isolated WebAssembly Pyodide runtime. Progress from core syntax to practical data tools.",
    techTag: "Python",
    runtime: "python",
    runtimeNote: "Runs live in isolated Pyodide Python 3 (browser WebAssembly).",
    level: "Beginner → Applied",
    estimatedHours: pythonLegacy?.estimatedHours || 10,
    sourceSkillPathSlug: "python",
    chapters: pythonLegacy ? adaptSkillPathChapters(pythonLegacy, "programming") : [],
  },
  {
    id: "artificial-intelligence",
    slug: "artificial-intelligence",
    categoryId: "software-development",
    title: "Artificial Intelligence",
    subtitle: "Foundations, embeddings, evaluation, RAG & building AI applications",
    description:
      "Understand how modern AI systems actually work — from tokenization and vector similarity to reliable evaluation and retrieval-augmented apps.",
    techTag: "Artificial Intelligence",
    runtime: "ai-python",
    runtimeNote: "Runs live in isolated Python AI Lab inside Code Studio.",
    level: "Intermediate",
    estimatedHours: aiLegacy?.estimatedHours || 10,
    sourceSkillPathSlug: "ai-ml",
    chapters: aiLegacy ? adaptSkillPathChapters(aiLegacy, "artificial-intelligence") : [],
  },
  {
    id: "html",
    slug: "html",
    categoryId: "software-development",
    title: "HTML",
    subtitle: "Semantic structure, accessibility, forms & document architecture",
    description:
      "Learn how modern web applications are structured for browsers, screen readers, and search engines through real interactive pages.",
    techTag: "HTML",
    runtime: "web",
    runtimeNote: "Runs live in the isolated HTML/CSS/JS browser sandbox.",
    level: "Beginner",
    estimatedHours: 5,
    sourceSkillPathSlug: "web-development",
    chapters: [
      ...filterWebChapters((t) => /html|semantic|form|structure|accessib|layout|card/i.test(t)),
      {
        id: "html-assignment-tracker-capstone",
        slug: "student-organizer-structure",
        title: "Accessible Multi-Section App Structure",
        level: "intermediate",
        estimatedMinutes: 45,
        outcome: "Design a semantic, keyboard-accessible HTML skeleton for a real student productivity app.",
        summary: "Structure landmarks, navigation, deadline tables, and goal-entry forms with valid ARIA labels.",
        practicePrompt: "Build the semantic HTML for a Student Assignment Organizer with landmarks, filters, and an accessible task form.",
        assessmentQuestion: "Why do semantic landmarks like <main>, <nav>, and <section> outperform generic <div> wrappers?",
        finalAssignment: {
          title: "Student Assignment Organizer (HTML Structure)",
          brief: "Create the semantic HTML foundation for a website that helps students organize their assignments, track deadlines, and manage their learning goals.",
          deliverables: ["Proper header/nav/main/footer landmarks", "Accessible form with labels and validation attributes", "Structured assignment table or list with due-date semantics"],
          complexity: "Capstone",
        },
        legacyLessonHref: "/course/studio",
        isProject: true,
      },
    ],
  },
  {
    id: "css",
    slug: "css",
    categoryId: "software-development",
    title: "CSS",
    subtitle: "Modern layouts, Flexbox, Grid, design tokens & responsive interfaces",
    description:
      "Design crisp, responsive interfaces that adapt gracefully from small phones to wide desktop monitors without relying on brittle hacks.",
    techTag: "CSS",
    runtime: "web",
    runtimeNote: "Runs live in the isolated HTML/CSS/JS browser sandbox.",
    level: "Beginner → Intermediate",
    estimatedHours: 6,
    sourceSkillPathSlug: "web-development",
    chapters: [
      ...filterWebChapters((t) => /css|flex|grid|style|responsive|layout|design|theme/i.test(t)),
      {
        id: "css-responsive-system-capstone",
        slug: "responsive-dashboard-theme",
        title: "Design Tokens & Light/Dark Responsive UI",
        level: "intermediate",
        estimatedMinutes: 50,
        outcome: "Implement independent Light and Dark CSS variables and a mobile-first dashboard grid.",
        summary: "Use CSS custom properties, Flexbox/Grid, fluid typography, and media queries without horizontal overflow.",
        practicePrompt: "Style an assignment dashboard so it works cleanly on 360px phones and 1280px desktops in both Light and Dark modes.",
        assessmentQuestion: "Why should surface colors live in semantic CSS custom properties instead of hardcoded hex values inside components?",
        finalAssignment: {
          title: "Responsive Themeable Study Dashboard",
          brief: "Transform a plain student organizer into a clean, responsive application supporting independent Light and Dark modes with accessible contrast.",
          deliverables: ["CSS variable token system for both themes", "Mobile-first Grid/Flex layout with zero overflow", "Keyboard focus-visible states on all controls"],
          complexity: "Capstone",
        },
        legacyLessonHref: "/course/studio",
        isProject: true,
      },
    ],
  },
  {
    id: "javascript",
    slug: "javascript",
    categoryId: "software-development",
    title: "JavaScript",
    subtitle: "State, async flows, DOM interactivity & algorithmic thinking",
    description:
      "Master modern JavaScript by building interactive tools, debugging state bugs, and solving real data-transformation problems.",
    techTag: "JavaScript",
    runtime: "javascript",
    runtimeNote: "Runs live in the isolated JavaScript Sandbox inside Code Studio.",
    level: "Beginner → Applied",
    estimatedHours: jsLegacy?.estimatedHours || 10,
    sourceSkillPathSlug: "javascript-algorithms",
    chapters: jsLegacy ? adaptSkillPathChapters(jsLegacy, "programming") : [],
  },
  {
    id: "react",
    slug: "react",
    categoryId: "software-development",
    title: "React",
    subtitle: "Components, hooks, state architecture & modern frontend apps",
    description:
      "Think in declarative UI trees, manage complex client state cleanly, build reusable hooks, and ship production-ready interactive interfaces.",
    techTag: "React",
    runtime: "web",
    runtimeNote: "Prototype JSX/component patterns in Code Studio with live HTML/CSS/JS preview.",
    level: "Intermediate",
    estimatedHours: 12,
    chapters: [
      {
        id: "react-components-props",
        slug: "components-and-props",
        title: "Component Thinking & Data Flow",
        level: "beginner",
        estimatedMinutes: 35,
        outcome: "Break a real interface into small, reusable, single-responsibility React components with explicit props.",
        summary: "Learn unidirectional data flow, composition over inheritance, and clean TypeScript prop contracts.",
        exampleCode: {
          language: "javascript",
          title: "AssignmentCard.tsx",
          code: `export function AssignmentCard({ title, dueDate, done, onToggle }) {\n  return (\n    <article className={done ? "card done" : "card"}>\n      <h3>{title}</h3>\n      <p>Due: {dueDate}</p>\n      <button onClick={onToggle}>{done ? "Completed" : "Mark Done"}</button>\n    </article>\n  );\n}`,
        },
        practicePrompt: "Design the component hierarchy for an assignment manager (Header, FilterBar, AssignmentList, AssignmentCard, GoalSummary).",
        assessmentQuestion: "When should state live in a parent component instead of inside each child card?",
        finalAssignment: {
          title: "Interactive Study Card Library",
          brief: "Create a modular set of course/assignment UI cards driven purely by structured data props with filterable status views.",
          deliverables: ["At least 3 composable components", "Strict prop defaults & empty-state handling", "Clear state-flow diagram or note"],
          complexity: "Foundation",
        },
        legacyLessonHref: "/course/studio",
      },
      {
        id: "react-state-hooks",
        slug: "state-and-hooks",
        title: "State, Effects & Derived Data",
        level: "intermediate",
        estimatedMinutes: 45,
        outcome: "Manage forms, filters, and persistence with useState, useEffect, and useMemo without unnecessary re-renders.",
        summary: "Avoid stale closures, duplicate state bugs, and runaway effects in real interactive dashboards.",
        practicePrompt: "Implement live search, priority filtering, and localStorage persistence for a list of assignments.",
        assessmentQuestion: "Why is derived data (like filtered counts) better computed during render than mirrored inside a separate useState?",
        finalAssignment: {
          title: "Stateful Assignment Tracker App",
          brief: "Build an interactive student tracker supporting adding, editing, filtering, completing, and persisting assignments and deadlines.",
          deliverables: ["CRUD actions without mutating state directly", "Live overdue/completed counters", "Persistent state across reloads"],
          complexity: "Applied",
        },
        legacyLessonHref: "/course/studio",
      },
      {
        id: "react-capstone-app",
        slug: "goal-workspace-capstone",
        title: "Capstone: Student Learning Workspace",
        level: "advanced",
        estimatedMinutes: 65,
        outcome: "Architect a complete multi-view React workspace with accessibility, loading/error states, and modular hooks.",
        summary: "Combine reusable components, custom hooks, responsive layout, and clean error boundaries into a portfolio-ready app.",
        practicePrompt: "Build and document a cohesive Learning Goal & Deadline Workspace ready for your Proof of Work profile.",
        assessmentQuestion: "How do error boundaries and optimistic rollback protect user trust in interactive apps?",
        finalAssignment: {
          title: "Student Assignment & Learning Goal App",
          brief: "Create a complete application that helps students organize their assignments, track deadlines, visualize weekly progress, and manage learning goals.",
          deliverables: ["Clean modular component + custom hook architecture", "Responsive mobile & desktop layouts", "Accessible forms, keyboard support & real edge-case handling"],
          complexity: "Capstone",
        },
        legacyLessonHref: "/course/studio",
        isProject: true,
      },
    ],
  },
  {
    id: "java",
    slug: "java",
    categoryId: "software-development",
    title: "Java",
    subtitle: "Strong typing, OOP architecture, collections & backend engineering",
    description:
      "Build solid computer science fundamentals in Java: classes, interfaces, collections, exception safety, and clean service design.",
    techTag: "Java",
    runtime: "java-preview",
    runtimeNote: "Guided curriculum & AI-reviewed Java exercises (remote JVM execution pending isolated container sandbox).",
    level: "Beginner → Intermediate",
    estimatedHours: 14,
    chapters: [
      {
        id: "java-types-oop",
        slug: "oop-fundamentals",
        title: "Classes, Objects & Encapsulation",
        level: "beginner",
        estimatedMinutes: 40,
        outcome: "Model real-world entities using Java classes, constructors, validation invariants, and encapsulation.",
        summary: "Understand static typing, access modifiers, immutability, and why encapsulating state prevents bugs.",
        exampleCode: {
          language: "java",
          title: "Assignment.java",
          code: `public class Assignment {\n  private final String title;\n  private boolean completed;\n\n  public Assignment(String title) {\n    if (title == null || title.isBlank()) throw new IllegalArgumentException("Title required");\n    this.title = title;\n  }\n\n  public void markComplete() { this.completed = true; }\n  public boolean isCompleted() { return completed; }\n}`,
        },
        practicePrompt: "Model a Course, Chapter, and StudentProgress class with clear validation and zero public mutable fields.",
        assessmentQuestion: "How does encapsulation make refactoring safer in a large backend codebase?",
        finalAssignment: {
          title: "Domain Model for a Study Tracker",
          brief: "Design a clean set of Java classes representing Courses, Assignments, Deadlines, and Progress records with unit-testable behavior.",
          deliverables: ["Validated constructors and immutable IDs", "Clear toString/equals/hashCode contract", "Short walkthrough of design choices"],
          complexity: "Foundation",
        },
        legacyLessonHref: "/course/studio",
      },
      {
        id: "java-collections-streams",
        slug: "collections-and-streams",
        title: "Collections, Generics & Streams",
        level: "intermediate",
        estimatedMinutes: 45,
        outcome: "Choose the right List, Set, or Map and transform data cleanly with Java Streams and Optional.",
        summary: "Write readable, null-safe data pipelines for filtering, grouping, and sorting real application records.",
        practicePrompt: "Group a list of assignments by subject, identify overdue items, and compute completion percentages using Streams.",
        assessmentQuestion: "When should you prefer a HashMap over iterating through an ArrayList?",
        finalAssignment: {
          title: "Deadline Analytics Engine",
          brief: "Build a Java service that ingests student assignment records, groups overdue work by course, and outputs prioritized weekly summaries.",
          deliverables: ["Type-safe generic helper methods", "Null-safe Optional usage", "Summary report covering edge cases (empty list, past dates)"],
          complexity: "Applied",
        },
        legacyLessonHref: "/course/studio",
      },
      {
        id: "java-service-capstone",
        slug: "task-manager-cli-capstone",
        title: "Capstone: Structured Java Task & Study Service",
        level: "advanced",
        estimatedMinutes: 60,
        outcome: "Combine OOP, interfaces, exception handling, and file persistence into a cohesive Java application.",
        summary: "Structure a testable service layer separate from input/output logic so your code stays maintainable.",
        practicePrompt: "Architect a console-based or service-layer Java task organizer with clean error handling and CSV/JSON persistence.",
        assessmentQuestion: "Why should business logic live in a service class instead of inside main()?",
        finalAssignment: {
          title: "Java Assignment & Goal Manager",
          brief: "Build a Java application that stores assignments, tracks completion status, flags upcoming deadlines, and saves/loads progress cleanly.",
          deliverables: ["Interface-backed repository layer", "Structured custom exception handling", "Documentation of edge cases and test scenarios"],
          complexity: "Capstone",
        },
        legacyLessonHref: "/course/studio",
        isProject: true,
      },
    ],
  },
];

export function getCourseCategory(slug: string): CourseCategory | undefined {
  return COURSE_CATEGORIES.find((c) => c.slug === slug);
}

export function getCoursePath(pathId: string): CoursePath | undefined {
  return COURSE_PATHS.find((p) => p.id === pathId || p.slug === pathId);
}

export function getPathsForCategory(categorySlug: string): CoursePath[] {
  const cat = getCourseCategory(categorySlug);
  if (!cat) return [];
  return cat.pathIds
    .map((id) => COURSE_PATHS.find((p) => p.id === id))
    .filter((p): p is CoursePath => Boolean(p));
}
