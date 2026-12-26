import { MetadataRoute } from "next";
import { headers } from "next/headers";
import { SITE_URL, STUDY_SITE_URL } from "@/lib/seo";
import { getRequestHostFromHeaders, isStudyHost } from "@/lib/workspace/host";
import {
  getAllTracks,
  getIndexableCountryCodes,
  isSubjectIndexable,
  isTrackIndexable,
} from "@/lib/learning/curriculum/catalog-utils";
import {
  getAllCategories,
  SKILL_PATHS,
  isSkillCategoryIndexable,
  isSkillLessonIndexable,
  isSkillPathIndexable,
} from "@/lib/skills/catalog";

export const dynamic = "force-dynamic";

type Freq = "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";

export default function sitemap(): MetadataRoute.Sitemap {
  let host = "";
  try {
    host = getRequestHostFromHeaders(headers());
  } catch {}
  const study = isStudyHost(host);
  const now = new Date("2026-12-26");

  if (study) {
    const studyBase = STUDY_SITE_URL;
    const studyRoutes: {
      url: string;
      lastModified: Date;
      changeFrequency: Freq;
      priority: number;
    }[] = [
      { url: `${studyBase}/`, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
      { url: `${studyBase}/curriculum`, lastModified: now, changeFrequency: "weekly", priority: 0.95 },
      { url: `${studyBase}/jee-preparation`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
      { url: `${studyBase}/neet-preparation`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
      { url: `${studyBase}/cbse-board`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
      { url: `${studyBase}/maharashtra-board`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
      { url: `${studyBase}/best-ai-study-tools`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
      { url: `${studyBase}/best-study-tools`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
      { url: `${studyBase}/learning-allied-vs-chatgpt`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
      { url: `${studyBase}/ai-study-tools-india`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
      { url: `${studyBase}/best-jee-preparation-tools`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
      { url: `${studyBase}/best-neet-preparation-tools`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
      { url: `${studyBase}/study-tools-cbse`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
      { url: `${studyBase}/study-tools-maharashtra-board`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
      { url: `${studyBase}/ai-study-assistant`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
      { url: `${studyBase}/best-ai-learning-platforms`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
      { url: `${studyBase}/learn-smarter-with-ai`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
      { url: `${studyBase}/for-parents`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
      { url: `${studyBase}/child-privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.75 },
    ];

    const countryRoutes: MetadataRoute.Sitemap = getIndexableCountryCodes().map((cc) => ({
      url: `${studyBase}/curriculum/${cc}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    }));

    const dynamicCurriculumRoutes: MetadataRoute.Sitemap = [];
    for (const track of getAllTracks()) {
      if (!isTrackIndexable(track) || !track.countryCode || !track.id) continue;
      const countryCode = track.countryCode.toLowerCase();
      const trackId = track.id.toLowerCase();

      dynamicCurriculumRoutes.push({
        url: `${studyBase}/curriculum/${countryCode}/${trackId}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.85,
      });

      for (const subject of track.subjects || []) {
        if (!subject.id || !isSubjectIndexable(track, subject)) continue;
        dynamicCurriculumRoutes.push({
          url: `${studyBase}/curriculum/${countryCode}/${trackId}/${subject.id.toLowerCase()}`,
          lastModified: now,
          changeFrequency: "weekly",
          priority: 0.8,
        });
      }
    }

    return [...studyRoutes, ...countryRoutes, ...dynamicCurriculumRoutes];
  }

  const baseUrl = SITE_URL;
  const skillCategories = getAllCategories()
    .filter(isSkillCategoryIndexable)
    .map((cat) => ({
      url: `${baseUrl}/skills/${cat.slug}`,
      lastModified: new Date(cat.updatedAt),
      changeFrequency: "weekly" as Freq,
      priority: 0.9,
    }));

  const skillPathEntries: MetadataRoute.Sitemap = [];
  for (const skillPath of SKILL_PATHS) {
    if (!isSkillPathIndexable(skillPath)) continue;
    skillPathEntries.push({
      url: `${baseUrl}/skills/${skillPath.categoryId}/${skillPath.slug}`,
      lastModified: new Date(skillPath.updatedAt),
      changeFrequency: "weekly",
      priority: 0.88,
    });
    for (const lesson of skillPath.lessons) {
      if (!isSkillLessonIndexable(lesson)) continue;
      skillPathEntries.push({
        url: `${baseUrl}/skills/${skillPath.categoryId}/${skillPath.slug}/${lesson.slug}`,
        lastModified: new Date(lesson.updatedAt),
        changeFrequency: "weekly",
        priority: 0.82,
      });
    }
  }

  return [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
    { url: `${baseUrl}/course`, lastModified: now, changeFrequency: "weekly", priority: 0.95 },
    { url: `${baseUrl}/skills`, lastModified: new Date("2026-12-03"), changeFrequency: "weekly", priority: 0.95 },
    { url: `${baseUrl}/jarvis-ai`, lastModified: now, changeFrequency: "weekly", priority: 0.92 },
    { url: `${baseUrl}/pricing`, lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    ...skillCategories,
    ...skillPathEntries,
    { url: `${baseUrl}/how-it-works`, lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: `${baseUrl}/how-our-ai-works`, lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: `${baseUrl}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${baseUrl}/founder`, lastModified: now, changeFrequency: "monthly", priority: 0.75 },
    { url: `${baseUrl}/blog`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/blog/how-to-make-a-jee-study-plan`, lastModified: new Date("2026-08-13"), changeFrequency: "monthly", priority: 0.75 },
    { url: `${baseUrl}/blog/free-ai-mock-interview-live-practice-guide`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${baseUrl}/blog/how-to-study-smarter-using-ai`, lastModified: now, changeFrequency: "monthly", priority: 0.75 },
    { url: `${baseUrl}/blog/active-recall-spaced-repetition-guide`, lastModified: now, changeFrequency: "monthly", priority: 0.75 },
    { url: `${baseUrl}/blog/cbse-class-12-board-study-strategy`, lastModified: now, changeFrequency: "monthly", priority: 0.75 },
    { url: `${baseUrl}/changelog`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${baseUrl}/press`, lastModified: now, changeFrequency: "monthly", priority: 0.65 },
    { url: `${baseUrl}/privacy-policy`, lastModified: new Date("2026-11-11"), changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/terms-of-use`, lastModified: new Date("2026-11-11"), changeFrequency: "monthly", priority: 0.5 },
  ];
}
