/**
 * Authoritative Server-Side Course Catalog Metadata
 *
 * Used by server/workspace/course-progress.js so the server NEVER trusts
 * client-supplied chapter lists, completion counts, or certificate eligibility.
 */

const COURSE_CATALOG_META = Object.freeze({
  python: {
    id: "python",
    title: "Python",
    categoryId: "software-development",
    categoryName: "Software Development",
    chapterIds: [
      "py-variables-types",
      "py-strings-formatting",
      "py-conditions",
      "py-for-loops",
      "py-while-loops",
      "py-functions",
      "py-lists",
      "py-dictionaries",
      "py-capstone-analyzer",
    ],
    beginnerChapterIds: [
      "py-variables-types",
      "py-strings-formatting",
      "py-conditions",
    ],
    chapterTitles: {
      "py-variables-types": "Variables & Types",
      "py-strings-formatting": "Strings & Formatting",
      "py-conditions": "Conditions & Logic",
      "py-for-loops": "For Loops",
      "py-while-loops": "While Loops",
      "py-functions": "Functions",
      "py-lists": "Lists",
      "py-dictionaries": "Dictionaries",
      "py-capstone-analyzer": "Capstone: Python Data Analyzer",
    },
    capstoneChapterIds: ["py-capstone-analyzer"],
  },
  "artificial-intelligence": {
    id: "artificial-intelligence",
    title: "Artificial Intelligence",
    categoryId: "software-development",
    categoryName: "Software Development",
    chapterIds: ["ai-tokens", "ai-cosine", "ai-regression", "ai-rag"],
    beginnerChapterIds: ["ai-tokens"],
    chapterTitles: {
      "ai-tokens": "Tokenization Fundamentals",
      "ai-cosine": "Embeddings & Cosine Similarity",
      "ai-regression": "Linear Regression & Error Scoring",
      "ai-rag": "RAG Retrieval Grounding",
    },
    capstoneChapterIds: ["ai-rag"],
  },
  html: {
    id: "html",
    title: "HTML",
    categoryId: "software-development",
    categoryName: "Software Development",
    chapterIds: [
      "web-html-structure",
      "web-links-lists",
      "web-forms-accessibility",
      "html-assignment-tracker-capstone",
    ],
    beginnerChapterIds: ["web-html-structure", "web-links-lists"],
    chapterTitles: {
      "web-html-structure": "HTML Document Structure",
      "web-links-lists": "Links & Lists",
      "web-forms-accessibility": "Forms & Accessibility",
      "html-assignment-tracker-capstone": "Accessible Multi-Section App Structure",
    },
    capstoneChapterIds: ["html-assignment-tracker-capstone"],
  },
  css: {
    id: "css",
    title: "CSS",
    categoryId: "software-development",
    categoryName: "Software Development",
    chapterIds: [
      "web-box-model",
      "web-flexbox-layout",
      "web-responsive-grid",
      "css-responsive-system-capstone",
    ],
    beginnerChapterIds: ["web-box-model"],
    chapterTitles: {
      "web-box-model": "CSS Box Model",
      "web-flexbox-layout": "Flexbox Layout",
      "web-responsive-grid": "Responsive Grid",
      "css-responsive-system-capstone": "Design Tokens & Light/Dark Responsive UI",
    },
    capstoneChapterIds: ["css-responsive-system-capstone"],
  },
  javascript: {
    id: "javascript",
    title: "JavaScript",
    categoryId: "software-development",
    categoryName: "Software Development",
    chapterIds: [
      "js-functions-scope",
      "js-arrays-map-filter",
      "js-objects-destructuring",
      "js-defensive-edge-cases",
      "js-reduce-summaries",
      "js-capstone-task-engine",
    ],
    beginnerChapterIds: ["js-functions-scope"],
    chapterTitles: {
      "js-functions-scope": "Functions & Scope",
      "js-arrays-map-filter": "Arrays: map & filter",
      "js-objects-destructuring": "Objects & Destructuring",
      "js-defensive-edge-cases": "Defensive Edge Cases",
      "js-reduce-summaries": "Reduce & Summaries",
      "js-capstone-task-engine": "Capstone: Task Engine",
    },
    capstoneChapterIds: ["js-capstone-task-engine"],
  },
  react: {
    id: "react",
    title: "React",
    categoryId: "software-development",
    categoryName: "Software Development",
    chapterIds: [
      "react-components-props",
      "react-state-hooks",
      "react-capstone-app",
    ],
    beginnerChapterIds: ["react-components-props"],
    chapterTitles: {
      "react-components-props": "Component Thinking & Data Flow",
      "react-state-hooks": "State, Effects & Derived Data",
      "react-capstone-app": "Capstone: Student Learning Workspace",
    },
    capstoneChapterIds: ["react-capstone-app"],
  },
  java: {
    id: "java",
    title: "Java",
    categoryId: "software-development",
    categoryName: "Software Development",
    chapterIds: [
      "java-types-oop",
      "java-collections-streams",
      "java-service-capstone",
    ],
    beginnerChapterIds: ["java-types-oop"],
    chapterTitles: {
      "java-types-oop": "Classes, Objects & Encapsulation",
      "java-collections-streams": "Collections, Generics & Streams",
      "java-service-capstone": "Capstone: Structured Java Task & Study Service",
    },
    capstoneChapterIds: ["java-service-capstone"],
  },
});

function getCourseMeta(courseId) {
  const key = String(courseId || "").trim().toLowerCase();
  return COURSE_CATALOG_META[key] || null;
}

function listCourseMeta() {
  return Object.values(COURSE_CATALOG_META);
}

/**
 * Server-authoritative completion & certificate eligibility calculator.
 * - Skipped chapters are NEVER counted as completed or mastered.
 * - Eligible when every chapter is either completed OR explicitly skipped,
 *   AND at least 1 chapter was genuinely completed on the platform.
 */
function computeCourseStanding(meta, record = {}) {
  const validIds = new Set(meta.chapterIds);
  const completedChapterIds = Array.from(
    new Set((Array.isArray(record.completedChapterIds) ? record.completedChapterIds : []).filter((id) => validIds.has(id)))
  );
  const completedSet = new Set(completedChapterIds);
  const skippedChapterIds = Array.from(
    new Set(
      (Array.isArray(record.skippedChapterIds) ? record.skippedChapterIds : []).filter(
        (id) => validIds.has(id) && !completedSet.has(id)
      )
    )
  );
  const totalChapters = meta.chapterIds.length;
  const completedCount = completedChapterIds.length;
  const skippedCount = skippedChapterIds.length;
  const accountedCount = completedCount + skippedCount;
  const masteryPct = totalChapters > 0 ? Math.round((completedCount / totalChapters) * 100) : 0;
  const isCompleted = accountedCount >= totalChapters && completedCount > 0;
  const certificateEligible = isCompleted;

  return {
    totalChapters,
    completedChapterIds,
    skippedChapterIds,
    completedCount,
    skippedCount,
    masteryPct,
    status: isCompleted ? "completed" : accountedCount > 0 ? "in_progress" : "not_started",
    certificateEligible,
  };
}

module.exports = {
  COURSE_CATALOG_META,
  getCourseMeta,
  listCourseMeta,
  computeCourseStanding,
};
