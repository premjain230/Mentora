import type {
  SkillCategory,
  SkillCategorySlug,
  SkillLesson,
  SkillPath,
  SkillPillar,
} from "./types";
import { WEB_DEVELOPMENT_PATH } from "./paths/web-development";
import { PYTHON_PATH } from "./paths/python";
import { JAVASCRIPT_ALGORITHMS_PATH } from "./paths/javascript-algorithms";
import { SQL_FOUNDATIONS_PATH } from "./paths/sql-foundations";
import {
  AI_ML_PATH,
  DATA_SCIENCE_PATH,
  CYBERSECURITY_PATH,
} from "./paths/build-tracks";
import {
  AI_PRODUCTIVITY_PATH,
  NO_CODE_AUTOMATION_PATH,
} from "./paths/ai-automation-tracks";
import {
  UI_UX_PATH,
  GRAPHIC_DESIGN_PATH,
  VIDEO_EDITING_PATH,
} from "./paths/design-tracks";
import {
  DIGITAL_MARKETING_PATH,
  BUSINESS_ENTREPRENEURSHIP_PATH,
} from "./paths/growth-tracks";

export const SKILL_PILLARS: SkillPillar[] = [
  {
    id: "build",
    name: "Build & Engineer",
    tagline: "Software, AI Engineering, Data & Security",
    description:
      "Write real code, analyze datasets, engineer AI systems, and practice defensive security inside interactive browser labs.",
  },
  {
    id: "ai-systems",
    name: "AI Fluency & Systems",
    tagline: "Prompt Engineering & No-Code Automation",
    description:
      "Design reliable AI workflows, structured prompts, and automated digital systems without boilerplate friction.",
  },
  {
    id: "design",
    name: "Design & Create",
    tagline: "UI/UX, Graphic Design & Video Production",
    description:
      "Develop visual hierarchy, accessible interfaces, brand graphics, and engaging storytelling workflows.",
  },
  {
    id: "growth",
    name: "Grow & Launch",
    tagline: "Digital Marketing, SEO & Entrepreneurship",
    description:
      "Combine search strategy, growth analytics, product thinking, and venture economics to launch real projects.",
  },
];

export const SKILL_CATEGORIES: SkillCategory[] = [
  {
    id: "programming",
    slug: "programming",
    pillarId: "build",
    name: "Programming & Software Development",
    shortName: "Programming",
    tagline: "HTML, CSS, JavaScript, Python & interactive software building.",
    description:
      "Learn programming by writing, running, and debugging real code in your browser. Start with Web Development or Python Fundamentals inside Code Studio with live previews and an AI Socratic mentor.",
    overviewParagraphs: [
      "Software development is learned through iteration—writing small programs, observing output or DOM behavior, reading errors, and refining logic. Reading passive syntax articles or answering multiple-choice questions rarely builds debugging fluency.",
      "Learning Allied Code Studio combines a multi-file code editor, instant HTML/CSS/JS live preview, a genuine browser Python WebAssembly runtime, automated lesson checks, and a context-aware AI coding mentor that guides you toward understanding rather than copy-pasting.",
    ],
    status: "live",
    studioName: "Code Studio (Web, JS, Python & SQL)",
    runtimeSummary: "Live HTML/CSS/JS preview + JS Sandbox + Pyodide Python 3 & SQLite SQL",
    coreSkills: [
      "Semantic HTML5 & Accessibility",
      "Modern CSS Flexbox & Grid",
      "JavaScript DOM & Event State",
      "Python Fundamentals & Data Structures",
      "Debugging & Algorithmic Thinking",
    ],
    targetRoles: [
      "Frontend Developer",
      "Python Programmer",
      "Full-Stack Builder",
      "Technical Problem Solver",
    ],
    relatedCategories: ["artificial-intelligence", "data-science", "ui-ux-design"],
    studyCrossLinks: [
      { label: "AP Computer Science & US Tracks", path: "/curriculum/us/us_ap" },
      { label: "UK GCSE & A-Level Computing Foundations", path: "/curriculum/gb/gb_gcse" },
    ],
    faqs: [
      {
        q: "Can I run real Python and JavaScript without installing anything?",
        a: "Yes. HTML, CSS, and JavaScript render in an isolated browser sandbox, and Python executes in a real WebAssembly CPython interpreter directly in your browser.",
      },
      {
        q: "Are compiled languages like C++ and Java supported?",
        a: "HTML, CSS, JavaScript, and Python are live today. Remote sandboxed execution for compiled languages such as C++, Java, and Go is planned once isolated microVM infrastructure is enabled.",
      },
    ],
    updatedAt: "2026-12-03",
  },
  {
    id: "artificial-intelligence",
    slug: "artificial-intelligence",
    pillarId: "build",
    name: "Artificial Intelligence & Machine Learning",
    shortName: "AI & ML",
    tagline: "AI fundamentals, ML workflows, generative AI & building with AI APIs.",
    description:
      "Understand how machine learning models, embeddings, and generative AI applications work under the hood, and learn to build reliable AI-powered software.",
    overviewParagraphs: [
      "Modern AI engineering blends Python data fundamentals, evaluation discipline, and API orchestration. Understanding tokenization, retrieval grounding, structured JSON outputs, and error handling separates production builders from casual users.",
      "Practice tokenization, embedding cosine similarity search, linear regression error scoring, and RAG retrieval grounding directly in the interactive Python AI & ML Lab.",
    ],
    status: "live",
    studioName: "AI & ML Lab",
    runtimeSummary: "Interactive Python AI/ML Runtime + Embedding & RAG Exercises",
    coreSkills: [
      "Machine Learning Concepts",
      "Generative AI & LLM APIs",
      "Structured Outputs & Tool Calling",
      "Retrieval-Augmented Generation (RAG)",
      "Model Evaluation & Guardrails",
    ],
    targetRoles: [
      "AI Application Engineer",
      "ML Practitioner",
      "Technical Product Builder",
    ],
    relatedCategories: ["programming", "data-science", "ai-productivity"],
    studyCrossLinks: [
      { label: "Mathematics & Statistics Foundations", path: "/curriculum" },
    ],
    faqs: [
      {
        q: "What should I learn first before AI & Machine Learning?",
        a: "Start with Python Programming Fundamentals in our live Programming track—variables, functions, lists, and dictionaries are essential for working with AI data and APIs.",
      },
    ],
    updatedAt: "2026-12-03",
  },
  {
    id: "data-science",
    slug: "data-science",
    pillarId: "build",
    name: "Data Science & Analytics",
    shortName: "Data Science",
    tagline: "Python for data, SQL querying, visualization & analytical judgment.",
    description:
      "Turn raw tables and CSV datasets into clear answers using SQL, Python data manipulation, interactive charts, and critical data validation.",
    overviewParagraphs: [
      "Employers increasingly look for analysts who can query real datasets cleanly in SQL, clean messy records in Python, visualize distributions honestly, and catch subtle biases or faulty assumptions.",
      "Clean raw CSV datasets, group segment revenue metrics, join relational tables cleanly, and compute summary statistics and outlier detection directly inside the browser Python Data Analytics Lab.",
    ],
    status: "live",
    studioName: "Data Notebook & SQL Studio",
    runtimeSummary: "Live Browser SQLite SQL Engine + Python Data Cleaning & Outlier Auditing",
    coreSkills: [
      "SQL Queries, Joins & Aggregations",
      "Python Data Cleaning",
      "Exploratory Data Analysis",
      "Charting & Visual Storytelling",
      "Data Quality & Bias Auditing",
    ],
    targetRoles: [
      "Data Analyst",
      "Business Intelligence Specialist",
      "Analytics Engineer",
    ],
    relatedCategories: ["programming", "artificial-intelligence", "digital-marketing"],
    studyCrossLinks: [
      { label: "Statistics & Quantitative Tracks", path: "/curriculum" },
    ],
    faqs: [
      {
        q: "Should I learn Python or SQL first for Data Science?",
        a: "Both are essential, and starting with our live Python Fundamentals path now will make Pandas and data pipelines much easier when Data Notebook Studio launches.",
      },
    ],
    updatedAt: "2026-12-03",
  },
  {
    id: "cybersecurity",
    slug: "cybersecurity",
    pillarId: "build",
    name: "Cybersecurity",
    shortName: "Cybersecurity",
    tagline: "Security fundamentals, networking, OWASP secure coding & defensive labs.",
    description:
      "Build practical defensive security judgment by inspecting protocols, spotting authentication and injection flaws, and patching vulnerable code safely.",
    overviewParagraphs: [
      "Great security engineers understand how web applications, HTTP headers, authentication tokens, and databases behave under real requests. Learning defensively—by fixing vulnerable code and verifying automated security checks—builds durable engineering habits.",
      "Practice defensive OWASP security in isolated browser sandboxes: patch DOM XSS sinks, validate URL protocols safely, enforce password policy hygiene, and detect brute-force auth anomalies.",
    ],
    status: "live",
    studioName: "Defensive Security Lab",
    runtimeSummary: "Interactive OWASP XSS, URL Allowlist, Password & SOC Log Labs",
    coreSkills: [
      "Web Security & OWASP Top 10",
      "Input Validation & XSS/SQLi Defense",
      "Networking & HTTP Fundamentals",
      "Authentication & Session Hygiene",
      "Log Triage & Incident Reasoning",
    ],
    targetRoles: [
      "Application Security Engineer",
      "SOC / Defensive Analyst",
      "Security-Minded Developer",
    ],
    relatedCategories: ["programming", "no-code-automation", "artificial-intelligence"],
    studyCrossLinks: [
      { label: "Computer Science Foundations", path: "/curriculum" },
    ],
    faqs: [
      {
        q: "Are Learning Allied security labs ethical and safe?",
        a: "Yes. Every lab is strictly defensive and isolated—teaching secure coding, vulnerability remediation, and defensive analysis without exposing public networks.",
      },
    ],
    updatedAt: "2026-12-03",
  },
  {
    id: "ai-productivity",
    slug: "ai-productivity",
    pillarId: "ai-systems",
    name: "AI Productivity & Prompt Engineering",
    shortName: "AI Productivity",
    tagline: "Structured prompting, multimodal workflows, verification & AI literacy.",
    description:
      "Master systematic prompting, output verification, structured JSON extraction, and research/planning workflows to work smarter with modern AI models.",
    overviewParagraphs: [
      "Effective AI fluency goes far beyond typing casual chat requests. Designing clear system instructions, providing grounding context, checking citations, and catching model hallucinations are foundational skills across every career.",
      "Build structured Role/Context/Constraint prompt compilers, validate strict AI JSON schemas, test few-shot classifiers, and audit numeric claims against source citations inside the live Prompt Evaluator Lab.",
    ],
    status: "live",
    studioName: "Prompt Lab & Evaluator",
    runtimeSummary: "Interactive Prompt Compiler, JSON Schema Validator & Citation Auditor",
    coreSkills: [
      "Context & Role Framing",
      "Few-Shot & Structured JSON Prompting",
      "Fact-Checking & Hallucination Audits",
      "Research & Document Synthesis Workflows",
      "AI Ethics & Privacy Judgment",
    ],
    targetRoles: [
      "AI Operations Specialist",
      "Knowledge Worker & Researcher",
      "Product & Content Strategist",
    ],
    relatedCategories: ["artificial-intelligence", "no-code-automation", "business-entrepreneurship"],
    studyCrossLinks: [
      { label: "How Our Socratic AI Works", path: "/curriculum" },
    ],
    faqs: [
      {
        q: "Do I need to know how to code for AI Productivity & Prompt Engineering?",
        a: "No! This category is designed for learners, creators, analysts, and professionals from any background.",
      },
    ],
    updatedAt: "2026-12-03",
  },
  {
    id: "no-code-automation",
    slug: "no-code-automation",
    pillarId: "ai-systems",
    name: "No-Code Development & Automation",
    shortName: "No-Code & Automation",
    tagline: "Workflow automation, webhooks, data routing & AI-assisted digital systems.",
    description:
      "Connect triggers, conditional branches, APIs, and AI transformations into reliable visual workflows that eliminate repetitive manual tasks.",
    overviewParagraphs: [
      "Automation thinking teaches the same core logic as software engineering—inputs, branching conditions, transformations, error retries, and API payloads—in a visual node-based environment.",
      "Build live webhook payload mappers, conditional lead routers, dead-letter error guardrails, and multi-step digest pipelines inside the interactive Flow Automation Studio.",
    ],
    status: "live",
    studioName: "Flow Automation Studio",
    runtimeSummary: "Interactive Webhook Mapper, Branch Router & Batch Pipeline Sandbox",
    coreSkills: [
      "Event Triggers & Webhooks",
      "JSON Data Mapping & Filtering",
      "Conditional Branching & Error Handling",
      "AI Step Orchestration",
      "Internal Tools & Productivity Systems",
    ],
    targetRoles: [
      "Automation Builder",
      "Operations Specialist",
      "Solo Founder / Indie Maker",
    ],
    relatedCategories: ["ai-productivity", "programming", "business-entrepreneurship"],
    studyCrossLinks: [],
    faqs: [
      {
        q: "How does learning JavaScript or Python help with No-Code Automation?",
        a: "Understanding JSON objects, conditions, and basic scripting unlocks custom data transformations inside every major automation tool.",
      },
    ],
    updatedAt: "2026-12-03",
  },
  {
    id: "ui-ux-design",
    slug: "ui-ux-design",
    pillarId: "design",
    name: "Web Design & UI/UX",
    shortName: "UI/UX Design",
    tagline: "Interface design, user experience, design systems, accessibility & prototyping.",
    description:
      "Design clear, accessible digital interfaces with disciplined typography, color contrast, spacing tokens, and responsive layout patterns.",
    overviewParagraphs: [
      "Strong UI/UX bridges human psychology with layout engineering. Knowing why visual hierarchy, keyboard focus states, WCAG contrast ratios, and consistent design tokens work makes both designers and frontend developers dramatically better.",
      "Practice spacing tokens, WCAG color contrast auditing, responsive plan comparison grids, and keyboard-accessible drawer patterns directly inside the live UI Component Studio.",
    ],
    status: "live",
    studioName: "UI Component & Token Studio",
    runtimeSummary: "Live Design Token, WCAG Contrast & Accessible Interaction Workbench",
    coreSkills: [
      "Visual Hierarchy & Spacing Systems",
      "Color Theory & WCAG Accessibility",
      "Component States & Design Tokens",
      "Information Architecture & Flows",
      "Responsive Layout Prototyping",
    ],
    targetRoles: [
      "UI/UX Designer",
      "Product Designer",
      "Design Engineer",
    ],
    relatedCategories: ["programming", "graphic-design", "digital-marketing"],
    studyCrossLinks: [],
    faqs: [
      {
        q: "Can I start learning UI layout interactively right now?",
        a: "Yes! Module 2 of our live Web Development track teaches CSS Box Model, typography rhythm, Flexbox, and Grid interactively in Code Studio.",
      },
    ],
    updatedAt: "2026-12-03",
  },
  {
    id: "graphic-design",
    slug: "graphic-design",
    pillarId: "design",
    name: "Graphic Design & Digital Creativity",
    shortName: "Graphic Design",
    tagline: "Visual composition, branding, typography, color systems & digital assets.",
    description:
      "Master layout balance, typography pairing, brand identity systems, and multi-layer digital asset creation.",
    overviewParagraphs: [
      "Compelling visual communication relies on timeless principles—contrast, alignment, negative space, typographic scale, and cohesive color palettes—regardless of which tool you open.",
      "Create sharp vector SVG badges, harmonious brand color boards, layered typographic posters, and live interactive SVG color-theme customizers directly inside the Visual Design Canvas.",
    ],
    status: "live",
    studioName: "Visual Design Canvas",
    runtimeSummary: "Interactive Browser SVG Vector, Color Board & Poster Studio",
    coreSkills: [
      "Composition & Grid Alignment",
      "Brand Identity & Color Systems",
      "Editorial & Display Typography",
      "Social & Product Asset Design",
      "Vector & Export Workflows",
    ],
    targetRoles: [
      "Brand & Visual Designer",
      "Creative Content Designer",
      "Marketing Designer",
    ],
    relatedCategories: ["ui-ux-design", "video-editing", "digital-marketing"],
    studyCrossLinks: [],
    faqs: [
      {
        q: "What will the Graphic Design studio include?",
        a: "Layer management, shape and text styling, alignment guides, brand palette kits, and clean PNG/SVG export directly from the browser.",
      },
    ],
    updatedAt: "2026-12-03",
  },
  {
    id: "video-editing",
    slug: "video-editing",
    pillarId: "design",
    name: "Video Editing & Content Creation",
    shortName: "Video & Content",
    tagline: "Storytelling, pacing, timeline editing, captions & content production workflows.",
    description:
      "Learn visual storytelling, tight pacing, audio clarity, caption design, and structured production workflows for modern creators.",
    overviewParagraphs: [
      "Great video editing starts before cutting frames—it relies on hooks, narrative pacing, visual rhythm, readable captions, and repeatable production checklists.",
      "Sequence multi-clip storyboard players, synchronize timecode caption tracks, animate keyframe lower-thirds, and measure edit pacing inside the interactive Story & Timeline Studio.",
    ],
    status: "live",
    studioName: "Story & Timeline Studio",
    runtimeSummary: "Interactive Storyboard Player, Synced Captions & Keyframe Motion Lab",
    coreSkills: [
      "Hook & Narrative Pacing",
      "Timeline Cuts & Transitions",
      "Audio Balance & Caption Readability",
      "Motion & Callout Framing",
      "Creator Production Workflows",
    ],
    targetRoles: [
      "Video Editor",
      "Technical & Educational Creator",
      "Social Video Producer",
    ],
    relatedCategories: ["graphic-design", "digital-marketing", "ai-productivity"],
    studyCrossLinks: [],
    faqs: [
      {
        q: "Can video editing run cleanly in a browser?",
        a: "Yes for short-form clips, storyboards, captions, and canvas previews using WebAssembly in isolated Web Workers, with clip limits to keep tabs fast.",
      },
    ],
    updatedAt: "2026-12-03",
  },
  {
    id: "digital-marketing",
    slug: "digital-marketing",
    pillarId: "growth",
    name: "Digital Marketing & SEO",
    shortName: "Marketing & SEO",
    tagline: "Search intent, technical SEO, content strategy, analytics & conversion funnels.",
    description:
      "Learn how organic search, structured content, conversion copywriting, and funnel metrics combine to drive sustainable product growth.",
    overviewParagraphs: [
      "Modern digital marketing is an analytical craft: mapping user search intent, structuring clean HTML/metadata, diagnosing funnel drop-offs, and writing clear, trustworthy messaging.",
      "Audit Google SERP title/meta snippet lengths, repair semantic HTML SEO defects, build clean UTM attribution links, and diagnose funnel drop-offs inside the live SEO & Growth Simulator.",
    ],
    status: "live",
    studioName: "SEO & Growth Simulator",
    runtimeSummary: "Live SERP Snippet Audit, Semantic SEO, UTM & Funnel Simulator",
    coreSkills: [
      "Search Intent & Keyword Architecture",
      "On-Page & Technical HTML SEO",
      "Content Strategy & Editorial Systems",
      "Analytics, Attribution & Funnels",
      "Conversion Copywriting",
    ],
    targetRoles: [
      "SEO Strategist",
      "Growth Marketer",
      "Content Lead",
    ],
    relatedCategories: ["business-entrepreneurship", "ui-ux-design", "data-science"],
    studyCrossLinks: [],
    faqs: [
      {
        q: "Why does HTML knowledge matter for SEO?",
        a: "Semantic headings, clean links, structured metadata, and fast page structure directly determine how search engines crawl and understand your pages.",
      },
    ],
    updatedAt: "2026-12-03",
  },
  {
    id: "business-entrepreneurship",
    slug: "business-entrepreneurship",
    pillarId: "growth",
    name: "Business & Entrepreneurship",
    shortName: "Business & Startups",
    tagline: "Startup building, product management, unit economics & strategic execution.",
    description:
      "Validate real customer problems, model startup unit economics, define product roadmaps, and turn ideas into structured execution plans.",
    overviewParagraphs: [
      "Building a sustainable business requires structured hypothesis testing—understanding customer pain, pricing, retention, CAC/LTV economics, and disciplined prioritization.",
      "Model SaaS CAC/LTV unit economics, simulate break-even pricing margins, forecast startup cash runway, and project cohort retention directly inside the interactive Venture & Strategy Studio.",
    ],
    status: "live",
    studioName: "Venture & Strategy Studio",
    runtimeSummary: "Interactive Python Unit Economics, Pricing & Runway Modeling",
    coreSkills: [
      "Problem Discovery & Idea Validation",
      "Unit Economics & Financial Literacy",
      "Product Management & Prioritization",
      "Go-To-Market Positioning",
      "Operational Roadmapping",
    ],
    targetRoles: [
      "Founder & Indie Builder",
      "Product Manager",
      "Business Strategist",
    ],
    relatedCategories: ["digital-marketing", "ai-productivity", "no-code-automation"],
    studyCrossLinks: [],
    faqs: [
      {
        q: "Can I use Learning Allied's Planning and Research workspaces for business projects today?",
        a: "Yes! Signed-in users can already create strategic roadmaps, competitor research projects, and execution task plans inside the main Learning Allied workspace.",
      },
    ],
    updatedAt: "2026-12-03",
  },
];

export const SKILL_PATHS: SkillPath[] = [
  WEB_DEVELOPMENT_PATH,
  PYTHON_PATH,
  JAVASCRIPT_ALGORITHMS_PATH,
  SQL_FOUNDATIONS_PATH,
  AI_ML_PATH,
  DATA_SCIENCE_PATH,
  CYBERSECURITY_PATH,
  AI_PRODUCTIVITY_PATH,
  NO_CODE_AUTOMATION_PATH,
  UI_UX_PATH,
  GRAPHIC_DESIGN_PATH,
  VIDEO_EDITING_PATH,
  DIGITAL_MARKETING_PATH,
  BUSINESS_ENTREPRENEURSHIP_PATH,
];

export function getAllPillars(): SkillPillar[] {
  return SKILL_PILLARS;
}

export function getAllCategories(): SkillCategory[] {
  return SKILL_CATEGORIES;
}

export function getCategoriesByPillar(pillarId: string): SkillCategory[] {
  return SKILL_CATEGORIES.filter((c) => c.pillarId === pillarId);
}

export function findSkillCategory(slug: string): SkillCategory | undefined {
  const clean = String(slug || "").trim().toLowerCase();
  return SKILL_CATEGORIES.find((c) => c.slug === clean);
}

export function getPathsForCategory(categorySlug: string): SkillPath[] {
  const clean = String(categorySlug || "").trim().toLowerCase();
  return SKILL_PATHS.filter((p) => p.categoryId === clean);
}

export function findSkillPath(
  categorySlug: string,
  pathSlug: string
): { category: SkillCategory; path: SkillPath } | null {
  const category = findSkillCategory(categorySlug);
  if (!category) return null;
  const cleanPath = String(pathSlug || "").trim().toLowerCase();
  const path = SKILL_PATHS.find(
    (p) => p.categoryId === category.id && p.slug === cleanPath
  );
  if (!path) return null;
  return { category, path };
}

export function findSkillLesson(
  categorySlug: string,
  pathSlug: string,
  lessonSlug: string
): { category: SkillCategory; path: SkillPath; lesson: SkillLesson; index: number } | null {
  const found = findSkillPath(categorySlug, pathSlug);
  if (!found) return null;
  const cleanLesson = String(lessonSlug || "").trim().toLowerCase();
  const index = found.path.lessons.findIndex((l) => l.slug === cleanLesson);
  if (index === -1) return null;
  return { ...found, lesson: found.path.lessons[index], index };
}

/**
 * Thin-content SEO quality gates: only pages with substantive educational content are indexed.
 */
export function isSkillCategoryIndexable(category: SkillCategory): boolean {
  return Boolean(
    category.description.length >= 80 &&
      category.overviewParagraphs.length >= 2 &&
      category.coreSkills.length >= 3
  );
}

export function isSkillPathIndexable(path: SkillPath): boolean {
  return Boolean(
    path.isLive &&
      path.lessons.length >= 3 &&
      path.objectives.length >= 2
  );
}

export function isSkillLessonIndexable(lesson: SkillLesson): boolean {
  return Boolean(
    lesson.explanationBlocks.length >= 1 &&
      lesson.starterFiles.length >= 1 &&
      lesson.challengePrompt.length >= 20
  );
}
