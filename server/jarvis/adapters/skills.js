/**
 * JARVIS Personal Context Engine — Skills Adapter
 *
 * Connects to Skills Hub progress, projects, studios, and curriculum catalog.
 */

const { userRoot, clipInline } = require("../../workspace/common");
const { serializeProgress } = require("../../skills/progress");
const { serializeSkillProject } = require("../../skills/projects");
const { CATEGORIES, PATH_SUMMARIES, getCatalogOverview } = require("../../skills/catalog");
const curriculumIndex = require("../../../lib/skills/curriculum-index.json");

function findPathInfo(pathId) {
  for (const [categoryId, paths] of Object.entries(curriculumIndex || {})) {
    if (paths && typeof paths === "object" && Array.isArray(paths[pathId])) {
      const catMeta = CATEGORIES.find((c) => c.id === categoryId);
      const summary = PATH_SUMMARIES[pathId] || {};
      return {
        categoryId,
        categoryName: catMeta?.name || categoryId,
        pathId,
        title: summary.title || pathId,
        level: summary.level || "Beginner to Intermediate",
        estimatedHours: summary.estimatedHours || null,
        runtimeType: summary.runtimeType || "web",
        lessons: paths[pathId],
      };
    }
  }
  return null;
}

async function getSkillsProgress(uid) {
  const root = userRoot(uid);
  const [progressSnap, projectsSnap] = await Promise.all([
    root.collection("skillProgress").get().catch(() => ({ docs: [] })),
    root.collection("skillProjects").orderBy("updatedAt", "desc").limit(12).get().catch(() => ({ docs: [] })),
  ]);

  const enrolled = (progressSnap.docs || []).map(serializeProgress).map((p) => {
    const info = findPathInfo(p.pathId);
    const totalLessons = info?.lessons?.length || 0;
    const completedSet = new Set(p.completedLessonIds || []);
    const nextLessonId = info?.lessons?.find((lid) => !completedSet.has(lid)) || null;
    return {
      pathId: p.pathId,
      categoryId: p.categoryId || info?.categoryId || "programming",
      title: info?.title || p.pathId,
      completedLessons: p.completedLessonIds.length,
      totalLessons,
      progressPct: totalLessons > 0 ? Math.round((p.completedLessonIds.length / totalLessons) * 100) : 0,
      currentLessonId: p.currentLessonId,
      nextLessonId,
      xp: p.xp,
      streakDays: p.streakDays,
      lastPracticedDate: p.lastPracticedDate,
      updatedAt: p.updatedAt,
      href: `/skills/${p.categoryId || info?.categoryId || "programming"}/${p.pathId}`,
      nextLessonHref: nextLessonId
        ? `/skills/${p.categoryId || info?.categoryId || "programming"}/${p.pathId}/${nextLessonId}`
        : null,
    };
  });

  enrolled.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));

  const projects = (projectsSnap.docs || [])
    .map((d) => serializeSkillProject(d))
    .filter((p) => p.status !== "archived")
    .map((p) => ({
      id: p.id,
      title: p.title,
      categoryId: p.categoryId,
      pathId: p.pathId,
      runtimeType: p.runtimeType,
      status: p.status,
      updatedAt: p.updatedAt,
      href: `/skills/studio?projectId=${encodeURIComponent(p.id)}`,
    }));

  const totalCompletedLessons = enrolled.reduce((s, e) => s + e.completedLessons, 0);
  const totalXp = enrolled.reduce((s, e) => s + e.xp, 0);

  return {
    enrolled,
    projects,
    totalCompletedLessons,
    totalXp,
    sources: [{ module: "skills", label: "Skills Hub", href: "/skills" }],
  };
}

function searchSkills(queryText) {
  const q = clipInline(queryText || "", 120).toLowerCase();
  const catalog = getCatalogOverview();
  const matches = [];

  for (const [categoryId, paths] of Object.entries(curriculumIndex || {})) {
    const catMeta = CATEGORIES.find((c) => c.id === categoryId);
    for (const [pathId, lessons] of Object.entries(paths || {})) {
      const summary = PATH_SUMMARIES[pathId] || {};
      const title = summary.title || pathId;
      const haystack = `${categoryId} ${catMeta?.name || ""} ${catMeta?.tagline || ""} ${pathId} ${title} ${(lessons || []).join(" ")}`.toLowerCase();
      if (!q || haystack.includes(q) || q.split(/\s+/).some((t) => t.length >= 2 && haystack.includes(t))) {
        matches.push({
          categoryId,
          categoryName: catMeta?.name || categoryId,
          pathId,
          title,
          level: summary.level || "Beginner",
          lessonCount: Array.isArray(lessons) ? lessons.length : 0,
          lessons: Array.isArray(lessons) ? lessons.slice(0, 8) : [],
          href: `/skills/${categoryId}/${pathId}`,
        });
      }
    }
  }

  return {
    matches: matches.slice(0, 12),
    categoriesCount: catalog.categories?.length || CATEGORIES.length,
  };
}

async function recommendNextSkillLesson(uid) {
  const progress = await getSkillsProgress(uid);
  const withNext = progress.enrolled.find((e) => e.nextLessonId);
  if (withNext) {
    return {
      recommendation: {
        type: "continue_path",
        pathId: withNext.pathId,
        title: withNext.title,
        nextLessonId: withNext.nextLessonId,
        completedLessons: withNext.completedLessons,
        totalLessons: withNext.totalLessons,
        reason: `You have completed ${withNext.completedLessons} of ${withNext.totalLessons} lessons in ${withNext.title}.`,
        href: withNext.nextLessonHref || withNext.href,
      },
    };
  }

  // Recommend an entry path if user hasn't started or finished everything
  const fallbackInfo = findPathInfo("python") || findPathInfo("web-development");
  if (!fallbackInfo) {
    return { recommendation: null };
  }
  const firstLesson = fallbackInfo.lessons?.[0] || "";
  return {
    recommendation: {
      type: "start_path",
      pathId: fallbackInfo.pathId,
      title: fallbackInfo.title,
      nextLessonId: firstLesson,
      reason: "You haven't started a Skills path yet. This interactive track is a practical starting point.",
      href: firstLesson
        ? `/skills/${fallbackInfo.categoryId}/${fallbackInfo.pathId}/${firstLesson}`
        : `/skills/${fallbackInfo.categoryId}/${fallbackInfo.pathId}`,
    },
  };
}

module.exports = {
  getSkillsProgress,
  searchSkills,
  recommendNextSkillLesson,
  findPathInfo,
};
