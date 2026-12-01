import { MetadataRoute } from "next";
import { headers } from "next/headers";
import curriculumData from "@/lib/learning/curriculum/global-curriculum.json";
import { SITE_URL, STUDY_SITE_URL } from "@/lib/seo";
import { isStudyHost } from "@/lib/workspace/host";

export const dynamic = "force-dynamic";

type Freq = "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";

export default function sitemap(): MetadataRoute.Sitemap {
  let host = "";
  try {
    host = headers().get("host") || "";
  } catch {}
  const study = isStudyHost(host);
  const now = new Date("2026-11-30");

  if (study) {
    const studyBase = STUDY_SITE_URL;
    const studyRoutes: {
      url: string;
      lastModified: Date;
      changeFrequency: Freq;
      priority: number;
    }[] = [
      { url: `${studyBase}/`, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
      { url: `${studyBase}/learning-hub`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
      { url: `${studyBase}/arena`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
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
      { url: `${studyBase}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
      { url: `${studyBase}/founder`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
      { url: `${studyBase}/privacy-policy`, lastModified: new Date("2026-11-11"), changeFrequency: "monthly", priority: 0.5 },
      { url: `${studyBase}/terms-of-use`, lastModified: new Date("2026-11-11"), changeFrequency: "monthly", priority: 0.5 },
    ];

    const dynamicCurriculumRoutes: MetadataRoute.Sitemap = [];
    for (const track of curriculumData.tracks) {
      const isVerified =
        track.verificationStatus === "officially_verified" ||
        track.verificationStatus === "partially_verified";
      const subjectCount = track.subjects?.length || 0;
      if (isVerified && subjectCount > 0 && track.countryCode && track.id) {
        dynamicCurriculumRoutes.push({
          url: `${studyBase}/curriculum/${track.countryCode.toLowerCase()}/${track.id.toLowerCase()}`,
          lastModified: now,
          changeFrequency: "weekly",
          priority: 0.85,
        });
      }
    }

    return [...studyRoutes, ...dynamicCurriculumRoutes];
  }

  const baseUrl = SITE_URL;
  return [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
    { url: `${baseUrl}/how-it-works`, lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: `${baseUrl}/how-our-ai-works`, lastModified: now, changeFrequency: "monthly", priority: 0.85 },
    { url: `${baseUrl}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${baseUrl}/founder`, lastModified: now, changeFrequency: "monthly", priority: 0.75 },
    { url: `${baseUrl}/blog`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/blog/how-to-make-a-jee-study-plan`, lastModified: new Date("2026-08-13"), changeFrequency: "monthly", priority: 0.75 },
    { url: `${baseUrl}/blog/how-to-study-smarter-using-ai`, lastModified: now, changeFrequency: "monthly", priority: 0.75 },
    { url: `${baseUrl}/blog/active-recall-spaced-repetition-guide`, lastModified: now, changeFrequency: "monthly", priority: 0.75 },
    { url: `${baseUrl}/blog/cbse-class-12-board-study-strategy`, lastModified: now, changeFrequency: "monthly", priority: 0.75 },
    { url: `${baseUrl}/changelog`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${baseUrl}/press`, lastModified: now, changeFrequency: "monthly", priority: 0.65 },
    { url: `${baseUrl}/privacy-policy`, lastModified: new Date("2026-11-11"), changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/terms-of-use`, lastModified: new Date("2026-11-11"), changeFrequency: "monthly", priority: 0.5 },
  ];
}
