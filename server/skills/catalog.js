const curriculumIndex = require("../../lib/skills/curriculum-index.json");

const PILLARS = [
  {
    id: "build",
    name: "Build & Engineer",
    tagline: "Software, AI Engineering, Data & Security",
  },
  {
    id: "ai-systems",
    name: "AI Fluency & Systems",
    tagline: "Prompt Engineering & No-Code Automation",
  },
  {
    id: "design",
    name: "Design & Create",
    tagline: "UI/UX, Graphic Design & Video Production",
  },
  {
    id: "growth",
    name: "Grow & Launch",
    tagline: "Digital Marketing, SEO & Entrepreneurship",
  },
];

const CATEGORIES = [
  {
    id: "programming",
    slug: "programming",
    pillarId: "build",
    name: "Programming & Software Development",
    shortName: "Programming",
    tagline: "HTML, CSS, JavaScript, Python & interactive software building.",
    studioName: "Code Studio (Web & Python)",
  },
  {
    id: "artificial-intelligence",
    slug: "artificial-intelligence",
    pillarId: "build",
    name: "Artificial Intelligence & Machine Learning",
    shortName: "AI & ML",
    tagline: "AI fundamentals, ML workflows, generative AI & building with AI APIs.",
    studioName: "AI & ML Lab",
  },
  {
    id: "data-science",
    slug: "data-science",
    pillarId: "build",
    name: "Data Science & Analytics",
    shortName: "Data Science",
    tagline: "Python for data, SQL querying, visualization & analytical judgment.",
    studioName: "Data Notebook Studio",
  },
  {
    id: "cybersecurity",
    slug: "cybersecurity",
    pillarId: "build",
    name: "Cybersecurity",
    shortName: "Cybersecurity",
    tagline: "Security fundamentals, networking, OWASP secure coding & defensive labs.",
    studioName: "Defensive Security Lab",
  },
  {
    id: "ai-productivity",
    slug: "ai-productivity",
    pillarId: "ai-systems",
    name: "AI Productivity & Prompt Engineering",
    shortName: "AI Productivity",
    tagline: "Structured prompting, multimodal workflows, verification & AI literacy.",
    studioName: "Prompt Lab & Evaluator",
  },
  {
    id: "no-code-automation",
    slug: "no-code-automation",
    pillarId: "ai-systems",
    name: "No-Code Development & Automation",
    shortName: "No-Code & Automation",
    tagline: "Workflow automation, webhooks, data routing & AI-assisted digital systems.",
    studioName: "Flow Automation Studio",
  },
  {
    id: "ui-ux-design",
    slug: "ui-ux-design",
    pillarId: "design",
    name: "Web Design & UI/UX",
    shortName: "UI/UX Design",
    tagline: "Interface design, user experience, design systems, accessibility & prototyping.",
    studioName: "UI Component & Token Studio",
  },
  {
    id: "graphic-design",
    slug: "graphic-design",
    pillarId: "design",
    name: "Graphic Design & Digital Creativity",
    shortName: "Graphic Design",
    tagline: "Visual composition, branding, typography, color systems & digital assets.",
    studioName: "Visual Design Canvas",
  },
  {
    id: "video-editing",
    slug: "video-editing",
    pillarId: "design",
    name: "Video Editing & Content Creation",
    shortName: "Video & Content",
    tagline: "Storytelling, pacing, timeline editing, captions & content production workflows.",
    studioName: "Story & Timeline Studio",
  },
  {
    id: "digital-marketing",
    slug: "digital-marketing",
    pillarId: "growth",
    name: "Digital Marketing & SEO",
    shortName: "Marketing & SEO",
    tagline: "Search intent, technical SEO, content strategy, analytics & conversion funnels.",
    studioName: "SEO & Growth Simulator",
  },
  {
    id: "business-entrepreneurship",
    slug: "business-entrepreneurship",
    pillarId: "growth",
    name: "Business & Entrepreneurship",
    shortName: "Business & Startups",
    tagline: "Startup building, product management, unit economics & strategic execution.",
    studioName: "Venture & Strategy Studio",
  },
];

const PATH_SUMMARIES = {
  "web-development": {
    title: "Web Development Foundations: HTML, CSS & JavaScript",
    level: "Beginner to Intermediate",
    estimatedHours: 8,
    runtimeType: "web",
  },
  python: {
    title: "Python Programming Fundamentals",
    level: "Beginner to Intermediate",
    estimatedHours: 8,
    runtimeType: "python",
  },
  "javascript-algorithms": {
    title: "JavaScript Problem Solving & Data Logic",
    level: "Beginner to Intermediate",
    estimatedHours: 6,
    runtimeType: "javascript",
  },
  "sql-foundations": {
    title: "SQL & Relational Data Querying",
    level: "Beginner to Intermediate",
    estimatedHours: 5,
    runtimeType: "sql",
  },
  "ai-ml-engineering": {
    title: "Friendly Intro to How AI Works",
    level: "Beginner Friendly",
    estimatedHours: 1,
    runtimeType: "python",
  },
  "data-analytics-python": {
    title: "Everyday Data Science & Analytics",
    level: "Beginner Friendly",
    estimatedHours: 1,
    runtimeType: "python",
  },
  "defensive-cybersecurity": {
    title: "Friendly Web Safety & Defense Basics",
    level: "Beginner Friendly",
    estimatedHours: 1,
    runtimeType: "web",
  },
  "prompt-engineering-lab": {
    title: "Structured Prompt Engineering & Verification",
    level: "Beginner to Intermediate",
    estimatedHours: 3.5,
    runtimeType: "web",
  },
  "workflow-automation-lab": {
    title: "Visual Workflow & Webhook Automation Lab",
    level: "Beginner to Intermediate",
    estimatedHours: 3.5,
    runtimeType: "web",
  },
  "ui-ux-design-systems": {
    title: "UI/UX Design Systems & Accessibility",
    level: "Beginner to Intermediate",
    estimatedHours: 4,
    runtimeType: "web",
  },
  "graphic-design-svg-studio": {
    title: "SVG Vector Graphics & Brand Poster Canvas",
    level: "Beginner to Intermediate",
    estimatedHours: 3.5,
    runtimeType: "web",
  },
  "video-storyboarding-motion": {
    title: "Interactive Storyboard, Captions & Motion Lab",
    level: "Beginner to Intermediate",
    estimatedHours: 3.5,
    runtimeType: "web",
  },
  "seo-growth-analytics": {
    title: "SEO, SERP Preview & Growth Funnel Studio",
    level: "Beginner to Intermediate",
    estimatedHours: 3.5,
    runtimeType: "web",
  },
  "startup-strategy-economics": {
    title: "Startup Unit Economics & Strategy Modeling",
    level: "Beginner to Intermediate",
    estimatedHours: 3.5,
    runtimeType: "python",
  },
};

function handleSkillsCatalogGet(_req, res) {
  const paths = [];
  for (const [categoryId, pathMap] of Object.entries(curriculumIndex || {})) {
    for (const [pathId, lessonIds] of Object.entries(pathMap || {})) {
      const meta = PATH_SUMMARIES[pathId] || {
        title: pathId,
        level: "Beginner",
        estimatedHours: 2,
        runtimeType: "web",
      };
      paths.push({
        id: pathId,
        slug: pathId,
        categoryId,
        title: meta.title,
        level: meta.level,
        estimatedHours: meta.estimatedHours,
        runtimeType: meta.runtimeType,
        lessonCount: Array.isArray(lessonIds) ? lessonIds.length : 0,
        lessonIds: Array.isArray(lessonIds) ? lessonIds : [],
      });
    }
  }

  return res.status(200).json({
    pillars: PILLARS,
    categories: CATEGORIES,
    paths,
    totalCategories: CATEGORIES.length,
    totalPaths: paths.length,
    totalLessons: paths.reduce((s, p) => s + p.lessonCount, 0),
  });
}

module.exports = {
  handleSkillsCatalogGet,
};
